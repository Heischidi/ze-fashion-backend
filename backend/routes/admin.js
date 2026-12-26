const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../db');
const { ensureSiteMediaReady, restoreDefaultSiteMedia } = require('../utils/siteMedia');
const { ensureZePlatformSchema, safeJsonParse } = require('../utils/zePlatformSchema');
const { upload, storeUploadedFile, destroyStoredAsset } = require('../utils/mediaStorage');
const { ALL_ROLES, requireStaff, requireRole, logAudit } = require('../utils/rbac');
const { sendCuratedSelectionEmail, sendOrderStatusEmail, sendComplaintResolutionEmail, sendGiftNotification } = require('../utils/email');

const ALLOWED_SELLING_MODES = new Set(['pre_order', 'ready_to_buy', 'custom_wear', 'temporarily_unavailable', 'not_for_sale']);

function runUploadMiddleware(mw) {
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message || 'Image upload failed' });
      }
      next();
    });
  };
}

async function persistUploadedFiles(files, req) {
  if (!files || files.length === 0) return [];
  const db = await getDb();
  const urls = [];
  for (const file of files) {
    const stored = await storeUploadedFile(db, file, req);
    if (stored && stored.url) urls.push(stored.url);
  }
  return urls;
}

function makeSlug(text, fallbackPrefix = 'item') {
  const base = String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `${fallbackPrefix}-${Date.now()}`;
}

async function resolveCategoryId(db, category) {
  if (!category) return null;
  if (/^\d+$/.test(String(category))) return Number(category);
  const catRow = await db.get('SELECT id FROM categories WHERE slug = ?', [String(category).toLowerCase()]);
  return catRow ? catRow.id : null;
}

async function resolvePaletteId(db, palette) {
  if (!palette) return null;
  if (/^\d+$/.test(String(palette))) return Number(palette);
  const palRow = await db.get('SELECT id FROM palettes WHERE slug = ?', [String(palette).toLowerCase()]);
  return palRow ? palRow.id : null;
}

// =====================================================================
// Art Pieces (Products + Inventory + Pre-order + Piece Notes & Care)
// =====================================================================
router.get('/products', requireStaff, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all(`
      SELECT p.*, pal.name AS palette_name, pal.slug AS palette_slug, c.name AS category_name, c.slug AS category_slug
      FROM products p
      LEFT JOIN palettes pal ON pal.id = p.palette_id
      LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY p.created_at DESC, p.id DESC
    `);
    const items = rows.map(p => ({
      ...p,
      images: safeJsonParse(p.images, []),
      variants: safeJsonParse(p.variants, []),
      piece_notes: safeJsonParse(p.piece_notes, {}),
      available_stock: Math.max(0, Number(p.stock || 0) - Number(p.reserved_stock || 0))
    }));
    res.json({ items });
  } catch (e) {
    console.error('Admin fetch products error:', e);
    res.status(500).json({ error: 'Failed to load Art Pieces' });
  }
});

router.post('/products', requireRole('operations', 'content'), runUploadMiddleware(upload.array('images', 10)), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);

    const {
      title, description, price, compare_at_price, preorder_price, category, palette_id, palette,
      sku, selling_mode, preorder_open_date, preorder_close_date,
      expected_fulfilment_text, preorder_limit, preorder_notes,
      weight_kg, stock, low_stock_threshold, variants, piece_notes,
      existing_images, bestseller, new_arrival
    } = req.body;

    if (!title || price === undefined) {
      return res.status(400).json({ error: 'Art Piece title and price are required' });
    }

    const uploadedUrls = await persistUploadedFiles(req.files, req);
    const preservedUrls = safeJsonParse(existing_images, []);
    const images = [...(Array.isArray(preservedUrls) ? preservedUrls : []), ...uploadedUrls];

    const categoryId = await resolveCategoryId(db, category);
    const resolvedPaletteId = await resolvePaletteId(db, palette_id || palette);
    const mode = ALLOWED_SELLING_MODES.has(selling_mode) ? selling_mode : 'pre_order';
    const baseSlug = makeSlug(title, 'art-piece');
    const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    const variantsJson = typeof variants === 'string' ? variants : JSON.stringify(Array.isArray(variants) ? variants : []);
    const pieceNotesJson = typeof piece_notes === 'string' ? piece_notes : JSON.stringify(piece_notes || {});

    const parsedPrePrice = preorder_price !== '' && preorder_price !== undefined && preorder_price !== null
      ? Number(preorder_price)
      : null;

    const insertRes = await db.run(
      `INSERT INTO products (
        title, slug, description, price, compare_at_price, preorder_price, category_id, palette_id,
        sku, selling_mode, preorder_open_date, preorder_close_date,
        expected_fulfilment_text, preorder_limit, preorder_notes, weight_kg,
        stock, low_stock_threshold, images, variants, piece_notes,
        bestseller, new_arrival, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) RETURNING id`,
      [
        title,
        uniqueSlug,
        description || '',
        Number(price) || 0,
        compare_at_price ? Number(compare_at_price) : null,
        parsedPrePrice && parsedPrePrice > 0 ? parsedPrePrice : null,
        categoryId,
        resolvedPaletteId,
        sku || null,
        mode,
        preorder_open_date || '2026-12-13',
        preorder_close_date || '2027-01-13',
        expected_fulfilment_text || 'Expected delivery begins February 2027',
        preorder_limit ? Number(preorder_limit) : null,
        preorder_notes || null,
        weight_kg ? Number(weight_kg) : 0.5,
        stock !== undefined && stock !== '' ? Number(stock) : 0,
        low_stock_threshold !== undefined && low_stock_threshold !== '' ? Number(low_stock_threshold) : 5,
        JSON.stringify(images),
        variantsJson,
        pieceNotesJson,
        bestseller === 'true' || bestseller === true || bestseller === 1 ? 1 : 0,
        new_arrival === 'true' || new_arrival === true || new_arrival === 1 ? 1 : 0
      ]
    );

    await logAudit(db, req.user, 'CREATE_ART_PIECE', 'product', insertRes.lastID, { title, selling_mode: mode });
    res.json({ success: true, id: insertRes.lastID });
  } catch (e) {
    console.error('Create product error:', e);
    res.status(500).json({ error: 'Failed to create Art Piece' });
  }
});

router.put('/products/:id', requireRole('operations', 'content'), runUploadMiddleware(upload.array('images', 10)), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);

    const existing = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Art Piece not found' });

    const uploadedUrls = await persistUploadedFiles(req.files, req);
    let finalImages;
    if (req.body.existing_images !== undefined) {
      const kept = safeJsonParse(req.body.existing_images, []);
      finalImages = JSON.stringify([...(Array.isArray(kept) ? kept : []), ...uploadedUrls]);
    } else if (uploadedUrls.length > 0) {
      finalImages = JSON.stringify(uploadedUrls);
    } else {
      finalImages = existing.images;
    }

    const {
      title, description, price, compare_at_price, preorder_price, category, palette_id, palette,
      sku, selling_mode, preorder_open_date, preorder_close_date,
      expected_fulfilment_text, preorder_limit, preorder_notes,
      weight_kg, stock, low_stock_threshold, variants, piece_notes,
      bestseller, new_arrival
    } = req.body;

    const categoryId = category !== undefined ? await resolveCategoryId(db, category) : existing.category_id;
    const resolvedPaletteId = (palette_id !== undefined || palette !== undefined)
      ? await resolvePaletteId(db, palette_id || palette)
      : existing.palette_id;
    const mode = selling_mode !== undefined && ALLOWED_SELLING_MODES.has(selling_mode)
      ? selling_mode
      : (existing.selling_mode || 'pre_order');

    const variantsJson = variants !== undefined
      ? (typeof variants === 'string' ? variants : JSON.stringify(Array.isArray(variants) ? variants : []))
      : existing.variants;
    const pieceNotesJson = piece_notes !== undefined
      ? (typeof piece_notes === 'string' ? piece_notes : JSON.stringify(piece_notes || {}))
      : existing.piece_notes;

    const nextPrePrice = preorder_price !== undefined
      ? (preorder_price !== '' && preorder_price !== null && Number(preorder_price) > 0 ? Number(preorder_price) : null)
      : existing.preorder_price;

    await db.run(
      `UPDATE products
       SET title = ?, description = ?, price = ?, compare_at_price = ?, preorder_price = ?, category_id = ?, palette_id = ?,
           sku = ?, selling_mode = ?, preorder_open_date = ?, preorder_close_date = ?,
           expected_fulfilment_text = ?, preorder_limit = ?, preorder_notes = ?, weight_kg = ?,
           stock = ?, low_stock_threshold = ?, images = ?, variants = ?, piece_notes = ?,
           bestseller = ?, new_arrival = ?
       WHERE id = ?`,
      [
        title !== undefined ? title : existing.title,
        description !== undefined ? description : existing.description,
        price !== undefined ? Number(price) : existing.price,
        compare_at_price !== undefined ? (compare_at_price ? Number(compare_at_price) : null) : existing.compare_at_price,
        nextPrePrice,
        categoryId,
        resolvedPaletteId,
        sku !== undefined ? (sku || null) : existing.sku,
        mode,
        preorder_open_date !== undefined ? preorder_open_date : existing.preorder_open_date,
        preorder_close_date !== undefined ? preorder_close_date : existing.preorder_close_date,
        expected_fulfilment_text !== undefined ? expected_fulfilment_text : existing.expected_fulfilment_text,
        preorder_limit !== undefined ? (preorder_limit ? Number(preorder_limit) : null) : existing.preorder_limit,
        preorder_notes !== undefined ? (preorder_notes || null) : existing.preorder_notes,
        weight_kg !== undefined ? (weight_kg ? Number(weight_kg) : 0.5) : existing.weight_kg,
        stock !== undefined && stock !== '' ? Number(stock) : existing.stock,
        low_stock_threshold !== undefined && low_stock_threshold !== '' ? Number(low_stock_threshold) : existing.low_stock_threshold,
        finalImages,
        variantsJson,
        pieceNotesJson,
        bestseller !== undefined ? (bestseller === 'true' || bestseller === true || bestseller === 1 ? 1 : 0) : existing.bestseller,
        new_arrival !== undefined ? (new_arrival === 'true' || new_arrival === true || new_arrival === 1 ? 1 : 0) : existing.new_arrival,
        req.params.id
      ]
    );

    await logAudit(db, req.user, 'UPDATE_ART_PIECE', 'product', req.params.id, { title: title || existing.title, selling_mode: mode });
    res.json({ success: true });
  } catch (e) {
    console.error('Update product error:', e);
    res.status(500).json({ error: 'Failed to update Art Piece' });
  }
});

