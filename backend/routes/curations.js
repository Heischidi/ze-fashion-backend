const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { safeJsonParse } = require('../utils/zePlatformSchema');

async function hydrateCurations(db, rows) {
  const allProducts = await db.all(
    `SELECT p.*, pal.name AS palette_name, pal.slug AS palette_slug
     FROM products p
     LEFT JOIN palettes pal ON pal.id = p.palette_id
     WHERE (p.selling_mode IS NULL OR p.selling_mode != 'not_for_sale')`
  );
  const byId = new Map();
  for (const prod of allProducts) {
    byId.set(String(prod.id), {
      ...prod,
      images: safeJsonParse(prod.images, []),
      variants: safeJsonParse(prod.variants, []),
      piece_notes: safeJsonParse(prod.piece_notes, {}),
      available_stock: Math.max(0, Number(prod.stock || 0) - Number(prod.reserved_stock || 0))
    });
  }

  return rows.map(row => {
    const rawHotspots = safeJsonParse(row.hotspots, []);
    const hotspots = (Array.isArray(rawHotspots) ? rawHotspots : []).map((spot, idx) => {
      const prod = spot.product_id ? byId.get(String(spot.product_id)) : null;
      return {
        index: idx + 1,
        x: Number(spot.x || 50),
        y: Number(spot.y || 50),
        product_id: spot.product_id || null,
        label: spot.label || (prod ? prod.title : `Art Piece ${idx + 1}`),
        product: prod || null
      };
    });
    return {
      ...row,
      hotspots
    };
  });
}

// List active shoppable Curations
router.get('/', async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(
      'SELECT * FROM curations WHERE COALESCE(is_active, 1) = 1 ORDER BY display_order ASC, id ASC'
    );
    const items = await hydrateCurations(db, rows);
    res.json({ items });
  } catch (e) {
    console.error('Fetch curations error:', e);
    res.status(500).json({ error: 'Failed to load Curations' });
  }
});

// Get single Curation by slug or id
router.get('/:slug', async (req, res) => {
  try {
    const db = await getDb();
    const param = String(req.params.slug || '').trim();
    const row = /^\d+$/.test(param)
      ? await db.get('SELECT * FROM curations WHERE id = ? OR slug = ?', [Number(param), param])
      : await db.get('SELECT * FROM curations WHERE slug = ?', [param]);

    if (!row) return res.status(404).json({ error: 'Curation not found' });
    const [hydrated] = await hydrateCurations(db, [row]);
    res.json(hydrated);
  } catch (e) {
    console.error('Fetch single curation error:', e);
    res.status(500).json({ error: 'Failed to load Curation' });
  }
});

module.exports = router;
