const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../db');
const { optionalAuthMiddleware } = require('../utils/rbac');
const { ensureZePlatformSchema, safeJsonParse } = require('../utils/zePlatformSchema');

const DEFAULT_SIZE_CHART_CM = [
  { size: 'XS', bust: 82, waist: 64, hips: 89 },
  { size: 'S', bust: 87, waist: 69, hips: 94 },
  { size: 'M', bust: 93, waist: 75, hips: 100 },
  { size: 'L', bust: 100, waist: 82, hips: 107 },
  { size: 'XL', bust: 108, waist: 90, hips: 115 },
  { size: 'XXL', bust: 116, waist: 98, hips: 123 }
];

function suggestSize(measurements, product) {
  if (!measurements || typeof measurements !== 'object') return null;
  const mult = measurements.unit === 'in' ? 2.54 : 1;
  const upper = Number(measurements.bust || measurements.chest || 0) * mult;
  const waist = Number(measurements.waist || 0) * mult;
  const hips = Number(measurements.hips || 0) * mult;
  if (!upper && !waist && !hips) return null;

  const pieceNotes = safeJsonParse(product.piece_notes, {});
  const variants = safeJsonParse(product.variants, []);
  const availableSizes = variants
    .map((v) => (typeof v === 'string' ? v : v?.size))
    .filter(Boolean);

  const baseChart = Array.isArray(pieceNotes.size_chart) && pieceNotes.size_chart.length
    ? pieceNotes.size_chart
    : DEFAULT_SIZE_CHART_CM;
  const candidateChart = availableSizes.length
    ? baseChart.filter((r) => availableSizes.includes(r.size))
    : baseChart;
  const chart = candidateChart.length ? candidateChart : baseChart;

  let best = chart[0];
  let bestScore = Infinity;
  for (const row of chart) {
    let diff = 0;
    let dims = 0;
    if (upper > 0 && row.bust) { diff += Math.abs(upper - Number(row.bust)); dims++; }
    if (waist > 0 && row.waist) { diff += Math.abs(waist - Number(row.waist)); dims++; }
    if (hips > 0 && row.hips) { diff += Math.abs(hips - Number(row.hips)); dims++; }
    const avg = dims > 0 ? diff / dims : Infinity;
    if (avg < bestScore) {
      bestScore = avg;
      best = row;
    }
  }

  let idx = chart.findIndex((r) => r.size === best.size);
  if (measurements.fit_preference === 'relaxed' && bestScore > 2.5 && idx < chart.length - 1) {
    idx += 1;
    best = chart[idx];
  }

  const confidence = bestScore <= 3 ? 'high' : (bestScore <= 6 ? 'moderate' : 'approximate');
  return { size: best.size, confidence };
}

async function loadCustomerProfile(db, user) {
  if (!user?.id) {
    return {
      measurements: null,
      consultation_notes: null,
      curated_selection: null,
      curated_selection_count: 0
    };
  }

  const uRow = await db.get('SELECT measurements FROM users WHERE id = ?', [user.id]);
  const measurements = safeJsonParse(uRow?.measurements, null);

  const consultation = await db.get(
    `SELECT preferred_date, fit_preferences, undertone_notes, colour_palette_notes, rep_notes, status
     FROM consultations
     WHERE user_id = ? OR LOWER(customer_email) = LOWER(?)
     ORDER BY id DESC LIMIT 1`,
    [user.id, user.email || '']
  );

  const selections = await db.all(
    `SELECT id, title, notes, items, created_at
     FROM curated_selections
     WHERE COALESCE(is_active, 1) = 1
       AND (user_id = ? OR LOWER(customer_email) = LOWER(?))
     ORDER BY id DESC`,
    [user.id, user.email || '']
  );

  const latestSel = selections[0]
    ? { ...selections[0], items: safeJsonParse(selections[0].items, []) }
    : null;

  return {
    measurements,
    consultation_notes: consultation || null,
    curated_selection: latestSel,
    curated_selection_count: selections.length
  };
}