// One-click Pre-Order ON/OFF Toggle (moves between Pre-Order Page & Normal Store)
router.put('/products/:id/preorder-toggle', requireRole('operations', 'content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const existing = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Art Piece not found' });

    const { enabled, preorder_price, expected_fulfilment_text, preorder_open_date, preorder_close_date, preorder_notes } = req.body;
    const isEnabled = enabled === true || enabled === 'true' || enabled === 1 || enabled === '1';

    if (isEnabled) {
      const nextPrePrice = preorder_price !== undefined && preorder_price !== '' && preorder_price !== null
        ? (Number(preorder_price) > 0 ? Number(preorder_price) : null)
        : existing.preorder_price;
      const nextFulfil = expected_fulfilment_text !== undefined && String(expected_fulfilment_text).trim()
        ? String(expected_fulfilment_text).trim()
        : (existing.expected_fulfilment_text || 'Expected delivery begins February 2027');
      const nextOpen = preorder_open_date !== undefined && preorder_open_date !== ''
        ? preorder_open_date
        : (existing.preorder_open_date || '2026-12-13');
      const nextClose = preorder_close_date !== undefined && preorder_close_date !== ''
        ? preorder_close_date
        : (existing.preorder_close_date || '2027-01-13');
      const nextNotes = preorder_notes !== undefined ? (preorder_notes || null) : existing.preorder_notes;

      await db.run(
        `UPDATE products
         SET selling_mode = 'pre_order',
             preorder_price = ?,
             expected_fulfilment_text = ?,
             preorder_open_date = ?,
             preorder_close_date = ?,
             preorder_notes = ?
         WHERE id = ?`,
        [nextPrePrice, nextFulfil, nextOpen, nextClose, nextNotes, existing.id]
      );
    } else {
      await db.run(
        `UPDATE products
         SET selling_mode = 'ready_to_buy'
         WHERE id = ?`,
        [existing.id]
      );
    }

    const updated = await db.get('SELECT * FROM products WHERE id = ?', [existing.id]);
    await logAudit(db, req.user, 'TOGGLE_PREORDER', 'product', existing.id, {
      enabled: isEnabled,
      selling_mode: updated.selling_mode,
      preorder_price: updated.preorder_price
    });
    res.json({ success: true, item: updated });
  } catch (e) {
    console.error('Preorder toggle error:', e);
    res.status(500).json({ error: 'Failed to toggle Pre-order state' });
  }
});

router.post('/products/:id/stock-adjust', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const delta = parseInt(req.body.delta, 10);
    const reason = String(req.body.reason || 'Manual stock adjustment').trim();
    if (!Number.isFinite(delta) || delta === 0) {
      return res.status(400).json({ error: 'Valid non-zero stock delta required' });
    }
    const existing = await db.get('SELECT id, title, stock FROM products WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Art Piece not found' });

    const nextStock = Math.max(0, Number(existing.stock || 0) + delta);
    await db.run('UPDATE products SET stock = ? WHERE id = ?', [nextStock, existing.id]);
    await db.run(
      'INSERT INTO stock_adjustments (product_id, variant_sku, delta, reason, actor_id) VALUES (?, ?, ?, ?, ?)',
      [existing.id, req.body.variant_sku || null, delta, reason, req.user.id || null]
    );
    await logAudit(db, req.user, 'STOCK_ADJUST', 'product', existing.id, { delta, nextStock, reason });
    res.json({ success: true, stock: nextStock });
  } catch (e) {
    console.error('Stock adjust error:', e);
    res.status(500).json({ error: 'Failed to adjust stock' });
  }
});

router.get('/inventory/low-stock', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all(`
      SELECT id, title, sku, stock, COALESCE(reserved_stock, 0) AS reserved_stock,
             COALESCE(low_stock_threshold, 5) AS low_stock_threshold, selling_mode
      FROM products
      WHERE (COALESCE(stock, 0) - COALESCE(reserved_stock, 0)) <= COALESCE(low_stock_threshold, 5)
        AND COALESCE(selling_mode, 'pre_order') != 'not_for_sale'
      ORDER BY (COALESCE(stock, 0) - COALESCE(reserved_stock, 0)) ASC
    `);
    res.json({ items });
  } catch (e) {
    console.error('Low stock fetch error:', e);
    res.status(500).json({ error: 'Failed to load low-stock alerts' });
  }
});

async function markProductsSeeded(db) {
  try {
    await db.exec(`CREATE TABLE IF NOT EXISTS site_settings (
      key VARCHAR(120) PRIMARY KEY,
      value TEXT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`);
    await db.run(
      "INSERT INTO site_settings (key, value) VALUES ('products_seeded', '1') ON CONFLICT (key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP"
    );
  } catch (err) {
    console.warn('Could not persist products_seeded marker:', err.message);
  }
}

async function cleanupProductReferences(db, ids) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const placeholders = ids.map(() => '?').join(',');
  const queries = [
    `DELETE FROM product_reviews WHERE product_id IN (${placeholders})`,
    `DELETE FROM stock_adjustments WHERE product_id IN (${placeholders})`,
    `UPDATE analytics_events SET product_id = NULL WHERE product_id IN (${placeholders})`
  ];
  for (const sql of queries) {
    try {
      await db.run(sql, ids);
    } catch (err) {
      // Optional tables may not exist in older deployments
    }
  }
}

router.delete('/products/:id', requireRole('operations', 'content'), async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const productId = parseInt(req.params.id, 10);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: 'Invalid Art Piece ID' });
  }
  try {
    const db = await getDb();
    await cleanupProductReferences(db, [productId]);
    const result = await db.run('DELETE FROM products WHERE id = ?', [productId]);
    await markProductsSeeded(db);
    if (!result || result.changes === 0) {
      return res.status(404).json({ error: 'Art Piece not found or already deleted' });
    }
    await logAudit(db, req.user, 'DELETE_ART_PIECE', 'product', productId, null);
    res.json({ success: true, deletedId: productId, deletedCount: result.changes });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete Art Piece' });
  }
});

router.post('/products/bulk-delete', requireRole('operations', 'content'), async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const { ids } = req.body;
  const cleanIds = Array.isArray(ids)
    ? [...new Set(ids.map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0))]
    : [];
  if (cleanIds.length === 0) {
    return res.status(400).json({ error: 'No valid Art Piece IDs provided' });
  }
  try {
    const db = await getDb();
    await cleanupProductReferences(db, cleanIds);
    const placeholders = cleanIds.map(() => '?').join(',');
    const result = await db.run(`DELETE FROM products WHERE id IN (${placeholders})`, cleanIds);
    await markProductsSeeded(db);
    await logAudit(db, req.user, 'BULK_DELETE_ART_PIECES', 'product', cleanIds.join(','), {
      deletedCount: result?.changes || 0
    });
    res.json({ success: true, deletedIds: cleanIds, deletedCount: result?.changes || 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete Art Pieces' });
  }
});

// =====================================================================
// Palettes (Collections)
// =====================================================================
router.get('/palettes', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all(`
      SELECT p.*, COUNT(pr.id) AS piece_count
      FROM palettes p
      LEFT JOIN products pr ON pr.palette_id = p.id
      GROUP BY p.id
      ORDER BY p.display_order ASC, p.id ASC
    `);
    res.json({
      items: rows.map(r => ({
        ...r,
        campaign_images: safeJsonParse(r.campaign_images, []),
        piece_count: parseInt(r.piece_count || 0, 10)
      }))
    });
  } catch (e) {
    console.error('Admin fetch palettes error:', e);
    res.status(500).json({ error: 'Failed to load Palettes' });
  }
});

router.post('/palettes', requireRole('content', 'operations'), runUploadMiddleware(upload.single('hero_image_file')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { name, tagline, description, story, hero_image, campaign_images, display_order, is_active } = req.body;
    if (!name) return res.status(400).json({ error: 'Palette name is required' });

    const stored = req.file ? await storeUploadedFile(db, req.file, req) : null;
    const heroUrl = stored ? stored.url : String(hero_image || '').trim();
    const slug = makeSlug(req.body.slug || name, 'palette');

    const insertRes = await db.run(
      `INSERT INTO palettes (name, slug, tagline, description, story, hero_image, campaign_images, display_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        name.trim(),
        slug,
        tagline || '',
        description || '',
        story || '',
        heroUrl,
        typeof campaign_images === 'string' ? campaign_images : JSON.stringify(Array.isArray(campaign_images) ? campaign_images : []),
        Number(display_order || 0),
        is_active === '0' || is_active === 0 || is_active === false ? 0 : 1
      ]
    );
    await logAudit(db, req.user, 'CREATE_PALETTE', 'palette', insertRes.lastID, { name, slug });
    const created = await db.get('SELECT * FROM palettes WHERE id = ?', [insertRes.lastID]);
    res.json({ success: true, item: created });
  } catch (e) {
    console.error('Create palette error:', e);
    res.status(500).json({ error: 'Failed to create Palette' });
  }
});

router.put('/palettes/:id', requireRole('content', 'operations'), runUploadMiddleware(upload.single('hero_image_file')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const existing = await db.get('SELECT * FROM palettes WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Palette not found' });

    const stored = req.file ? await storeUploadedFile(db, req.file, req) : null;
    const heroUrl = stored ? stored.url : (req.body.hero_image !== undefined ? String(req.body.hero_image).trim() : existing.hero_image);

    await db.run(
      `UPDATE palettes
       SET name = ?, tagline = ?, description = ?, story = ?, hero_image = ?,
           campaign_images = ?, display_order = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        req.body.name !== undefined ? req.body.name : existing.name,
        req.body.tagline !== undefined ? req.body.tagline : existing.tagline,
        req.body.description !== undefined ? req.body.description : existing.description,
        req.body.story !== undefined ? req.body.story : existing.story,
        heroUrl,
        req.body.campaign_images !== undefined
          ? (typeof req.body.campaign_images === 'string' ? req.body.campaign_images : JSON.stringify(req.body.campaign_images || []))
          : existing.campaign_images,
        req.body.display_order !== undefined ? Number(req.body.display_order) : existing.display_order,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_PALETTE', 'palette', existing.id, { name: req.body.name || existing.name });
    const updated = await db.get('SELECT * FROM palettes WHERE id = ?', [existing.id]);
    res.json({ success: true, item: updated });
  } catch (e) {
    console.error('Update palette error:', e);
    res.status(500).json({ error: 'Failed to update Palette' });
  }
});

router.delete('/palettes/:id', requireRole('content', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('UPDATE products SET palette_id = NULL WHERE palette_id = ?', [req.params.id]);
    await db.run('DELETE FROM palettes WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_PALETTE', 'palette', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    console.error('Delete palette error:', e);
    res.status(500).json({ error: 'Failed to delete Palette' });
  }
});

// =====================================================================
// Curations (Shoppable Looks + Clickable Hotspots)
// =====================================================================
router.get('/curations', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all('SELECT * FROM curations ORDER BY display_order ASC, id ASC');
    res.json({
      items: rows.map(r => ({ ...r, hotspots: safeJsonParse(r.hotspots, []) }))
    });
  } catch (e) {
    console.error('Admin fetch curations error:', e);
    res.status(500).json({ error: 'Failed to load Curations' });
  }
});

