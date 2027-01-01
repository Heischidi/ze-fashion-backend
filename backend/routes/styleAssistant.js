const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../db');
const { optionalAuthMiddleware } = require('../utils/rbac');
const { ensureZePlatformSchema, safeJsonParse, enrichProduct } = require('../utils/zePlatformSchema');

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

  const climateWords = ['cold', 'chilly', 'heat', 'hot', 'humid', 'humidity', 'rain', 'harmattan', 'cool', 'evening', 'sun', 'dry', 'breathable', 'warm'];
  const styleWords = ['genesis', 'stillness', 'motion', 'wardrobe', 'accents', 'tailored', 'relaxed', 'fitted', 'dress', 'suit', 'bag', 'shirt', 'trouser', 'structured', 'leather', 'occasion', 'work', 'dinner', 'layer'];

  const curatedIds = new Set(
    (profile.curated_selection?.items || []).map((it) => Number(it.product_id || it.id)).filter(Boolean)
  );

  const scored = products.map((p) => {
    const notes = safeJsonParse(p.piece_notes, {});
    const climateText = String(notes.nigerian_weather || notes.climate_suitability || '').toLowerCase();
    const undertoneText = String(notes.colour_undertone_notes || notes.undertone_notes || '').toLowerCase();
    const fabricText = `${String(notes.fabric_specs || '')} ${String(notes.care_instructions || '')}`.toLowerCase();
    const fitText = String(notes.fit_and_movement || notes.fit_movement || '').toLowerCase();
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
    for (const token of q.split(/[^a-z0-9]+/).filter((t) => t.length >= 3)) {
      if (String(p.title || '').toLowerCase().includes(token)) score += 4;
      else if (coreText.includes(token)) score += 2;
      if (climateText.includes(token) || undertoneText.includes(token)) score += 1.5;
    }

    return { product: p, notes, score };
  });

  scored.sort((a, b) => b.score - a.score || Number(b.product.id) - Number(a.product.id));
  return scored.slice(0, 4);
}

function formatRecommendationCard(entry, measurements) {
  const { product, notes } = entry;
  const enriched = enrichProduct(product);
  const images = enriched.images;
  const variants = enriched.variants;
  const availableSizes = [...new Set(
    variants.map((v) => (typeof v === 'string' ? v : v?.size)).filter(Boolean)
  )];
  const sizeMatch = suggestSize(measurements, product);
  const weatherNote = notes.nigerian_weather || notes.climate_suitability || '';
  const fitNote = notes.fit_and_movement || notes.fit_movement || '';
  const undertoneNote = notes.colour_undertone_notes || notes.undertone_notes || '';
  const careNote = notes.care_instructions || '';
  const fabricNote = notes.fabric_specs || '';
  const storyNote = notes.story || '';

  return {
    id: enriched.id,
    title: enriched.title,
    description: enriched.description || '',
    price: Number(enriched.price || 0),
    compare_at_price: enriched.compare_at_price || null,
    image: (Array.isArray(images) && images[0]) || enriched.image_url || 'images/ze-empty.svg',
    palette_name: enriched.palette_name || 'Zë Palette',
    selling_mode: enriched.selling_mode || 'pre_order',
    preorder_open_date: enriched.preorder_open_date || '',
    preorder_close_date: enriched.preorder_close_date || '',
    expected_fulfilment_text: enriched.expected_fulfilment_text || '',
    available_sizes: availableSizes,
    suggested_size: sizeMatch ? sizeMatch.size : null,
    size_confidence: sizeMatch ? sizeMatch.confidence : null,
    climate_note: weatherNote,
    fit_note: fitNote,
    fabric_note: fabricNote,
    story_note: storyNote,
    undertone_note: undertoneNote,
    care_note: careNote
  };
}

const TITLE_STOPWORDS = new Set(['the', 'and', 'for', 'with', 'from', 'set', 'top', 'wear', 'piece', 'art']);

