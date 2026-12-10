const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { safeJsonParse } = require('../utils/zePlatformSchema');
const { optionalAuthMiddleware } = require('../utils/rbac');

const DEFAULT_SIZE_CHART_CM = [
  { size: 'XS', bust: 82, waist: 64, hips: 89 },
  { size: 'S', bust: 87, waist: 69, hips: 94 },
  { size: 'M', bust: 93, waist: 75, hips: 100 },
  { size: 'L', bust: 100, waist: 82, hips: 107 },
  { size: 'XL', bust: 108, waist: 90, hips: 115 },
  { size: 'XXL', bust: 116, waist: 98, hips: 123 }
];

function enrichProduct(p) {
  const images = safeJsonParse(p.images, []);
  const variants = safeJsonParse(p.variants, []);
  const piece_notes = safeJsonParse(p.piece_notes, {});
  const stock = Number(p.stock || 0);
  const reserved = Number(p.reserved_stock || 0);
  const available = Math.max(0, stock - reserved);
  const mode = String(p.selling_mode || 'pre_order').toLowerCase();
  const isPreorder = ['pre_order', 'preorder', 'in_stock_and_preorder'].includes(mode);
  const regularPrice = Number(p.price || 0);
  const preorderPrice = (p.preorder_price !== null && p.preorder_price !== undefined && Number(p.preorder_price) > 0)
    ? Number(p.preorder_price)
    : null;
  const effectivePrice = (isPreorder && preorderPrice !== null) ? preorderPrice : regularPrice;
  const compareAt = (isPreorder && preorderPrice !== null && preorderPrice < regularPrice)
    ? regularPrice
    : (p.compare_at_price ? Number(p.compare_at_price) : null);

  return {
    ...p,
    images,
    variants,
    piece_notes,
    selling_mode: p.selling_mode || 'pre_order',
    is_preorder: isPreorder,
    regular_price: regularPrice,
    preorder_price: preorderPrice,
    price: effectivePrice,
    compare_at_price: compareAt,
    stock_level: available,
    available_stock: available
  };
}

// Get Art Pieces (PLP)
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    const { category, palette, selling_mode, exclude_preorder, min, max, sort, page = 1, limit = 24, q, new_arrival } = req.query;
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 24));
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const offset = (pageNum - 1) * limitNum;

    let query = `
      SELECT p.*, pal.name AS palette_name, pal.slug AS palette_slug, c.name AS category_name, c.slug AS category_slug
      FROM products p
      LEFT JOIN palettes pal ON pal.id = p.palette_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE (p.selling_mode IS NULL OR p.selling_mode != 'not_for_sale')
    `;
    const params = [];

    if (category && category !== 'all') {
      if (category === 'new-arrivals') {
        query += ' AND p.new_arrival = 1';
      } else {
        const cat = await db.get('SELECT id FROM categories WHERE slug = ?', [String(category).toLowerCase()]);
        if (cat) {
          query += ' AND p.category_id = ?';
          params.push(cat.id);
        }
      }
    }

    if (palette) {
      const pal = /^\d+$/.test(String(palette))
        ? await db.get('SELECT id FROM palettes WHERE id = ?', [Number(palette)])
        : await db.get('SELECT id FROM palettes WHERE slug = ?', [String(palette).toLowerCase()]);
      if (pal) {
        query += ' AND p.palette_id = ?';
        params.push(pal.id);
      } else {
        return res.json({ items: [], page: pageNum, limit: limitNum });
      }
    }

    if (selling_mode) {
      if (String(selling_mode).toLowerCase() === 'pre_order') {
        query += " AND COALESCE(p.selling_mode, 'pre_order') IN ('pre_order', 'preorder', 'in_stock_and_preorder')";
      } else {
        query += ' AND p.selling_mode = ?';
        params.push(String(selling_mode));
      }
    }

    if (exclude_preorder === '1' || exclude_preorder === 'true') {
      query += " AND COALESCE(p.selling_mode, 'pre_order') NOT IN ('pre_order', 'preorder')";
    }

    if (new_arrival) {
      query += ' AND p.new_arrival = 1';
    }

    if (min) {
      query += ' AND p.price >= ?';
      params.push(Number(min));
    }
    if (max) {
      query += ' AND p.price <= ?';
      params.push(Number(max));
    }
    if (q) {
      query += ' AND (p.title ILIKE ? OR p.description ILIKE ? OR COALESCE(p.sku, \'\') ILIKE ?)';
      const pat = `%${q}%`;
      params.push(pat, pat, pat);
    }

    if (sort === 'price_asc') query += ' ORDER BY p.price ASC';
    else if (sort === 'price_desc') query += ' ORDER BY p.price DESC';
    else if (sort === 'bestseller') query += ' ORDER BY p.bestseller DESC, p.created_at DESC';
    else query += ' ORDER BY p.created_at DESC, p.id DESC';

    query += ' LIMIT ? OFFSET ?';
    params.push(limitNum, offset);

    const products = await db.all(query, params);
    const items = products.map(enrichProduct);

    res.json({ items, page: pageNum, limit: limitNum });
  } catch (e) {
    console.error('Products list error:', e);
    res.status(500).json({ error: 'Failed to fetch Art Pieces' });
  }
});