router.post('/curations', requireRole('content', 'stylist', 'operations'), runUploadMiddleware(upload.single('image')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { title, description, image_url, hotspots, display_order, is_active } = req.body;
    if (!title) return res.status(400).json({ error: 'Curation title is required' });

    const stored = req.file ? await storeUploadedFile(db, req.file, req) : null;
    const finalImg = stored ? stored.url : String(image_url || '').trim();
    if (!finalImg) return res.status(400).json({ error: 'Curation look image is required' });

    const slug = makeSlug(req.body.slug || title, 'curation');
    const hotspotsJson = typeof hotspots === 'string' ? hotspots : JSON.stringify(Array.isArray(hotspots) ? hotspots : []);

    const insertRes = await db.run(
      `INSERT INTO curations (title, slug, description, image_url, hotspots, display_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [title.trim(), slug, description || '', finalImg, hotspotsJson, Number(display_order || 0), is_active === '0' ? 0 : 1]
    );
    await logAudit(db, req.user, 'CREATE_CURATION', 'curation', insertRes.lastID, { title });
    const created = await db.get('SELECT * FROM curations WHERE id = ?', [insertRes.lastID]);
    res.json({ success: true, item: created });
  } catch (e) {
    console.error('Create curation error:', e);
    res.status(500).json({ error: 'Failed to create Curation' });
  }
});

router.put('/curations/:id', requireRole('content', 'stylist', 'operations'), runUploadMiddleware(upload.single('image')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const existing = await db.get('SELECT * FROM curations WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Curation not found' });

    const stored = req.file ? await storeUploadedFile(db, req.file, req) : null;
    const finalImg = stored ? stored.url : (req.body.image_url !== undefined ? String(req.body.image_url).trim() : existing.image_url);
    const hotspotsJson = req.body.hotspots !== undefined
      ? (typeof req.body.hotspots === 'string' ? req.body.hotspots : JSON.stringify(req.body.hotspots || []))
      : existing.hotspots;

    await db.run(
      `UPDATE curations
       SET title = ?, description = ?, image_url = ?, hotspots = ?, display_order = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        req.body.title !== undefined ? req.body.title : existing.title,
        req.body.description !== undefined ? req.body.description : existing.description,
        finalImg,
        hotspotsJson,
        req.body.display_order !== undefined ? Number(req.body.display_order) : existing.display_order,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_CURATION', 'curation', existing.id, { title: req.body.title || existing.title });
    const updated = await db.get('SELECT * FROM curations WHERE id = ?', [existing.id]);
    res.json({ success: true, item: updated });
  } catch (e) {
    console.error('Update curation error:', e);
    res.status(500).json({ error: 'Failed to update Curation' });
  }
});

router.delete('/curations/:id', requireRole('content', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM curations WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_CURATION', 'curation', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    console.error('Delete curation error:', e);
    res.status(500).json({ error: 'Failed to delete Curation' });
  }
});

// =====================================================================
// CMS Blocks, Quotations & Store Settings
// =====================================================================
router.get('/cms', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const blocks = await db.all('SELECT * FROM cms_blocks ORDER BY key ASC');
    res.json({
      items: blocks.map(b => ({ ...b, meta: safeJsonParse(b.meta, {}) }))
    });
  } catch (e) {
    console.error('Admin fetch CMS error:', e);
    res.status(500).json({ error: 'Failed to load CMS blocks' });
  }
});

router.put('/cms/:key', requireRole('content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const key = String(req.params.key).trim();
    const { title, content, meta } = req.body;
    const metaJson = typeof meta === 'string' ? meta : JSON.stringify(meta || {});
    const existing = await db.get('SELECT key FROM cms_blocks WHERE key = ?', [key]);
    if (existing) {
      await db.run(
        'UPDATE cms_blocks SET title = ?, content = ?, meta = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
        [title || key, content || '', metaJson, req.user.id || null, key]
      );
    } else {
      await db.run(
        'INSERT INTO cms_blocks (key, title, content, meta, updated_by) VALUES (?, ?, ?, ?, ?)',
        [key, title || key, content || '', metaJson, req.user.id || null]
      );
    }
    await logAudit(db, req.user, 'UPDATE_CMS_BLOCK', 'cms_block', key, { title });
    const updated = await db.get('SELECT * FROM cms_blocks WHERE key = ?', [key]);
    res.json({ success: true, item: { ...updated, meta: safeJsonParse(updated.meta, {}) } });
  } catch (e) {
    console.error('Update CMS block error:', e);
    res.status(500).json({ error: 'Failed to save CMS block' });
  }
});

router.get('/quotations', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM quotations ORDER BY display_order ASC, id ASC');
    res.json({ items });
  } catch (e) {
    console.error('Fetch quotations error:', e);
    res.status(500).json({ error: 'Failed to load quotations' });
  }
});

router.post('/quotations', requireRole('content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { quote_text, author, source, display_order, start_date, end_date, is_active } = req.body;
    if (!quote_text || !author) {
      return res.status(400).json({ error: 'Exact quote wording and verified author/attribution are required' });
    }
    const insertRes = await db.run(
      `INSERT INTO quotations (quote_text, author, source, display_order, start_date, end_date, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [quote_text.trim(), author.trim(), source || '', Number(display_order || 0), start_date || null, end_date || null, is_active === 0 || is_active === '0' ? 0 : 1]
    );
    await logAudit(db, req.user, 'CREATE_QUOTATION', 'quotation', insertRes.lastID, { author });
    res.json({ success: true, id: insertRes.lastID });
  } catch (e) {
    console.error('Create quotation error:', e);
    res.status(500).json({ error: 'Failed to create quotation' });
  }
});

router.put('/quotations/:id', requireRole('content'), async (req, res) => {
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM quotations WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Quotation not found' });

    const quoteText = req.body.quote_text !== undefined ? req.body.quote_text : existing.quote_text;
    const author = req.body.author !== undefined ? req.body.author : existing.author;
    if (!String(quoteText || '').trim() || !String(author || '').trim()) {
      return res.status(400).json({ error: 'Quote text and verified author are required' });
    }

    await db.run(
      `UPDATE quotations
       SET quote_text = ?, author = ?, source = ?, display_order = ?, start_date = ?, end_date = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        quoteText.trim(),
        author.trim(),
        req.body.source !== undefined ? req.body.source : existing.source,
        req.body.display_order !== undefined ? Number(req.body.display_order) : existing.display_order,
        req.body.start_date !== undefined ? (req.body.start_date || null) : existing.start_date,
        req.body.end_date !== undefined ? (req.body.end_date || null) : existing.end_date,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_QUOTATION', 'quotation', existing.id, { author });
    res.json({ success: true });
  } catch (e) {
    console.error('Update quotation error:', e);
    res.status(500).json({ error: 'Failed to update quotation' });
  }
});

router.delete('/quotations/:id', requireRole('content'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM quotations WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_QUOTATION', 'quotation', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    console.error('Delete quotation error:', e);
    res.status(500).json({ error: 'Failed to delete quotation' });
  }
});

router.get('/settings', requireStaff, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all('SELECT key, value, updated_at FROM store_settings');
    const settings = {};
    for (const r of rows) settings[r.key] = safeJsonParse(r.value, {});
    res.json({ settings });
  } catch (e) {
    console.error('Fetch settings error:', e);
    res.status(500).json({ error: 'Failed to load store settings' });
  }
});

router.put('/settings/:key', requireRole('operations', 'finance', 'content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const key = String(req.params.key).trim();
    const valueJson = JSON.stringify(req.body.value !== undefined ? req.body.value : req.body);
    const existing = await db.get('SELECT key FROM store_settings WHERE key = ?', [key]);
    if (existing) {
      await db.run('UPDATE store_settings SET value = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?', [valueJson, req.user.id || null, key]);
    } else {
      await db.run('INSERT INTO store_settings (key, value, updated_by) VALUES (?, ?, ?)', [key, valueJson, req.user.id || null]);
    }
    await logAudit(db, req.user, 'UPDATE_SETTING', 'store_setting', key, req.body);
    res.json({ success: true, key, value: safeJsonParse(valueJson, {}) });
  } catch (e) {
    console.error('Update setting error:', e);
    res.status(500).json({ error: 'Failed to save store setting' });
  }
});