function scoreArtPieces(promptText, profile, products) {
  const q = String(promptText || '').toLowerCase();
  const consult = profile.consultation_notes || {};
  const fitPref = String(profile.measurements?.fit_preference || consult.fit_preferences || '').toLowerCase();
  const undertoneQuery = `${q} ${String(consult.undertone_notes || '').toLowerCase()} ${String(consult.colour_palette_notes || '').toLowerCase()}`;

  const climateWords = ['heat', 'hot', 'humid', 'humidity', 'rain', 'harmattan', 'cool', 'evening', 'sun', 'dry', 'breathable'];
  const styleWords = ['genesis', 'stillness', 'motion', 'wardrobe', 'accents', 'tailored', 'relaxed', 'fitted', 'dress', 'suit', 'bag', 'shirt', 'trouser', 'structured', 'leather', 'occasion', 'work', 'dinner'];

  const curatedIds = new Set(
    (profile.curated_selection?.items || []).map((it) => Number(it.product_id || it.id)).filter(Boolean)
  );

  const scored = products.map((p) => {
    const notes = safeJsonParse(p.piece_notes, {});
    const climateText = String(notes.climate_suitability || '').toLowerCase();
    const undertoneText = String(notes.undertone_notes || '').toLowerCase();
    const fabricText = `${String(notes.fabric_specs || '')} ${String(notes.care_instructions || '')}`.toLowerCase();
    const fitText = String(notes.fit_movement || '').toLowerCase();
    const coreText = `${String(p.title || '')} ${String(p.description || '')} ${String(p.palette_name || '')} ${String(p.category_name || '')}`.toLowerCase();

    let score = 0;

    if (curatedIds.has(Number(p.id))) score += 4;

    for (const kw of climateWords) {
      if (q.includes(kw)) {
        if (climateText.includes(kw) || fabricText.includes(kw) || coreText.includes(kw)) score += 3;
      }
    }

    const colorKeywords = ['warm', 'cool', 'neutral', 'deep', 'burgundy', 'cream', 'olive', 'black', 'white', 'earth', 'gold', 'undertone', 'colour', 'color'];
    for (const ck of colorKeywords) {
      if (undertoneQuery.includes(ck)) {
        if (undertoneText.includes(ck) || coreText.includes(ck)) score += 3;
      }
    }

    for (const sw of styleWords) {
      if (q.includes(sw) && (coreText.includes(sw) || fitText.includes(sw))) score += 2.5;
    }

    if (fitPref && (fitText.includes(fitPref) || coreText.includes(fitPref))) score += 2;

    // Subtle bonus if user mentioned words directly in title or palette
    for (const token of q.split(/[^a-z0-9]+/).filter((t) => t.length >= 4)) {
      if (coreText.includes(token)) score += 2;
      if (climateText.includes(token) || undertoneText.includes(token)) score += 1.5;
    }

    return { product: p, notes, score };
  });

  scored.sort((a, b) => b.score - a.score || Number(b.product.id) - Number(a.product.id));
  return scored.slice(0, 4);
}

function formatRecommendationCard(entry, measurements) {
  const { product, notes } = entry;
  const images = safeJsonParse(product.images, product.image_url ? [product.image_url] : []);
  const sizeMatch = suggestSize(measurements, product);
  return {
    id: product.id,
    title: product.title,
    price: Number(product.price || 0),
    image: (Array.isArray(images) && images[0]) || product.image_url || 'images/greenoxgirlstandingplaceholder.jpeg',
    palette_name: product.palette_name || 'Zë Palette',
    selling_mode: product.selling_mode || 'pre_order',
    suggested_size: sizeMatch ? sizeMatch.size : null,
    size_confidence: sizeMatch ? sizeMatch.confidence : null,
    climate_note: notes.climate_suitability || 'Adapted for warm Nigerian days and evening transitions.',
    undertone_note: notes.undertone_notes || 'Considered tones suited to individual styling preferences.',
    care_note: notes.care_instructions || 'Gentle cold hand wash or delicate cleaning; shade dry.'
  };
}