// Get Categories
router.get('/categories/all', async (req, res) => {
  try {
    const db = await getDb();
    const categories = await db.all('SELECT * FROM categories ORDER BY id ASC');
    res.json(categories);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// Get Art Piece Details (PDP)
router.get('/:id', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const db = await getDb();
    const rawId = String(req.params.id || '').trim();
    const product = /^\d+$/.test(rawId)
      ? await db.get(
          `SELECT p.*, pal.name AS palette_name, pal.slug AS palette_slug, c.name AS category_name, c.slug AS category_slug
           FROM products p
           LEFT JOIN palettes pal ON pal.id = p.palette_id
           LEFT JOIN categories c ON c.id = p.category_id
           WHERE p.id = ? OR p.slug = ?`,
          [Number(rawId), rawId]
        )
      : await db.get(
          `SELECT p.*, pal.name AS palette_name, pal.slug AS palette_slug, c.name AS category_name, c.slug AS category_slug
           FROM products p
           LEFT JOIN palettes pal ON pal.id = p.palette_id
           LEFT JOIN categories c ON c.id = p.category_id
           WHERE p.slug = ?`,
          [rawId]
        );

    if (!product || product.selling_mode === 'not_for_sale') {
      return res.status(404).json({ error: 'Art Piece not found' });
    }

    const reviews = await db.all(
      'SELECT * FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC LIMIT 5',
      [product.id]
    );

    const recommended = await db.all(
      `SELECT p.*, pal.name AS palette_name, pal.slug AS palette_slug
       FROM products p
       LEFT JOIN palettes pal ON pal.id = p.palette_id
       WHERE p.id != ?
         AND (p.palette_id = ? OR p.category_id = ?)
         AND (p.selling_mode IS NULL OR p.selling_mode != 'not_for_sale')
       ORDER BY (CASE WHEN p.palette_id = ? THEN 0 ELSE 1 END), p.created_at DESC
       LIMIT 4`,
      [product.id, product.palette_id || -1, product.category_id || -1, product.palette_id || -1]
    );

    res.json({
      ...enrichProduct(product),
      reviews,
      recommended: recommended.map(enrichProduct)
    });
  } catch (e) {
    console.error('Product detail error:', e);
    res.status(500).json({ error: 'Failed to fetch Art Piece details' });
  }
});

// Recommend closest Art Piece size from saved or supplied measurements
router.post('/:id/recommend-size', optionalAuthMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    const rawId = String(req.params.id || '').trim();
    const product = /^\d+$/.test(rawId)
      ? await db.get('SELECT * FROM products WHERE id = ? OR slug = ?', [Number(rawId), rawId])
      : await db.get('SELECT * FROM products WHERE slug = ?', [rawId]);
    if (!product) return res.status(404).json({ error: 'Art Piece not found' });

    let measurements = req.body?.measurements;
    if (!measurements && req.user?.id) {
      const user = await db.get('SELECT measurements FROM users WHERE id = ?', [req.user.id]);
      measurements = safeJsonParse(user?.measurements, null);
    }
    if (!measurements || typeof measurements !== 'object') {
      return res.status(400).json({ error: 'No saved measurements found. Please enter measurements first.' });
    }

    const mult = measurements.unit === 'in' ? 2.54 : 1;
    const upper = Number(measurements.bust || measurements.chest || 0) * mult;
    const waist = Number(measurements.waist || 0) * mult;
    const hips = Number(measurements.hips || 0) * mult;

    if (!upper && !waist && !hips) {
      return res.status(400).json({ error: 'Please provide at least bust/chest, waist, or hips measurements.' });
    }

    const pieceNotes = safeJsonParse(product.piece_notes, {});
    const variants = safeJsonParse(product.variants, []);
    const availableSizes = variants
      .map(v => (typeof v === 'string' ? v : v?.size))
      .filter(Boolean);

    const baseChart = Array.isArray(pieceNotes.size_chart) && pieceNotes.size_chart.length
      ? pieceNotes.size_chart
      : DEFAULT_SIZE_CHART_CM;

    const candidateChart = availableSizes.length
      ? baseChart.filter(row => availableSizes.includes(row.size))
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

    // Adjust up one size for relaxed preference when borderline
    let chosenIdx = chart.findIndex(r => r.size === best.size);
    if (measurements.fit_preference === 'relaxed' && bestScore > 2.5 && chosenIdx < chart.length - 1) {
      chosenIdx += 1;
      best = chart[chosenIdx];
    }

    const confidence = bestScore <= 3 ? 'high' : (bestScore <= 6 ? 'moderate' : 'approximate');
    const fitNote = measurements.fit_preference === 'relaxed'
      ? ' Adjusted with relaxed ease in mind.'
      : '';

    res.json({
      recommended_size: best.size,
      confidence,
      rationale: `Suggested ${best.size} based on your ${measurements.unit === 'in' ? 'inches' : 'cm'} measurements (${confidence} match).${fitNote} You can still select any size manually.`,
      size_chart: chart
    });
  } catch (e) {
    console.error('Size recommend error:', e);
    res.status(500).json({ error: 'Failed to calculate size recommendation' });
  }
});

module.exports = router;