// =====================================================================
// Users, RBAC Roles & Audit Logs
// =====================================================================
router.get('/users', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    const users = await db.all('SELECT id, name, email, role, is_verified, ze_credit_balance, created_at FROM users ORDER BY created_at DESC');
    res.json(users);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.put('/users/:id/role', requireRole('super_admin'), async (req, res) => {
  const { role } = req.body;
  if (!ALL_ROLES.has(String(role || '').toLowerCase())) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  try {
    const db = await getDb();
    const nextRole = String(role).toLowerCase();
    await db.run('UPDATE users SET role = ? WHERE id = ?', [nextRole, req.params.id]);
    await logAudit(db, req.user, 'UPDATE_USER_ROLE', 'user', req.params.id, { role: nextRole });
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

router.delete('/users/:id', requireRole('super_admin'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM users WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_USER', 'user', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

router.get('/audit-logs', requireRole('operations', 'finance', 'super_admin'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 100');
    res.json({ items });
  } catch (e) {
    console.error('Audit logs fetch error:', e);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// =====================================================================
// Orders (Admin List & Status Updates)
// =====================================================================
router.get('/orders', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    const orders = await db.all('SELECT * FROM orders ORDER BY created_at DESC');
    res.json(orders);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

router.put('/orders/:id/status', requireRole('operations'), async (req, res) => {
  const { status, note } = req.body;
  if (!status) {
    return res.status(400).json({ error: 'Status is required' });
  }
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    await db.run('UPDATE orders SET status = ? WHERE id = ?', [status, order.id]);

    // Maintain internal fulfilment status history & dispatch/delivery timestamps
    let ful = await db.get('SELECT * FROM order_fulfilment_records WHERE order_id = ?', [order.id]);
    const history = safeJsonParse(ful?.status_history, []);
    history.push({ status, actor_email: req.user?.email || 'staff', note: note || '', at: new Date().toISOString() });

    const setDispatched = status === 'dispatched';
    const setDelivered = status === 'delivered';
    if (!ful) {
      await db.run(
        `INSERT INTO order_fulfilment_records (order_id, status_history, dispatched_at, delivered_at)
         VALUES (?, ?, ?, ?)`,
        [order.id, JSON.stringify(history), setDispatched ? new Date().toISOString() : null, setDelivered ? new Date().toISOString() : null]
      );
      ful = await db.get('SELECT * FROM order_fulfilment_records WHERE order_id = ?', [order.id]);
    } else {
      await db.run(
        `UPDATE order_fulfilment_records
         SET status_history = ?,
             dispatched_at = CASE WHEN ? THEN COALESCE(dispatched_at, CURRENT_TIMESTAMP) ELSE dispatched_at END,
             delivered_at = CASE WHEN ? THEN COALESCE(delivered_at, CURRENT_TIMESTAMP) ELSE delivered_at END,
             updated_at = CURRENT_TIMESTAMP
         WHERE order_id = ?`,
        [JSON.stringify(history), setDispatched, setDelivered, order.id]
      );
    }

    await logAudit(db, req.user, 'UPDATE_ORDER_STATUS', 'order', order.id, { status });

    // Customer notification
    let notifyEmail = order.guest_email || null;
    if (!notifyEmail && order.user_id) {
      const u = await db.get('SELECT email FROM users WHERE id = ?', [order.user_id]);
      if (u) notifyEmail = u.email;
    }
    const labelMap = {
      pending: 'Pending',
      payment_confirmed: 'Payment Confirmed',
      preorder_confirmed: 'Pre-order Confirmed',
      processing: 'Processing / Production',
      quality_check: 'Quality Check',
      ready_for_dispatch: 'Ready for Dispatch',
      dispatched: 'Dispatched',
      delivered: 'Delivered',
      cancelled: 'Cancelled'
    };
    const riderInfo = ful ? {
      rider_name: ful.rider_name_snapshot,
      rider_phone: ful.rider_phone_snapshot,
      tracking_reference: ful.tracking_reference
    } : null;
    sendOrderStatusEmail(notifyEmail, order, labelMap[status] || status, riderInfo).catch(() => {});

    // Trigger deferred Surprise Gift email when marked Delivered
    if (status === 'delivered' && order.gift_mode === 'surprise' && order.recipient_email) {
      const items = safeJsonParse(order.items, []);
      sendGiftNotification(order.recipient_email, order.gift_message, order.giver_name || 'A Friend', items).catch(() => {});
    }

    res.json({ success: true });
  } catch (e) {
    console.error('DB Update Error:', e);
    res.status(500).json({ error: 'Failed to update order status' });
  }
});

// Admin-Only Internal Fulfilment, Packing Records & Rider Assignment
router.get('/orders/:id/fulfilment', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const ful = await db.get('SELECT * FROM order_fulfilment_records WHERE order_id = ?', [req.params.id]);
    const complaints = await db.all('SELECT * FROM order_complaints WHERE order_id = ? ORDER BY created_at DESC', [req.params.id]);
    res.json({
      fulfilment: ful ? {
        ...ful,
        checklist: safeJsonParse(ful.checklist, {}),
        packing_media: safeJsonParse(ful.packing_media, []),
        status_history: safeJsonParse(ful.status_history, [])
      } : null,
      complaints: complaints.map(c => ({ ...c, evidence_urls: safeJsonParse(c.evidence_urls, []) }))
    });
  } catch (e) {
    console.error('Fetch fulfilment error:', e);
    res.status(500).json({ error: 'Failed to load internal fulfilment record' });
  }
});

router.put('/orders/:id/fulfilment', requireRole('operations'), runUploadMiddleware(upload.array('packing_files', 6)), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const existing = await db.get('SELECT * FROM order_fulfilment_records WHERE order_id = ?', [order.id]);
    const uploaded = await persistUploadedFiles(req.files, req);
    const preserved = req.body.existing_packing_media !== undefined
      ? safeJsonParse(req.body.existing_packing_media, [])
      : safeJsonParse(existing?.packing_media, []);
    const packingMedia = [...(Array.isArray(preserved) ? preserved : []), ...uploaded];

    let riderName = req.body.rider_name_snapshot ?? existing?.rider_name_snapshot ?? null;
    let riderPhone = req.body.rider_phone_snapshot ?? existing?.rider_phone_snapshot ?? null;
    const riderId = req.body.rider_id ? Number(req.body.rider_id) : (existing?.rider_id || null);
    if (req.body.rider_id && /^\d+$/.test(String(req.body.rider_id))) {
      const rRow = await db.get('SELECT name, phone FROM riders WHERE id = ?', [Number(req.body.rider_id)]);
      if (rRow) {
        riderName = rRow.name;
        riderPhone = rRow.phone;
      }
    }

    const checklistJson = typeof req.body.checklist === 'string'
      ? req.body.checklist
      : JSON.stringify(req.body.checklist || safeJsonParse(existing?.checklist, {}));

    if (!existing) {
      await db.run(
        `INSERT INTO order_fulfilment_records (
          order_id, picker_name, checker_name, packer_name, checklist, packing_media,
          rider_id, rider_name_snapshot, rider_phone_snapshot, tracking_reference, status_history
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          order.id,
          req.body.picker_name || '',
          req.body.checker_name || '',
          req.body.packer_name || '',
          checklistJson,
          JSON.stringify(packingMedia),
          riderId,
          riderName,
          riderPhone,
          req.body.tracking_reference || '',
          JSON.stringify([])
        ]
      );
    } else {
      await db.run(
        `UPDATE order_fulfilment_records
         SET picker_name = ?, checker_name = ?, packer_name = ?, checklist = ?, packing_media = ?,
             rider_id = ?, rider_name_snapshot = ?, rider_phone_snapshot = ?, tracking_reference = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE order_id = ?`,
        [
          req.body.picker_name !== undefined ? req.body.picker_name : existing.picker_name,
          req.body.checker_name !== undefined ? req.body.checker_name : existing.checker_name,
          req.body.packer_name !== undefined ? req.body.packer_name : existing.packer_name,
          checklistJson,
          JSON.stringify(packingMedia),
          riderId,
          riderName,
          riderPhone,
          req.body.tracking_reference !== undefined ? req.body.tracking_reference : existing.tracking_reference,
          order.id
        ]
      );
    }

    await logAudit(db, req.user, 'UPDATE_FULFILMENT', 'order', order.id, { rider_id: riderId, riderName });
    const updated = await db.get('SELECT * FROM order_fulfilment_records WHERE order_id = ?', [order.id]);
    res.json({
      success: true,
      fulfilment: {
        ...updated,
        checklist: safeJsonParse(updated.checklist, {}),
        packing_media: safeJsonParse(updated.packing_media, []),
        status_history: safeJsonParse(updated.status_history, [])
      }
    });
  } catch (e) {
    console.error('Update fulfilment error:', e);
    res.status(500).json({ error: 'Failed to save internal fulfilment record' });
  }
});

// =====================================================================
// Site Media Management (Hero Banners, Lookbook, Backgrounds, Editorial)
// =====================================================================
const ALLOWED_MEDIA_SECTIONS = new Set(['hero_banner', 'lookbook', 'lookbook_still', 'background', 'editorial']);

router.get('/media', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureSiteMediaReady(db);
    const items = await db.all('SELECT * FROM site_media ORDER BY section ASC, sort_order ASC, id ASC');
    res.json({ items });
  } catch (e) {
    console.error('Admin fetch media error:', e);
    res.status(500).json({ error: 'Failed to load site media' });
  }
});

router.post('/media', requireRole('content'), runUploadMiddleware(upload.single('image')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureSiteMediaReady(db);

    const section = String(req.body.section || '').trim();
    if (!ALLOWED_MEDIA_SECTIONS.has(section)) {
      return res.status(400).json({ error: 'Invalid media section' });
    }

    const slotKey = req.body.slot_key ? String(req.body.slot_key).trim() : null;
    const stored = req.file ? await storeUploadedFile(db, req.file, req) : null;
    const uploadedUrl = stored ? stored.url : '';
    const uploadedPublicId = stored ? (stored.storageId || null) : null;
    const providedUrl = String(req.body.image_url || '').trim();
    const imageUrl = uploadedUrl || providedUrl;

    if (!imageUrl) {
      return res.status(400).json({ error: 'Please upload an image file or provide an image URL' });
    }

    if (slotKey) {
      const existingSlot = await db.get('SELECT * FROM site_media WHERE slot_key = ?', [slotKey]);
      if (existingSlot) {
        const nextPublicId = uploadedPublicId || (imageUrl === existingSlot.image_url ? existingSlot.cloudinary_public_id : null);
        if (existingSlot.cloudinary_public_id && existingSlot.cloudinary_public_id !== nextPublicId) {
          await destroyStoredAsset(db, existingSlot.cloudinary_public_id);
        }
        await db.run(
          `UPDATE site_media
           SET title = ?, subtitle = ?, alt_text = ?, image_url = ?, cloudinary_public_id = ?, is_active = 1
           WHERE id = ?`,
          [
            req.body.title !== undefined ? req.body.title : existingSlot.title,
            req.body.subtitle !== undefined ? req.body.subtitle : existingSlot.subtitle,
            req.body.alt_text !== undefined ? req.body.alt_text : (req.body.title || existingSlot.alt_text),
            imageUrl,
            nextPublicId,
            existingSlot.id
          ]
        );
        const updated = await db.get('SELECT * FROM site_media WHERE id = ?', [existingSlot.id]);
        await logAudit(db, req.user, 'UPDATE_MEDIA_SLOT', 'site_media', existingSlot.id, { slotKey });
        return res.json({ success: true, item: updated });
      }
    }

    const maxSortRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM site_media WHERE section = ?', [section]);
    const sortOrder = req.body.sort_order !== undefined && req.body.sort_order !== ''
      ? Number(req.body.sort_order)
      : Number(maxSortRow?.max_sort || 0) + 1;

    const insertRes = await db.run(
      `INSERT INTO site_media (
          section, slot_key, title, eyebrow, subtitle,
          cta_text, cta_href, secondary_cta_text, secondary_cta_href,
          image_url, cloudinary_public_id, alt_text, sort_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1) RETURNING id`,
      [
        section,
        slotKey,
        req.body.title || '',
        req.body.eyebrow || '',
        req.body.subtitle || '',
        req.body.cta_text || '',
        req.body.cta_href || '',
        req.body.secondary_cta_text || '',
        req.body.secondary_cta_href || '',
        imageUrl,
        uploadedPublicId,
        req.body.alt_text || req.body.title || '',
        sortOrder
      ]
    );

    const created = await db.get('SELECT * FROM site_media WHERE id = ?', [insertRes.lastID]);
    await logAudit(db, req.user, 'CREATE_MEDIA', 'site_media', insertRes.lastID, { section });
    res.json({ success: true, item: created });
  } catch (e) {
    console.error('Admin create media error:', e);
    res.status(500).json({ error: 'Failed to save media item' });
  }
});

router.post('/media/batch', requireRole('content'), runUploadMiddleware(upload.array('images', 10)), async (req, res) => {
  try {
    const db = await getDb();
    await ensureSiteMediaReady(db);

    const section = String(req.body.section || 'lookbook').trim();
    if (!['hero_banner', 'lookbook', 'lookbook_still'].includes(section)) {
      return res.status(400).json({ error: 'Batch upload supports hero_banner, lookbook, or lookbook_still' });
    }
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Select at least one image file to upload' });
    }

    const maxSortRow = await db.get('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM site_media WHERE section = ?', [section]);
    let nextSort = Number(maxSortRow?.max_sort || 0);
    const createdItems = [];

    for (const file of req.files) {
      nextSort += 1;
      const stored = await storeUploadedFile(db, file, req);
      const numLabel = String(nextSort).padStart(2, '0');
      const defaultEyebrow = section === 'lookbook'
        ? `Look ${numLabel}`
        : section === 'lookbook_still'
          ? `Detail ${numLabel}`
          : `Palette ${numLabel}`;
      const defaultTitle = req.body.title || (section === 'hero_banner' ? 'Art Pieces, *thoughtfully* made.' : `Lookbook Study ${numLabel}`);
      const defaultHref = req.body.cta_href || 'collections.html';

      const insertRes = await db.run(
        `INSERT INTO site_media (
            section, title, eyebrow, subtitle, cta_text, cta_href,
            image_url, cloudinary_public_id, alt_text, sort_order, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1) RETURNING id`,
        [
          section,
          defaultTitle,
          req.body.eyebrow || defaultEyebrow,
          req.body.subtitle || '',
          req.body.cta_text || (section === 'hero_banner' ? 'Explore Palettes' : 'View'),
          defaultHref,
          stored.url,
          stored.storageId || null,
          req.body.alt_text || defaultTitle,
          nextSort
        ]
      );
      const row = await db.get('SELECT * FROM site_media WHERE id = ?', [insertRes.lastID]);
      if (row) createdItems.push(row);
    }

    await logAudit(db, req.user, 'BATCH_UPLOAD_MEDIA', 'site_media', section, { count: createdItems.length });
    res.json({ success: true, items: createdItems });
  } catch (e) {
    console.error('Admin batch upload media error:', e);
    res.status(500).json({ error: 'Failed to batch upload images' });
  }
});

router.put('/media/:id', requireRole('content'), runUploadMiddleware(upload.single('image')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureSiteMediaReady(db);

    const existing = await db.get('SELECT * FROM site_media WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Media item not found' });
    }

    const removeImage = req.body.remove_image === 'true' || req.body.remove_image === true;
    let nextImageUrl = existing.image_url;
    let nextPublicId = existing.cloudinary_public_id;
    let nextActive = req.body.is_active !== undefined
      ? (req.body.is_active === '1' || req.body.is_active === 'true' || req.body.is_active === 1 || req.body.is_active === true ? 1 : 0)
      : existing.is_active;

    if (req.file) {
      const stored = await storeUploadedFile(db, req.file, req);
      if (existing.cloudinary_public_id && existing.cloudinary_public_id !== stored.storageId) {
        await destroyStoredAsset(db, existing.cloudinary_public_id);
      }
      nextImageUrl = stored.url;
      nextPublicId = stored.storageId || null;
      nextActive = 1;
    } else if (removeImage) {
      await destroyStoredAsset(db, existing.cloudinary_public_id);
      nextImageUrl = '';
      nextPublicId = null;
      nextActive = 0;
    } else if (req.body.image_url !== undefined) {
      const cleaned = String(req.body.image_url).trim();
      if (cleaned !== existing.image_url && existing.cloudinary_public_id) {
        await destroyStoredAsset(db, existing.cloudinary_public_id);
        nextPublicId = null;
      }
      nextImageUrl = cleaned;
      if (cleaned) nextActive = 1;
    }

    await db.run(
      `UPDATE site_media
       SET title = ?, eyebrow = ?, subtitle = ?, cta_text = ?, cta_href = ?,
           secondary_cta_text = ?, secondary_cta_href = ?, image_url = ?,
           cloudinary_public_id = ?, alt_text = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [
        req.body.title !== undefined ? req.body.title : existing.title,
        req.body.eyebrow !== undefined ? req.body.eyebrow : existing.eyebrow,
        req.body.subtitle !== undefined ? req.body.subtitle : existing.subtitle,
        req.body.cta_text !== undefined ? req.body.cta_text : existing.cta_text,
        req.body.cta_href !== undefined ? req.body.cta_href : existing.cta_href,
        req.body.secondary_cta_text !== undefined ? req.body.secondary_cta_text : existing.secondary_cta_text,
        req.body.secondary_cta_href !== undefined ? req.body.secondary_cta_href : existing.secondary_cta_href,
        nextImageUrl,
        nextPublicId,
        req.body.alt_text !== undefined ? req.body.alt_text : existing.alt_text,
        req.body.sort_order !== undefined && req.body.sort_order !== '' ? Number(req.body.sort_order) : existing.sort_order,
        nextActive,
        existing.id
      ]
    );

    const updated = await db.get('SELECT * FROM site_media WHERE id = ?', [existing.id]);
    res.json({ success: true, item: updated });
  } catch (e) {
    console.error('Admin update media error:', e);
    res.status(500).json({ error: 'Failed to update media item' });
  }
});

router.delete('/media/:id', requireRole('content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureSiteMediaReady(db);

    const existing = await db.get('SELECT * FROM site_media WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Media item not found' });
    }

    await destroyStoredAsset(db, existing.cloudinary_public_id);

    if (existing.slot_key) {
      await db.run(
        "UPDATE site_media SET image_url = '', cloudinary_public_id = NULL, is_active = 0 WHERE id = ?",
        [existing.id]
      );
      const cleared = await db.get('SELECT * FROM site_media WHERE id = ?', [existing.id]);
      return res.json({ success: true, cleared: true, item: cleared });
    }

    await db.run('DELETE FROM site_media WHERE id = ?', [existing.id]);
    await logAudit(db, req.user, 'DELETE_MEDIA', 'site_media', existing.id, null);
    res.json({ success: true, deleted: true });
  } catch (e) {
    console.error('Admin delete media error:', e);
    res.status(500).json({ error: 'Failed to remove media item' });
  }
});

router.post('/media/restore-defaults', requireRole('content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureSiteMediaReady(db);
    const storedRows = await db.all('SELECT cloudinary_public_id FROM site_media WHERE cloudinary_public_id IS NOT NULL');
    for (const row of storedRows) {
      await destroyStoredAsset(db, row.cloudinary_public_id);
    }
    await restoreDefaultSiteMedia(db);
    const items = await db.all('SELECT * FROM site_media ORDER BY section ASC, sort_order ASC, id ASC');
    await logAudit(db, req.user, 'RESTORE_DEFAULT_MEDIA', 'site_media', 'all', null);
    res.json({ success: true, items });
  } catch (e) {
    console.error('Admin restore media error:', e);
    res.status(500).json({ error: 'Failed to restore default media' });
  }
});

// =====================================================================
// Phase 2: Consultations, Curated Selections, Discounts, Shipping & Spa
// =====================================================================
router.get('/consultations', requireRole('stylist', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM consultations ORDER BY created_at DESC, id DESC');
    res.json({
      items: items.map(c => ({ ...c, measurements_snapshot: safeJsonParse(c.measurements_snapshot, null) }))
    });
  } catch (e) {
    console.error('Admin fetch consultations error:', e);
    res.status(500).json({ error: 'Failed to load consultations' });
  }
});