function buildGroundedReply(prompt, profile, cards, settings) {
  const q = String(prompt || '').toLowerCase();
  const preorder = settings.preorder_defaults || {};
  const consultCfg = settings.consultation_config || {};
  const parts = [];

  if (/pre-?order|deliver|february|shipping|when will/i.test(q)) {
    const openD = preorder.open_date || '2026-12-13';
    const closeD = preorder.close_date || '2027-01-13';
    const fulfil = preorder.expected_fulfilment || 'Expected delivery begins February 2027';
    parts.push(`Zë opens for Pre-order from ${openD} to ${closeD} (${fulfil}). Exact expected fulfilment timing is confirmed on each Art Piece page and saved to your order before checkout.`);
  }

  if (/care|wash|iron|harmattan|heat|humid|rain|weather|climate/i.test(q) && cards.length) {
    const top = cards[0];
    parts.push(`For Nigerian weather & garment care: ${top.title} is noted as "${top.climate_note}" Care guidance: ${top.care_note}`);
  }

  if (/undertone|colour|color|palette|skin|tone/i.test(q) || profile.consultation_notes?.undertone_notes) {
    const uNote = profile.consultation_notes?.undertone_notes;
    const cNote = profile.consultation_notes?.colour_palette_notes;
    if (uNote || cNote) {
      parts.push(`Drawing from your consultation notes (${[uNote, cNote].filter(Boolean).join(' · ')}), here is an advisory pairing across our Palettes — feel free to adapt to what feels most comfortable on you.`);
    } else {
      parts.push(`Our colour and undertone notes are advisory guides to help you pair burgundy, warm cream, and grounded neutrals confidently.`);
    }
  }

  if (/consult|stylist|book|appointment|free|25,?000/i.test(q)) {
    const fee = Number(consultCfg.fee ?? 25000).toLocaleString('en-NG');
    parts.push(`Personal styling consultations are ₦${fee} (free during our launch promo week when enabled). You can book directly from the Consultations page to receive a personal Curated selection in your account.`);
  }

  if (profile.measurements) {
    const pref = profile.measurements.fit_preference || 'regular';
    const topWithSize = cards.find((c) => c.suggested_size);
    if (topWithSize) {
      parts.push(`Using your saved measurements (${profile.measurements.unit || 'cm'}, ${pref} fit), we suggest size ${topWithSize.suggested_size} on ${topWithSize.title} (${topWithSize.size_confidence} match), and you can still choose any size manually.`);
    }
  } else if (/size|fit|measurement/i.test(q)) {
    parts.push(`Add your body measurements in your Account under Body Measurements so every Art Piece can suggest your closest size automatically.`);
  }

  if (!parts.length && cards.length) {
    const names = cards.slice(0, 3).map((c) => `${c.title} (${c.palette_name})`).join(', ');
    parts.push(`Based on our current Zë catalogue, I recommend exploring ${names}. Each Art Piece includes Piece Notes & Care guidance tailored for Nigerian weather and everyday wear.`);
  } else if (cards.length) {
    parts.push(`Here are matching Art Pieces from our approved Palettes to consider:`);
  } else {
    parts.push(`Browse our Palettes and Curations to explore every Art Piece with sizing and care notes.`);
  }

  return parts.join('\n\n');
}

async function generateOptionalLlmReply(prompt, profile, cards, settings) {
  const systemContext = [
    'You are the Zë Style Assistant for Zë Fashion (Abuja, Nigeria).',
    'Rules: Use Zë terminology strictly — Art Piece (garment), Palette (collection), Curated selection, Colour palette. Never mention Spring/Summer/Autumn/Winter seasons or wishlists. Keep colour/undertone advice advisory, not prescriptive. Rely ONLY on the approved JSON context below.',
    `Context JSON: ${JSON.stringify({
      has_measurements: Boolean(profile.measurements),
      fit_preference: profile.measurements?.fit_preference || profile.consultation_notes?.fit_preferences || null,
      undertone_notes: profile.consultation_notes?.undertone_notes || null,
      colour_palette_notes: profile.consultation_notes?.colour_palette_notes || null,
      preorder_defaults: settings.preorder_defaults || {},
      approved_art_pieces: cards
    })}`
  ].join('\n');

  if (process.env.GEMINI_API_KEY) {
    const resp = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
      {
        contents: [
          { role: 'user', parts: [{ text: `${systemContext}\n\nCustomer question: ${prompt}` }] }
        ],
        generationConfig: { temperature: 0.4, maxOutputTokens: 350 }
      },
      { timeout: 10000 }
    );
    const txt = resp.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (txt && txt.trim()) return { reply: txt.trim(), engine: 'gemini' };
  }

  if (process.env.OPENAI_API_KEY) {
    const resp = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4o-mini',
        temperature: 0.4,
        max_tokens: 350,
        messages: [
          { role: 'system', content: systemContext },
          { role: 'user', content: prompt }
        ]
      },
      {
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        timeout: 10000
      }
    );
    const txt = resp.data?.choices?.[0]?.message?.content;
    if (txt && txt.trim()) return { reply: txt.trim(), engine: 'openai' };
  }

  return null;
}

