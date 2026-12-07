const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { safeJsonParse } = require('../utils/zePlatformSchema');

function formatPalette(row) {
  if (!row) return null;
  return {
    ...row,
    campaign_images: safeJsonParse(row.campaign_images, [])
  };
}

// List active Palettes with Art Piece counts
router.get('/', async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.all(`
      SELECT p.*, COUNT(pr.id) AS piece_count
      FROM palettes p
      LEFT JOIN products pr
        ON pr.palette_id = p.id
       AND (pr.selling_mode IS NULL OR pr.selling_mode != 'not_for_sale')
      WHERE COALESCE(p.is_active, 1) = 1
      GROUP BY p.id
      ORDER BY p.display_order ASC, p.id ASC
    `);
    res.json({
      items: rows.map(r => ({
        ...formatPalette(r),
        piece_count: parseInt(r.piece_count || 0, 10)
      }))
    });
  } catch (e) {
    console.error('Fetch palettes error:', e);
    res.status(500).json({ error: 'Failed to load Palettes' });
  }
});

// Get single Palette + its Art Pieces
router.get('/:slug', async (req, res) => {
  try {
    const db = await getDb();
    const param = String(req.params.slug || '').trim();
    const palette = /^\d+$/.test(param)
      ? await db.get('SELECT * FROM palettes WHERE id = ? OR slug = ?', [Number(param), param])
      : await db.get('SELECT * FROM palettes WHERE slug = ?', [param]);

    if (!palette) {
      return res.status(404).json({ error: 'Palette not found' });
    }

    const pieces = await db.all(`
      SELECT pr.*, c.name AS category_name, c.slug AS category_slug
      FROM products pr
      LEFT JOIN categories c ON c.id = pr.category_id
      WHERE pr.palette_id = ?
        AND (pr.selling_mode IS NULL OR pr.selling_mode != 'not_for_sale')
      ORDER BY pr.created_at DESC, pr.id DESC
    `, [palette.id]);

    const parsedPieces = pieces.map(p => ({
      ...p,
      images: safeJsonParse(p.images, []),
      variants: safeJsonParse(p.variants, []),
      piece_notes: safeJsonParse(p.piece_notes, {}),
      available_stock: Math.max(0, Number(p.stock || 0) - Number(p.reserved_stock || 0))
    }));

    res.json({
      palette: formatPalette(palette),
      items: parsedPieces
    });
  } catch (e) {
    console.error('Fetch palette detail error:', e);
    res.status(500).json({ error: 'Failed to load Palette details' });
  }
});

module.exports = router;