router.put('/consultations/:id', requireRole('stylist', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const existing = await db.get('SELECT * FROM consultations WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Consultation not found' });

    const meas = req.body.measurements_snapshot !== undefined
      ? (typeof req.body.measurements_snapshot === 'string' ? req.body.measurements_snapshot : JSON.stringify(req.body.measurements_snapshot))
      : existing.measurements_snapshot;

    await db.run(
      `UPDATE consultations
       SET status = ?, rep_id = ?, measurements_snapshot = ?, fit_preferences = ?,
           undertone_notes = ?, colour_palette_notes = ?, rep_notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        req.body.status || existing.status,
        req.user.id || existing.rep_id,
        meas,
        req.body.fit_preferences !== undefined ? req.body.fit_preferences : existing.fit_preferences,
        req.body.undertone_notes !== undefined ? req.body.undertone_notes : existing.undertone_notes,
        req.body.colour_palette_notes !== undefined ? req.body.colour_palette_notes : existing.colour_palette_notes,
        req.body.rep_notes !== undefined ? req.body.rep_notes : existing.rep_notes,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_CONSULTATION', 'consultation', existing.id, { status: req.body.status || existing.status });
    const updated = await db.get('SELECT * FROM consultations WHERE id = ?', [existing.id]);
    res.json({ success: true, item: updated });
  } catch (e) {
    console.error('Admin update consultation error:', e);
    res.status(500).json({ error: 'Failed to update consultation' });
  }
});

router.get('/curated-selections', requireRole('stylist', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM curated_selections ORDER BY created_at DESC, id DESC');
    res.json({ items: items.map(s => ({ ...s, items: safeJsonParse(s.items, []) })) });
  } catch (e) {
    console.error('Admin fetch curated selections error:', e);
    res.status(500).json({ error: 'Failed to load curated selections' });
  }
});

router.post('/curated-selections', requireRole('stylist', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { user_id, customer_email, consultation_id, title, notes, items, is_active } = req.body;
    if (!title || !customer_email) {
      return res.status(400).json({ error: 'Customer email and selection title are required' });
    }
    const cleanEmail = String(customer_email).trim().toLowerCase();
    let resolvedUserId = user_id || null;
    if (!resolvedUserId) {
      const matchedUser = await db.get('SELECT id, name FROM users WHERE LOWER(email) = ?', [cleanEmail]);
      if (matchedUser) resolvedUserId = matchedUser.id;
    }

    const itemsJson = typeof items === 'string' ? items : JSON.stringify(Array.isArray(items) ? items : []);
    const insertRes = await db.run(
      `INSERT INTO curated_selections (user_id, customer_email, consultation_id, title, notes, items, created_by, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [resolvedUserId, cleanEmail, consultation_id || null, title.trim(), notes || '', itemsJson, req.user.id || null, is_active === 0 ? 0 : 1]
    );

    if (consultation_id) {
      await db.run("UPDATE consultations SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [consultation_id]);
    }
    await logAudit(db, req.user, 'CREATE_CURATED_SELECTION', 'curated_selection', insertRes.lastID, { customer_email: cleanEmail, title });
    sendCuratedSelectionEmail(cleanEmail, cleanEmail.split('@')[0], title.trim()).catch(() => {});

    const created = await db.get('SELECT * FROM curated_selections WHERE id = ?', [insertRes.lastID]);
    res.json({ success: true, item: { ...created, items: safeJsonParse(created.items, []) } });
  } catch (e) {
    console.error('Create curated selection error:', e);
    res.status(500).json({ error: 'Failed to save curated selection' });
  }
});

router.put('/curated-selections/:id', requireRole('stylist', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM curated_selections WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Curated selection not found' });

    const itemsJson = req.body.items !== undefined
      ? (typeof req.body.items === 'string' ? req.body.items : JSON.stringify(req.body.items || []))
      : existing.items;

    await db.run(
      `UPDATE curated_selections SET title = ?, notes = ?, items = ?, is_active = ? WHERE id = ?`,
      [
        req.body.title || existing.title,
        req.body.notes !== undefined ? req.body.notes : existing.notes,
        itemsJson,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_CURATED_SELECTION', 'curated_selection', existing.id, { title: req.body.title || existing.title });
    res.json({ success: true });
  } catch (e) {
    console.error('Update curated selection error:', e);
    res.status(500).json({ error: 'Failed to update curated selection' });
  }
});

router.delete('/curated-selections/:id', requireRole('stylist', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM curated_selections WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_CURATED_SELECTION', 'curated_selection', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete curated selection' });
  }
});

// Discount Codes CRUD
router.get('/discount-codes', requireRole('operations', 'finance', 'content'), async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM discount_codes ORDER BY id DESC');
    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch discount codes' });
  }
});