// Get personalized context & recent chat history
router.get('/context', optionalAuthMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const profile = await loadCustomerProfile(db, req.user);

    const sessionId = req.query.session_id ? String(req.query.session_id).trim().slice(0, 120) : '';
    let history = [];
    if (req.user?.id) {
      history = await db.all(
        'SELECT id, role, message, recommended_product_ids, created_at FROM style_assistant_messages WHERE user_id = ? ORDER BY id DESC LIMIT 20',
        [req.user.id]
      );
    } else if (sessionId) {
      history = await db.all(
        'SELECT id, role, message, recommended_product_ids, created_at FROM style_assistant_messages WHERE session_id = ? ORDER BY id DESC LIMIT 20',
        [sessionId]
      );
    }

    res.json({
      authenticated: Boolean(req.user?.id),
      measurements: profile.measurements,
      consultation_notes: profile.consultation_notes,
      curated_selection_count: profile.curated_selection_count,
      history: history.reverse().map((h) => ({
        ...h,
        recommended_product_ids: safeJsonParse(h.recommended_product_ids, [])
      }))
    });
  } catch (e) {
    console.error('Style assistant context error:', e);
    res.status(500).json({ error: 'Failed to load Style Assistant context' });
  }
});

// Send chat message & receive grounded Art Piece styling recommendations
router.post('/chat', optionalAuthMiddleware, async (req, res) => {
  try {
    const rawMsg = String(req.body?.message || '').trim();
    if (!rawMsg) {
      return res.status(400).json({ error: 'Please enter a styling question' });
    }
    const prompt = rawMsg.slice(0, 1000);
    const sessionId = req.body?.session_id ? String(req.body.session_id).trim().slice(0, 120) : null;

    const db = await getDb();
    await ensureZePlatformSchema(db);

    const profile = await loadCustomerProfile(db, req.user);
    const products = await db.all(`
      SELECT pr.*, pal.name AS palette_name, c.name AS category_name
      FROM products pr
      LEFT JOIN palettes pal ON pal.id = pr.palette_id
      LEFT JOIN categories c ON c.id = pr.category_id
      WHERE COALESCE(pr.selling_mode, 'pre_order') != 'not_for_sale'
      ORDER BY pr.id DESC
    `);

    const settingRows = await db.all('SELECT key, value FROM store_settings');
    const settings = {};
    for (const r of settingRows) settings[r.key] = safeJsonParse(r.value, {});

    const topEntries = scoreArtPieces(prompt, profile, products);
    const recommendations = topEntries.map((entry) => formatRecommendationCard(entry, profile.measurements));

    let replyText = null;
    let engine = 'ze_grounded_engine';
    try {
      const llm = await generateOptionalLlmReply(prompt, profile, recommendations, settings);
      if (llm) {
        replyText = llm.reply;
        engine = llm.engine;
      }
    } catch (llmErr) {
      console.warn('LLM fallback to deterministic Zë grounded engine:', llmErr.message);
    }
    if (!replyText) {
      replyText = buildGroundedReply(prompt, profile, recommendations, settings);
    }

    const recIds = recommendations.map((r) => r.id);
    await db.run(
      'INSERT INTO style_assistant_messages (user_id, session_id, role, message, recommended_product_ids) VALUES (?, ?, ?, ?, ?)',
      [req.user?.id || null, sessionId, 'user', prompt, '[]']
    );
    await db.run(
      'INSERT INTO style_assistant_messages (user_id, session_id, role, message, recommended_product_ids) VALUES (?, ?, ?, ?, ?)',
      [req.user?.id || null, sessionId, 'assistant', replyText, JSON.stringify(recIds)]
    );

    res.json({
      reply: replyText,
      engine,
      profile_used: {
        has_measurements: Boolean(profile.measurements),
        has_consultation_notes: Boolean(profile.consultation_notes)
      },
      recommendations
    });
  } catch (e) {
    console.error('Style assistant chat error:', e);
    res.status(500).json({ error: 'Style Assistant is temporarily unavailable' });
  }
});

module.exports = router;