function findMentionedCard(prompt, cards) {
  const q = String(prompt || '').toLowerCase();
  if (!q || !Array.isArray(cards) || !cards.length) return null;
  const fullMatch = cards.find((c) => c.title && q.includes(String(c.title).toLowerCase()));
  if (fullMatch) return fullMatch;

  let bestCard = null;
  let bestHits = 0;
  for (const card of cards) {
    const tokens = String(card.title || '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !TITLE_STOPWORDS.has(t));
    let hits = 0;
    for (const t of tokens) {
      if (new RegExp(`\\b${t}\\b`, 'i').test(q)) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestCard = card;
    }
  }
  return bestHits > 0 ? bestCard : null;
}

function isAiryOrOpenWeave(piece) {
  const hay = `${piece?.title || ''} ${piece?.description || ''} ${piece?.fabric_note || ''} ${piece?.climate_note || ''}`.toLowerCase();
  return /net|mesh|crochet|sheer|lace|tank|sleeveless|open-?weave|open weave|breathable|linen|lightweight/.test(hay);
}

function buildGroundedReply(prompt, profile, cards, settings) {
  const rawPrompt = String(prompt || '').trim();
  const q = rawPrompt.toLowerCase();
  const preorder = settings.preorder_defaults || {};
  const consultCfg = settings.consultation_config || {};
  const mentioned = findMentionedCard(rawPrompt, cards);
  const focusPiece = mentioned || cards[0] || null;
  const parts = [];

  const asksCold = /\b(cold|chilly|chill|cool|harmattan|ac|breeze|wind|freeze|freezing|night|evening)\b|air\s*cond/i.test(q);
  const asksWarm = /\b(heat|hot|humid|humidity|rain|rainy|sun|sunny|warm|weather|climate|breathable|sweat)\b/i.test(q);
  const asksCare = /\b(care|wash|iron|steam|clean|dry|shrink|bleach|store|laundry)\b/i.test(q);
  const asksStyling = /\b(style|pair|wear\s+with|match|outfit|occasion|event|dinner|work|party|casual|layer|layering)\b/i.test(q);
  const asksPriceOrPreorder = /\b(price|cost|naira|pre-?order|deliver|delivery|shipping|available|in\s+stock)\b|how\s*much|when\s+will|₦/i.test(q);
  const asksSize = /\b(size|sizes|fit|measurement|measurements|tight|loose|small|large|medium)\b/i.test(q);
  const asksColour = /\b(undertone|colour|color|skin|tone|shade)\b/i.test(q);
  const asksConsult = /\b(consult|consultation|stylist|book|appointment)\b|25,?000/i.test(q);
  const isGreeting = /^(hi|hello|hey|good\s+(morning|afternoon|evening)|help)\b/i.test(q);

  if (asksCold && focusPiece) {
    if (isAiryOrOpenWeave(focusPiece)) {
      let msg = `On its own, ${focusPiece.title} is an airy, open-weave piece, so it won't keep you warm in cold weather or cool Harmattan evenings. You can still wear it in the cold by layering it over a fitted long-sleeve inner top or under a jacket/outerwear.`;
      if (focusPiece.climate_note) msg += ` Note: ${focusPiece.climate_note}`;
      else if (focusPiece.fabric_note) msg += ` Fabric: ${focusPiece.fabric_note}`;
      parts.push(msg);
    } else {
      let msg = `For cooler weather or Harmattan evenings, ${focusPiece.title} works best layered with a light jacket or structured outer layer if temperatures drop.`;
      if (focusPiece.climate_note) msg += ` Weather note: ${focusPiece.climate_note}`;
      if (focusPiece.fabric_note) msg += ` Fabric: ${focusPiece.fabric_note}`;
      parts.push(msg);
    }
  } else if (asksWarm && focusPiece) {
    if (isAiryOrOpenWeave(focusPiece)) {
      let msg = `Yes — ${focusPiece.title} is breathable and well-suited for warm, humid Nigerian days.`;
      if (focusPiece.climate_note) msg += ` ${focusPiece.climate_note}`;
      else if (focusPiece.fabric_note) msg += ` Fabric: ${focusPiece.fabric_note}`;
      parts.push(msg);
    } else {
      const note = focusPiece.climate_note || focusPiece.fabric_note;
      parts.push(note
        ? `For warm Nigerian weather: ${focusPiece.title} — ${note}`
        : `Check the Piece Notes & Care popup on ${focusPiece.title}'s page for specific fabric breathability and Nigerian weather guidance.`);
    }
  }

  if (asksCare && focusPiece) {
    parts.push(focusPiece.care_note
      ? `Care for ${focusPiece.title}: ${focusPiece.care_note}`
      : `For ${focusPiece.title}, wash gently in cold water (hand wash or delicate cycle), avoid harsh bleach, and air-dry in the shade to protect the fabric and shape.`);
  }

  if (asksStyling && focusPiece && !asksCold) {
    let msg = `You can style ${focusPiece.title}`;
    if (isAiryOrOpenWeave(focusPiece)) {
      msg += ` solo on warm days or layered over a fitted tank/long-sleeve top with relaxed trousers or tailored bottoms for a sharper look.`;
    } else {
      msg += ` with clean trousers or minimalist accessories so the silhouette stands out.`;
    }
    if (focusPiece.fit_note) msg += ` Fit note: ${focusPiece.fit_note}`;
    parts.push(msg);
  }

  const formatCardPrice = (card) => {
    const p = Number(card?.price || 0);
    const c = Number(card?.compare_at_price || 0);
    return c > p ? `₦${p.toLocaleString('en-NG')} (down from ₦${c.toLocaleString('en-NG')})` : `₦${p.toLocaleString('en-NG')}`;
  };

  if (asksPriceOrPreorder) {
    if (focusPiece) {
      const priceText = formatCardPrice(focusPiece);
      const mode = String(focusPiece.selling_mode || 'pre_order').toLowerCase();
      if (['pre_order', 'preorder', 'in_stock_and_preorder'].includes(mode)) {
        const openD = focusPiece.preorder_open_date || preorder.open_date || '2026-12-13';
        const closeD = focusPiece.preorder_close_date || preorder.close_date || '2027-01-13';
        const fulfil = focusPiece.expected_fulfilment_text || preorder.expected_fulfilment || 'Expected delivery begins February 2027';
        parts.push(`${focusPiece.title} is ${priceText} and is currently on pre-order (${openD} to ${closeD}). ${fulfil}.`);
      } else if (mode === 'custom_wear') {
        parts.push(`${focusPiece.title} is ${priceText} and available as Custom wear made to your measurements.`);
      } else if (mode === 'temporarily_unavailable') {
        parts.push(`${focusPiece.title} (${priceText}) is currently temporarily unavailable.`);
      } else {
        parts.push(`${focusPiece.title} is ${priceText} and in stock to ship.`);
      }
    } else {
      const openD = preorder.open_date || '2026-12-13';
      const closeD = preorder.close_date || '2027-01-13';
      const fulfil = preorder.expected_fulfilment || 'Expected delivery begins February 2027';
      parts.push(`Zë pre-order runs from ${openD} to ${closeD} (${fulfil}).`);
    }
  }

  if (asksSize) {
    const pref = profile.measurements?.fit_preference || 'regular';
    const sizesStr = focusPiece?.available_sizes?.length ? focusPiece.available_sizes.join(', ') : 'XS–XL';
    if (profile.measurements && focusPiece?.suggested_size) {
      parts.push(`Based on your saved measurements (${profile.measurements.unit || 'cm'}, ${pref} fit), we suggest size ${focusPiece.suggested_size} for ${focusPiece.title} (${focusPiece.size_confidence} match). Available sizes: ${sizesStr}.`);
    } else if (focusPiece) {
      parts.push(`${focusPiece.title} is available in ${sizesStr}.${focusPiece.fit_note ? ` Fit note: ${focusPiece.fit_note}` : ''} Tap "Use my measurements" on the Art Piece page or save them in your Account for a tailored size suggestion.`);
    } else {
      parts.push(`Add your body measurements in your Account under Body Measurements so every Art Piece can suggest your closest size automatically.`);
    }
  }

  if (asksColour) {
    const uNote = profile.consultation_notes?.undertone_notes;
    const cNote = profile.consultation_notes?.colour_palette_notes;
    if (uNote || cNote) {
      parts.push(`From your consultation notes (${[uNote, cNote].filter(Boolean).join(' · ')}), treat our colour pairings as a flexible guide and wear what makes you feel best.`);
    } else if (focusPiece?.undertone_note) {
      parts.push(`Colour guide for ${focusPiece.title}: ${focusPiece.undertone_note}`);
    } else {
      parts.push(`Our colour and undertone notes are flexible guides — burgundy, warm cream, and neutral shades pair easily across most undertones.`);
    }
  }

  if (asksConsult) {
    const fee = Number(consultCfg.fee ?? 25000).toLocaleString('en-NG');
    parts.push(`Styling consultations are ₦${fee} (free during our launch promo week when enabled). Book on the Consultations page to get a personal Curated selection in your account.`);
  }

  if (!parts.length) {
    if (isGreeting) {
      parts.push(`Hi! Ask me about any Art Piece — whether it works in heat or cold Harmattan evenings, how to layer or wash it, sizing, or pre-order delivery dates.`);
    } else if (mentioned) {
      const priceText = formatCardPrice(mentioned);
      parts.push(`${mentioned.title} (${priceText}, ${mentioned.palette_name}): ${mentioned.description || 'Ask me if it suits heat or cold weather, how to wash it, how to style it, or what size fits you best.'}`);
    } else if (cards.length) {
      const names = cards.slice(0, 3).map((c) => `${c.title} (${formatCardPrice(c)})`).join(', ');
      parts.push(`I didn't catch the specific question — feel free to ask about weather, layering, care, sizing, or delivery for any Art Piece. Current highlights: ${names}.`);
    } else {
      parts.push(`Browse our Palettes and Art Pieces, or ask me about fit, weather suitability, care, or delivery dates.`);
    }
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

router._buildGroundedReply = buildGroundedReply;
module.exports = router;