router.post('/discount-codes', requireRole('operations', 'finance', 'content'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { code, type, value, min_order, max_uses, starts_at, ends_at, is_active } = req.body;
    const upper = String(code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!upper) return res.status(400).json({ error: 'Promo code is required' });
    const normType = type === 'fixed' ? 'fixed' : 'percent';
    const numValue = Number(value);
    if (!Number.isFinite(numValue) || numValue <= 0) {
      return res.status(400).json({ error: 'Discount value must be greater than 0' });
    }
    if (normType === 'percent' && numValue > 100) {
      return res.status(400).json({ error: 'Percentage must be between 1 and 100' });
    }
    const duplicate = await db.get('SELECT id FROM discount_codes WHERE UPPER(code) = ?', [upper]);
    if (duplicate) {
      return res.status(409).json({ error: `Promo code "${upper}" already exists` });
    }
    const insertRes = await db.run(
      `INSERT INTO discount_codes (code, type, value, min_order, max_uses, starts_at, ends_at, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [upper, normType, numValue, Number(min_order || 0), max_uses ? Number(max_uses) : null, starts_at || null, ends_at || null, is_active === 0 ? 0 : 1]
    );
    await logAudit(db, req.user, 'CREATE_DISCOUNT_CODE', 'discount_code', insertRes.lastID, { code: upper, type: normType, value: numValue });
    res.json({ success: true, id: insertRes.lastID, code: upper });
  } catch (e) {
    console.error('Create discount code error:', e);
    if (e.code === '23505') return res.status(409).json({ error: 'This promo code already exists' });
    res.status(500).json({ error: 'Failed to create promo code' });
  }
});

router.put('/discount-codes/:id', requireRole('operations', 'finance', 'content'), async (req, res) => {
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM discount_codes WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Promo code not found' });
    const nextCode = req.body.code !== undefined
      ? String(req.body.code || '').trim().toUpperCase().replace(/\s+/g, '')
      : existing.code;
    if (!nextCode) return res.status(400).json({ error: 'Promo code cannot be empty' });
    const nextType = req.body.type !== undefined
      ? (req.body.type === 'fixed' ? 'fixed' : 'percent')
      : existing.type;
    const nextValue = req.body.value !== undefined ? Number(req.body.value) : Number(existing.value);
    if (!Number.isFinite(nextValue) || nextValue <= 0) {
      return res.status(400).json({ error: 'Discount value must be greater than 0' });
    }
    if (nextType === 'percent' && nextValue > 100) {
      return res.status(400).json({ error: 'Percentage must be between 1 and 100' });
    }
    if (nextCode !== existing.code) {
      const duplicate = await db.get('SELECT id FROM discount_codes WHERE UPPER(code) = ? AND id != ?', [nextCode, existing.id]);
      if (duplicate) return res.status(409).json({ error: `Promo code "${nextCode}" already exists` });
    }
    await db.run(
      `UPDATE discount_codes SET code = ?, type = ?, value = ?, min_order = ?, max_uses = ?, starts_at = ?, ends_at = ?, is_active = ? WHERE id = ?`,
      [
        nextCode,
        nextType,
        nextValue,
        req.body.min_order !== undefined ? Number(req.body.min_order) : existing.min_order,
        req.body.max_uses !== undefined ? (req.body.max_uses ? Number(req.body.max_uses) : null) : existing.max_uses,
        req.body.starts_at !== undefined ? (req.body.starts_at || null) : existing.starts_at,
        req.body.ends_at !== undefined ? (req.body.ends_at || null) : existing.ends_at,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_DISCOUNT_CODE', 'discount_code', existing.id, { code: nextCode, type: nextType, value: nextValue });
    res.json({ success: true });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'This promo code already exists' });
    res.status(500).json({ error: 'Failed to update promo code' });
  }
});

router.delete('/discount-codes/:id', requireRole('operations', 'finance', 'content'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM discount_codes WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_DISCOUNT_CODE', 'discount_code', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete discount code' });
  }
});

// Shipping Rates CRUD
router.get('/shipping-rates', requireRole('operations', 'finance'), async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM shipping_rates ORDER BY id ASC');
    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: 'Failed to load shipping rates' });
  }
});

router.post('/shipping-rates', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { state_or_zone, base_fee, per_kg_fee, estimated_days, is_active } = req.body;
    if (!state_or_zone) return res.status(400).json({ error: 'State or zone is required' });
    const insertRes = await db.run(
      'INSERT INTO shipping_rates (state_or_zone, base_fee, per_kg_fee, estimated_days, is_active) VALUES (?, ?, ?, ?, ?) RETURNING id',
      [state_or_zone.trim(), Number(base_fee || 0), Number(per_kg_fee || 0), estimated_days || '2-5 business days', is_active === 0 ? 0 : 1]
    );
    await logAudit(db, req.user, 'CREATE_SHIPPING_RATE', 'shipping_rate', insertRes.lastID, { state_or_zone });
    res.json({ success: true, id: insertRes.lastID });
  } catch (e) {
    res.status(500).json({ error: 'Failed to create shipping rate' });
  }
});

router.put('/shipping-rates/:id', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM shipping_rates WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Shipping rate not found' });
    await db.run(
      'UPDATE shipping_rates SET state_or_zone = ?, base_fee = ?, per_kg_fee = ?, estimated_days = ?, is_active = ? WHERE id = ?',
      [
        req.body.state_or_zone || existing.state_or_zone,
        req.body.base_fee !== undefined ? Number(req.body.base_fee) : existing.base_fee,
        req.body.per_kg_fee !== undefined ? Number(req.body.per_kg_fee) : existing.per_kg_fee,
        req.body.estimated_days !== undefined ? req.body.estimated_days : existing.estimated_days,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update shipping rate' });
  }
});

router.delete('/shipping-rates/:id', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM shipping_rates WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete shipping rate' });
  }
});

// Spa Entitlements Management
router.get('/spa-entitlements', requireRole('operations', 'finance'), async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM spa_entitlements ORDER BY issued_at DESC, id DESC');
    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: 'Failed to load spa entitlements' });
  }
});

router.put('/spa-entitlements/:id/redeem', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    const redeemedVal = req.body?.redeemed === 0 ? 0 : 1;
    await db.run(
      'UPDATE spa_entitlements SET redeemed = ?, redeemed_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = ?',
      [redeemedVal, redeemedVal, req.params.id]
    );
    await logAudit(db, req.user, 'UPDATE_SPA_ENTITLEMENT', 'spa_entitlement', req.params.id, { redeemed: redeemedVal });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update spa entitlement' });
  }
});

router.post('/spa-entitlements', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { code, order_id, customer_email, location, contact_phone, expires_at, redeemed } = req.body;
    const finalCode = String(code || '').trim().toUpperCase() ||
      `ZESPA-${Date.now().toString(36).toUpperCase().slice(-6)}${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
    const finalOrderId = order_id !== undefined && order_id !== null && String(order_id).trim() !== ''
      ? parseInt(order_id, 10)
      : null;
    if (finalOrderId !== null && (!Number.isInteger(finalOrderId) || finalOrderId <= 0)) {
      return res.status(400).json({ error: 'Order ID must be a positive number or left blank' });
    }
    const defaultExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const finalExpiry = expires_at ? new Date(expires_at).toISOString() : defaultExpiry;
    const redeemedVal = Number(redeemed) === 1 ? 1 : 0;

    const insertRes = await db.run(
      `INSERT INTO spa_entitlements (order_id, customer_email, code, location, contact_phone, expires_at, redeemed, redeemed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END) RETURNING id`,
      [
        finalOrderId,
        String(customer_email || '').trim() || null,
        finalCode,
        String(location || 'Gwarinpa, Abuja').trim() || 'Gwarinpa, Abuja',
        String(contact_phone || '+234 701 748 3293').trim() || '+234 701 748 3293',
        finalExpiry,
        redeemedVal,
        redeemedVal
      ]
    );
    await logAudit(db, req.user, 'CREATE_SPA_ENTITLEMENT', 'spa_entitlement', insertRes.lastID, { code: finalCode, order_id: finalOrderId });
    res.json({ success: true, id: insertRes.lastID, code: finalCode });
  } catch (e) {
    console.error('Create spa entitlement error:', e);
    res.status(500).json({ error: 'Failed to create spa entitlement (code or order ID may already exist)' });
  }
});

router.put('/spa-entitlements/:id', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid spa entitlement ID' });
    const existing = await db.get('SELECT * FROM spa_entitlements WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Spa entitlement not found' });

    const finalCode = req.body.code !== undefined ? String(req.body.code).trim().toUpperCase() : existing.code;
    const finalOrderId = req.body.order_id !== undefined
      ? (req.body.order_id !== null && String(req.body.order_id).trim() !== '' ? parseInt(req.body.order_id, 10) : null)
      : existing.order_id;
    if (finalOrderId !== null && (!Number.isInteger(finalOrderId) || finalOrderId <= 0)) {
      return res.status(400).json({ error: 'Order ID must be a positive number or left blank' });
    }
    const finalExpiry = req.body.expires_at ? new Date(req.body.expires_at).toISOString() : existing.expires_at;
    const redeemedVal = req.body.redeemed !== undefined ? (Number(req.body.redeemed) === 1 ? 1 : 0) : existing.redeemed;

    await db.run(
      `UPDATE spa_entitlements
       SET code = ?, order_id = ?, customer_email = ?, location = ?, contact_phone = ?, expires_at = ?,
           redeemed = ?, redeemed_at = CASE WHEN ? = 1 THEN COALESCE(redeemed_at, CURRENT_TIMESTAMP) ELSE NULL END
       WHERE id = ?`,
      [
        finalCode || existing.code,
        finalOrderId,
        req.body.customer_email !== undefined ? (String(req.body.customer_email).trim() || null) : existing.customer_email,
        req.body.location !== undefined ? (String(req.body.location).trim() || 'Gwarinpa, Abuja') : existing.location,
        req.body.contact_phone !== undefined ? (String(req.body.contact_phone).trim() || '+234 701 748 3293') : existing.contact_phone,
        finalExpiry,
        redeemedVal,
        redeemedVal,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_SPA_ENTITLEMENT', 'spa_entitlement', existing.id, { code: finalCode });
    res.json({ success: true });
  } catch (e) {
    console.error('Update spa entitlement error:', e);
    res.status(500).json({ error: 'Failed to update spa entitlement' });
  }
});

router.delete('/spa-entitlements/:id', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid spa entitlement ID' });
    const result = await db.run('DELETE FROM spa_entitlements WHERE id = ?', [id]);
    if (!result || result.changes === 0) return res.status(404).json({ error: 'Spa entitlement not found' });
    await logAudit(db, req.user, 'DELETE_SPA_ENTITLEMENT', 'spa_entitlement', id, null);
    res.json({ success: true });
  } catch (e) {
    console.error('Delete spa entitlement error:', e);
    res.status(500).json({ error: 'Failed to delete spa entitlement' });
  }
});

// =====================================================================
// Phase 3: Delivery Riders Directory & Post-Delivery Complaints
// =====================================================================
router.get('/riders', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM riders ORDER BY id DESC');
    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: 'Failed to load riders directory' });
  }
});

router.post('/riders', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const { name, phone, vehicle_note, is_active } = req.body;
    if (!name || !phone) return res.status(400).json({ error: 'Rider name and phone are required' });
    const insertRes = await db.run(
      'INSERT INTO riders (name, phone, vehicle_note, is_active) VALUES (?, ?, ?, ?) RETURNING id',
      [name.trim(), phone.trim(), vehicle_note || '', is_active === 0 ? 0 : 1]
    );
    await logAudit(db, req.user, 'CREATE_RIDER', 'rider', insertRes.lastID, { name });
    res.json({ success: true, id: insertRes.lastID });
  } catch (e) {
    res.status(500).json({ error: 'Failed to create rider' });
  }
});

router.put('/riders/:id', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM riders WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Rider not found' });
    await db.run(
      'UPDATE riders SET name = ?, phone = ?, vehicle_note = ?, is_active = ? WHERE id = ?',
      [
        req.body.name || existing.name,
        req.body.phone || existing.phone,
        req.body.vehicle_note !== undefined ? req.body.vehicle_note : existing.vehicle_note,
        req.body.is_active !== undefined ? (Number(req.body.is_active) ? 1 : 0) : existing.is_active,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_RIDER', 'rider', existing.id, null);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update rider' });
  }
});

router.delete('/riders/:id', requireRole('operations'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM riders WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_RIDER', 'rider', req.params.id, null);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete rider' });
  }
});

router.get('/complaints', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all(`
      SELECT oc.*, o.tracking_token, o.total AS order_total, o.status AS order_status
      FROM order_complaints oc
      LEFT JOIN orders o ON o.id = oc.order_id
      ORDER BY oc.created_at DESC, oc.id DESC
    `);
    res.json({
      items: rows.map(c => ({ ...c, evidence_urls: safeJsonParse(c.evidence_urls, []) }))
    });
  } catch (e) {
    console.error('Fetch complaints error:', e);
    res.status(500).json({ error: 'Failed to load complaints' });
  }
});

router.put('/complaints/:id', requireRole('operations', 'finance'), async (req, res) => {
  try {
    const db = await getDb();
    const existing = await db.get('SELECT * FROM order_complaints WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Complaint not found' });

    const nextStatus = req.body.status || existing.status;
    const resType = req.body.resolution_type !== undefined ? req.body.resolution_type : existing.resolution_type;
    const resNotes = req.body.resolution_notes !== undefined ? req.body.resolution_notes : existing.resolution_notes;
    const refundAmt = req.body.refund_amount !== undefined && req.body.refund_amount !== ''
      ? Number(req.body.refund_amount)
      : existing.refund_amount;

    await db.run(
      `UPDATE order_complaints
       SET status = ?, resolution_type = ?, resolution_notes = ?, refund_amount = ?, resolved_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextStatus, resType, resNotes, refundAmt, req.user.id || null, existing.id]
    );
    await logAudit(db, req.user, 'UPDATE_COMPLAINT', 'order_complaint', existing.id, { status: nextStatus, resolution_type: resType });

    const updated = await db.get('SELECT * FROM order_complaints WHERE id = ?', [existing.id]);
    const order = await db.get('SELECT tracking_token, guest_email FROM orders WHERE id = ?', [existing.order_id]);
    const toEmail = existing.customer_email || order?.guest_email;
    sendComplaintResolutionEmail(toEmail, updated, existing.order_id, order?.tracking_token || '').catch(() => {});

    res.json({ success: true, item: { ...updated, evidence_urls: safeJsonParse(updated.evidence_urls, []) } });
  } catch (e) {
    console.error('Update complaint error:', e);
    res.status(500).json({ error: 'Failed to update complaint' });
  }
});

// =====================================================================
// PHASE 4: Paystack Refund Processor, Campaigns, Base Analytics & Finance
// =====================================================================

router.post('/complaints/:id/process-refund', requireRole('finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const complaint = await db.get('SELECT * FROM order_complaints WHERE id = ?', [req.params.id]);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });
    if (complaint.refund_choice !== 'original_payment') {
      return res.status(400).json({ error: 'Refund choice must be original_payment before processing Paystack refund' });
    }
    const amountNaira = Number(complaint.refund_amount || 0);
    if (amountNaira <= 0) {
      return res.status(400).json({ error: 'Approved refund amount must be greater than 0' });
    }

    const order = await db.get('SELECT * FROM orders WHERE id = ?', [complaint.order_id]);
    const payRef = String(order?.payment_reference || '').trim();
    const paystackKey = process.env.PAYSTACK_SECRET_KEY || 'sk_test_PLACEHOLDER';
    let mode = 'manual_recorded';
    let paystackResponse = null;

    if (payRef && payRef !== 'ZE-CREDIT-COVERED' && !paystackKey.includes('PLACEHOLDER')) {
      const resp = await axios.post(
        'https://api.paystack.co/refund',
        {
          transaction: payRef,
          amount: Math.round(amountNaira * 100),
          merchant_note: `Zë Complaint #${complaint.id} refund for Order #${complaint.order_id}`
        },
        {
          headers: {
            Authorization: `Bearer ${paystackKey}`,
            'Content-Type': 'application/json'
          }
        }
      );
      mode = 'paystack';
      paystackResponse = resp.data?.data || null;
    }

    await db.run(
      `UPDATE order_complaints
       SET status = 'closed', resolved_by = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [req.user.id || null, complaint.id]
    );
    await logAudit(db, req.user, 'PROCESS_PAYSTACK_REFUND', 'order_complaint', complaint.id, {
      order_id: complaint.order_id,
      amount: amountNaira,
      mode,
      payment_reference: payRef || null
    });

    res.json({ ok: true, mode, complaint_id: complaint.id, paystack: paystackResponse });
  } catch (e) {
    console.error('Process refund error:', e.response?.data || e.message || e);
    res.status(500).json({ error: e.response?.data?.message || 'Failed to process refund' });
  }
});

// Campaigns CRUD
function parseIdArrayInput(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      const parsed = safeJsonParse(trimmed, []);
      return Array.isArray(parsed) ? parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0) : [];
    }
    return trimmed.split(',').map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0);
  }
  return [];
}

router.get('/campaigns', requireRole('content', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all('SELECT * FROM campaigns ORDER BY id DESC');
    res.json({
      items: rows.map((c) => ({
        ...c,
        featured_palettes: safeJsonParse(c.featured_palettes, []),
        featured_products: safeJsonParse(c.featured_products, [])
      }))
    });
  } catch (e) {
    console.error('Admin campaigns list error:', e);
    res.status(500).json({ error: 'Failed to load campaigns' });
  }
});

router.post('/campaigns', requireRole('content', 'operations'), runUploadMiddleware(upload.single('banner_file')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Campaign name is required' });

    const slug = makeSlug(req.body.slug || name, 'campaign');
    let bannerUrl = req.body.banner_image ? String(req.body.banner_image).trim() : null;
    if (req.file) {
      const stored = await storeUploadedFile(db, req.file, req);
      if (stored?.url) bannerUrl = stored.url;
    }

    const featuredPalettes = JSON.stringify(parseIdArrayInput(req.body.featured_palettes));
    const featuredProducts = JSON.stringify(parseIdArrayInput(req.body.featured_products));
    const isActive = String(req.body.is_active) === 'false' || String(req.body.is_active) === '0' ? 0 : 1;

    const inserted = await db.run(
      `INSERT INTO campaigns (name, slug, description, start_date, end_date, featured_palettes, featured_products, banner_image, discount_code, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        name,
        slug,
        req.body.description || null,
        req.body.start_date || null,
        req.body.end_date || null,
        featuredPalettes,
        featuredProducts,
        bannerUrl,
        req.body.discount_code ? String(req.body.discount_code).trim().toUpperCase() : null,
        isActive
      ]
    );
    await logAudit(db, req.user, 'CREATE_CAMPAIGN', 'campaign', inserted.lastID, { name, slug });
    const row = await db.get('SELECT * FROM campaigns WHERE id = ?', [inserted.lastID]);
    res.status(201).json({
      success: true,
      item: {
        ...row,
        featured_palettes: safeJsonParse(row.featured_palettes, []),
        featured_products: safeJsonParse(row.featured_products, [])
      }
    });
  } catch (e) {
    console.error('Create campaign error:', e);
    res.status(500).json({ error: e.message || 'Failed to create campaign' });
  }
});

router.put('/campaigns/:id', requireRole('content', 'operations'), runUploadMiddleware(upload.single('banner_file')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const existing = await db.get('SELECT * FROM campaigns WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Campaign not found' });

    const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const slug = req.body.slug ? makeSlug(req.body.slug, 'campaign') : existing.slug;
    let bannerUrl = req.body.banner_image !== undefined ? (req.body.banner_image || null) : existing.banner_image;
    if (req.file) {
      const stored = await storeUploadedFile(db, req.file, req);
      if (stored?.url) bannerUrl = stored.url;
    }

    const featuredPalettes = req.body.featured_palettes !== undefined
      ? JSON.stringify(parseIdArrayInput(req.body.featured_palettes))
      : existing.featured_palettes;
    const featuredProducts = req.body.featured_products !== undefined
      ? JSON.stringify(parseIdArrayInput(req.body.featured_products))
      : existing.featured_products;
    const isActive = req.body.is_active !== undefined
      ? (String(req.body.is_active) === 'false' || String(req.body.is_active) === '0' ? 0 : 1)
      : existing.is_active;

    await db.run(
      `UPDATE campaigns
       SET name = ?, slug = ?, description = ?, start_date = ?, end_date = ?, featured_palettes = ?, featured_products = ?, banner_image = ?, discount_code = ?, is_active = ?
       WHERE id = ?`,
      [
        name,
        slug,
        req.body.description !== undefined ? req.body.description : existing.description,
        req.body.start_date !== undefined ? (req.body.start_date || null) : existing.start_date,
        req.body.end_date !== undefined ? (req.body.end_date || null) : existing.end_date,
        featuredPalettes,
        featuredProducts,
        bannerUrl,
        req.body.discount_code !== undefined ? (req.body.discount_code ? String(req.body.discount_code).trim().toUpperCase() : null) : existing.discount_code,
        isActive,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_CAMPAIGN', 'campaign', existing.id, { name, slug });
    const row = await db.get('SELECT * FROM campaigns WHERE id = ?', [existing.id]);
    res.json({
      success: true,
      item: {
        ...row,
        featured_palettes: safeJsonParse(row.featured_palettes, []),
        featured_products: safeJsonParse(row.featured_products, [])
      }
    });
  } catch (e) {
    console.error('Update campaign error:', e);
    res.status(500).json({ error: e.message || 'Failed to update campaign' });
  }
});

router.delete('/campaigns/:id', requireRole('content', 'operations'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM campaigns WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_CAMPAIGN', 'campaign', req.params.id, {});
    res.json({ success: true });
  } catch (e) {
    console.error('Delete campaign error:', e);
    res.status(500).json({ error: 'Failed to delete campaign' });
  }
});

// Base Analytics Summary
router.get('/analytics/summary', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
    const sinceIso = new Date(Date.now() - days * 86400000).toISOString();

    const events = await db.all('SELECT * FROM analytics_events WHERE created_at >= ?', [sinceIso]);
    const orders = await db.all("SELECT id, total, status FROM orders WHERE created_at >= ? AND COALESCE(status, 'pending') != 'cancelled'", [sinceIso]);
    const products = await db.all('SELECT id, title, price FROM products');
    const prodMap = new Map(products.map((p) => [Number(p.id), p]));

    const sessionSet = new Set();
    let pageViews = 0;
    let productViews = 0;
    let addToCart = 0;
    let checkoutStarts = 0;
    let purchaseEvents = 0;

    const sourceCounts = new Map();
    const pageCounts = new Map();
    const prodCounts = new Map();

    for (const ev of events) {
      if (ev.session_id) sessionSet.add(String(ev.session_id));
      if (ev.event_type === 'page_view') {
        pageViews++;
        const p = ev.page_path || '/';
        pageCounts.set(p, (pageCounts.get(p) || 0) + 1);
        const src = ev.utm_source || ev.referrer || 'Direct';
        sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
      } else if (ev.event_type === 'product_view') {
        productViews++;
        if (ev.product_id) {
          const pid = Number(ev.product_id);
          prodCounts.set(pid, (prodCounts.get(pid) || 0) + 1);
        }
      } else if (ev.event_type === 'add_to_cart') {
        addToCart++;
      } else if (ev.event_type === 'checkout_start') {
        checkoutStarts++;
      } else if (ev.event_type === 'purchase') {
        purchaseEvents++;
      }
    }

    const ordersCount = orders.length;
    const revenue = orders.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const sessions = sessionSet.size;
    const aov = ordersCount > 0 ? Math.round(revenue / ordersCount) : 0;
    const conversionRate = sessions > 0 ? Number(((ordersCount / sessions) * 100).toFixed(2)) : 0;

    const traffic_sources = Array.from(sourceCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([source, count]) => ({ source, visits: count }));

    const popular_pages = Array.from(pageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([page_path, views]) => ({ page_path, views }));

    const top_products = Array.from(prodCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([product_id, views]) => ({
        product_id,
        title: prodMap.get(product_id)?.title || `Art Piece #${product_id}`,
        price: Number(prodMap.get(product_id)?.price || 0),
        views
      }));

    res.json({
      days,
      kpis: {
        sessions,
        page_views: pageViews,
        product_views: productViews,
        add_to_cart: addToCart,
        checkout_starts: checkoutStarts,
        purchase_events: purchaseEvents,
        orders_count: ordersCount,
        revenue,
        aov,
        conversion_rate: conversionRate
      },
      traffic_sources,
      popular_pages,
      top_products
    });
  } catch (e) {
    console.error('Analytics summary error:', e);
    res.status(500).json({ error: 'Failed to load analytics summary' });
  }
});

// Advanced Analytics: Repeat Buyers, Funnel Step Rates, Campaign Attribution & Monthly Cohorts
router.get('/analytics/advanced', requireStaff, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 90));
    const sinceIso = new Date(Date.now() - days * 86400000).toISOString();

    const orders = await db.all(
      "SELECT id, user_id, guest_email, total, discount_code, discount_amount, created_at FROM orders WHERE created_at >= ? AND COALESCE(status, 'pending') != 'cancelled' ORDER BY created_at ASC, id ASC",
      [sinceIso]
    );
    const events = await db.all('SELECT event_type FROM analytics_events WHERE created_at >= ?', [sinceIso]);
    const campaigns = await db.all('SELECT name, discount_code FROM campaigns');
    const campByCode = new Map();
    for (const c of campaigns) {
      if (c.discount_code) campByCode.set(String(c.discount_code).trim().toUpperCase(), c.name);
    }

    const customerStats = new Map();
    const attrMap = new Map();
    const cohortMap = new Map();

    for (const o of orders) {
      const custKey = o.user_id
        ? `u:${o.user_id}`
        : (o.guest_email ? `e:${String(o.guest_email).trim().toLowerCase()}` : `o:${o.id}`);
      const amt = Number(o.total || 0);
      const disc = Number(o.discount_amount || 0);

      const entry = customerStats.get(custKey) || { count: 0, total: 0, firstAmt: amt, repeatAmt: 0 };
      entry.count += 1;
      entry.total += amt;
      if (entry.count > 1) entry.repeatAmt += amt;
      customerStats.set(custKey, entry);

      const code = o.discount_code ? String(o.discount_code).trim().toUpperCase() : '';
      if (code) {
        const ae = attrMap.get(code) || {
          code,
          campaign_name: campByCode.get(code) || 'Standalone Promo Code',
          orders: 0,
          revenue: 0,
          discounts: 0
        };
        ae.orders += 1;
        ae.revenue += amt;
        ae.discounts += disc;
        attrMap.set(code, ae);
      }

      const month = o.created_at ? new Date(o.created_at).toISOString().slice(0, 7) : 'Unknown';
      const coh = cohortMap.get(month) || { month, orders: 0, buyers: new Set(), revenue: 0 };
      coh.orders += 1;
      coh.buyers.add(custKey);
      coh.revenue += amt;
      cohortMap.set(month, coh);
    }

    let uniqueCustomers = 0;
    let repeatCustomers = 0;
    let newCustRevenue = 0;
    let returningCustRevenue = 0;
    for (const st of customerStats.values()) {
      uniqueCustomers += 1;
      newCustRevenue += st.firstAmt;
      if (st.count >= 2) {
        repeatCustomers += 1;
        returningCustRevenue += st.repeatAmt;
      }
    }

    const retention = {
      unique_customers: uniqueCustomers,
      repeat_customers: repeatCustomers,
      repeat_buyer_rate: uniqueCustomers > 0 ? Number(((repeatCustomers / uniqueCustomers) * 100).toFixed(2)) : 0,
      avg_orders_per_customer: uniqueCustomers > 0 ? Number((orders.length / uniqueCustomers).toFixed(2)) : 0,
      new_customer_revenue: newCustRevenue,
      returning_customer_revenue: returningCustRevenue
    };

    let pageViews = 0;
    let productViews = 0;
    let addToCart = 0;
    let checkoutStarts = 0;
    for (const ev of events) {
      if (ev.event_type === 'page_view') pageViews++;
      else if (ev.event_type === 'product_view') productViews++;
      else if (ev.event_type === 'add_to_cart') addToCart++;
      else if (ev.event_type === 'checkout_start') checkoutStarts++;
    }

    const pct = (num, den) => (den > 0 ? Number(((num / den) * 100).toFixed(2)) : 0);
    const funnel = {
      page_views: pageViews,
      product_views: productViews,
      add_to_cart: addToCart,
      checkout_starts: checkoutStarts,
      orders: orders.length,
      views_to_product_pct: pct(productViews, pageViews),
      product_to_cart_pct: pct(addToCart, productViews),
      cart_to_checkout_pct: pct(checkoutStarts, addToCart),
      checkout_to_order_pct: pct(orders.length, checkoutStarts)
    };

    const campaign_attribution = Array.from(attrMap.values()).sort((a, b) => b.revenue - a.revenue);
    const monthly_cohorts = Array.from(cohortMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((c) => ({ month: c.month, orders: c.orders, unique_buyers: c.buyers.size, revenue: c.revenue }));

    res.json({ days, retention, funnel, campaign_attribution, monthly_cohorts });
  } catch (e) {
    console.error('Advanced analytics error:', e);
    res.status(500).json({ error: 'Failed to load advanced analytics' });
  }
});

// Finance Summary (strictly separates Sales, Settlements, Refunds & Expenses)
router.get('/finance/summary', requireRole('finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
    const sinceIso = new Date(Date.now() - days * 86400000).toISOString();
    const sinceDate = sinceIso.slice(0, 10);

    const orders = await db.all(
      "SELECT id, total, delivery_fee, discount_amount, ze_credit_used, payment_reference, status, created_at FROM orders WHERE created_at >= ? AND COALESCE(status, 'pending') != 'cancelled'",
      [sinceIso]
    );

    const sales = {
      order_count: orders.length,
      gross_sales_total: 0,
      net_order_value: 0,
      discounts_given: 0,
      delivery_fees_collected: 0,
      ze_credit_redeemed: 0
    };
    const settlements = {
      paystack_settled_orders: 0,
      paystack_settled_amount: 0,
      pending_payment_amount: 0,
      credit_covered_orders: 0
    };

    for (const o of orders) {
      const total = Number(o.total || 0);
      const disc = Number(o.discount_amount || 0);
      const cred = Number(o.ze_credit_used || 0);
      const deliv = Number(o.delivery_fee || 0);
      const ref = String(o.payment_reference || '').trim();
      const st = String(o.status || 'pending');

      sales.net_order_value += total;
      sales.discounts_given += disc;
      sales.ze_credit_redeemed += cred;
      sales.delivery_fees_collected += deliv;
      sales.gross_sales_total += total + disc + cred;

      if (ref === 'ZE-CREDIT-COVERED') {
        settlements.credit_covered_orders++;
      } else if (ref && st !== 'pending') {
        settlements.paystack_settled_orders++;
        settlements.paystack_settled_amount += total;
      } else if (st === 'pending') {
        settlements.pending_payment_amount += total;
      }
    }

    const complaints = await db.all(
      'SELECT id, refund_choice, refund_amount, status FROM order_complaints WHERE created_at >= ? AND COALESCE(refund_amount, 0) > 0',
      [sinceIso]
    );
    const refunds = {
      ze_credit_issued_total: 0,
      original_payment_pending_total: 0,
      original_payment_settled_total: 0
    };
    for (const c of complaints) {
      const amt = Number(c.refund_amount || 0);
      if (c.refund_choice === 'ze_credit') {
        refunds.ze_credit_issued_total += amt;
      } else if (c.refund_choice === 'original_payment') {
        if (c.status === 'closed') refunds.original_payment_settled_total += amt;
        else refunds.original_payment_pending_total += amt;
      }
    }

    const allExpenses = await db.all('SELECT * FROM expenditures');
    const filteredExpenses = allExpenses.filter((ex) => {
      const d = ex.incurred_date
        ? String(ex.incurred_date).slice(0, 10)
        : (ex.created_at ? new Date(ex.created_at).toISOString().slice(0, 10) : '');
      return !d || d >= sinceDate;
    });

    const catMap = new Map();
    let totalExpenses = 0;
    for (const ex of filteredExpenses) {
      const amt = Number(ex.amount || 0);
      totalExpenses += amt;
      const cat = ex.category || 'General';
      catMap.set(cat, (catMap.get(cat) || 0) + amt);
    }

    const expenses = {
      expense_count: filteredExpenses.length,
      total_expenses: totalExpenses,
      by_category: Array.from(catMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([category, amount]) => ({ category, amount }))
    };

    const net_position = settlements.paystack_settled_amount - refunds.original_payment_settled_total - expenses.total_expenses;

    res.json({ days, sales, settlements, refunds, expenses, net_position });
  } catch (e) {
    console.error('Finance summary error:', e);
    res.status(500).json({ error: 'Failed to load finance summary' });
  }
});

// Expenditures CRUD
router.get('/expenditures', requireRole('finance'), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all("SELECT * FROM expenditures ORDER BY COALESCE(incurred_date, '') DESC, id DESC");
    res.json({ items });
  } catch (e) {
    console.error('Fetch expenditures error:', e);
    res.status(500).json({ error: 'Failed to load expenditures' });
  }
});

router.post('/expenditures', requireRole('finance'), runUploadMiddleware(upload.single('receipt_file')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const title = String(req.body.title || '').trim();
    const amount = Number(req.body.amount || 0);
    if (!title || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid title and amount greater than 0 are required' });
    }

    let receiptUrl = req.body.receipt_url ? String(req.body.receipt_url).trim() : null;
    if (req.file) {
      const stored = await storeUploadedFile(db, req.file, req);
      if (stored?.url) receiptUrl = stored.url;
    }

    const inserted = await db.run(
      `INSERT INTO expenditures (title, category, payee, amount, incurred_date, receipt_url, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        title,
        req.body.category || 'Operations',
        req.body.payee || null,
        amount,
        req.body.incurred_date || new Date().toISOString().slice(0, 10),
        receiptUrl,
        req.body.notes || null,
        req.user.id || null
      ]
    );
    await logAudit(db, req.user, 'CREATE_EXPENDITURE', 'expenditure', inserted.lastID, { title, amount });
    const row = await db.get('SELECT * FROM expenditures WHERE id = ?', [inserted.lastID]);
    res.status(201).json({ success: true, item: row });
  } catch (e) {
    console.error('Create expenditure error:', e);
    res.status(500).json({ error: 'Failed to save expenditure' });
  }
});

router.put('/expenditures/:id', requireRole('finance'), runUploadMiddleware(upload.single('receipt_file')), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const existing = await db.get('SELECT * FROM expenditures WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Expenditure not found' });

    const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
    const amount = req.body.amount !== undefined ? Number(req.body.amount) : Number(existing.amount);
    if (!title || !Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid title and positive amount are required' });
    }

    let receiptUrl = req.body.receipt_url !== undefined ? (req.body.receipt_url || null) : existing.receipt_url;
    if (req.file) {
      const stored = await storeUploadedFile(db, req.file, req);
      if (stored?.url) receiptUrl = stored.url;
    }

    await db.run(
      `UPDATE expenditures
       SET title = ?, category = ?, payee = ?, amount = ?, incurred_date = ?, receipt_url = ?, notes = ?
       WHERE id = ?`,
      [
        title,
        req.body.category !== undefined ? req.body.category : existing.category,
        req.body.payee !== undefined ? req.body.payee : existing.payee,
        amount,
        req.body.incurred_date !== undefined ? req.body.incurred_date : existing.incurred_date,
        receiptUrl,
        req.body.notes !== undefined ? req.body.notes : existing.notes,
        existing.id
      ]
    );
    await logAudit(db, req.user, 'UPDATE_EXPENDITURE', 'expenditure', existing.id, { title, amount });
    const row = await db.get('SELECT * FROM expenditures WHERE id = ?', [existing.id]);
    res.json({ success: true, item: row });
  } catch (e) {
    console.error('Update expenditure error:', e);
    res.status(500).json({ error: 'Failed to update expenditure' });
  }
});

router.delete('/expenditures/:id', requireRole('finance'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM expenditures WHERE id = ?', [req.params.id]);
    await logAudit(db, req.user, 'DELETE_EXPENDITURE', 'expenditure', req.params.id, {});
    res.json({ success: true });
  } catch (e) {
    console.error('Delete expenditure error:', e);
    res.status(500).json({ error: 'Failed to delete expenditure' });
  }
});

module.exports = router;
