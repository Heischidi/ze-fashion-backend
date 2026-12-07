const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ensureZePlatformSchema, safeJsonParse } = require('../utils/zePlatformSchema');

function isCampaignLive(row) {
  if (!row || Number(row.is_active ?? 1) !== 1) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (row.start_date && today < String(row.start_date).slice(0, 10)) return false;
  if (row.end_date && today > String(row.end_date).slice(0, 10)) return false;
  return true;
}

function formatCampaign(row) {
  if (!row) return null;
  return {
    ...row,
    featured_palettes: safeJsonParse(row.featured_palettes, []),
    featured_products: safeJsonParse(row.featured_products, [])
  };
}

// Active scheduled campaigns (for homepage banner & landing discovery)
router.get('/active', async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const rows = await db.all('SELECT * FROM campaigns WHERE COALESCE(is_active, 1) = 1 ORDER BY id DESC');
    const items = rows.filter(isCampaignLive).map(formatCampaign);
    res.json({ items });
  } catch (e) {
    console.error('Active campaigns error:', e);
    res.status(500).json({ error: 'Failed to load active campaigns' });
  }
});

// Single campaign detail with featured Palettes, Art Pieces & linked Discount Code
router.get('/:slug', async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const slugParam = String(req.params.slug || '').trim();
    const row = await db.get('SELECT * FROM campaigns WHERE LOWER(slug) = LOWER(?)', [slugParam]);
    if (!row) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const campaign = formatCampaign(row);
    const paletteIdSet = new Set(
      (campaign.featured_palettes || []).map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0)
    );
    const productIdSet = new Set(
      (campaign.featured_products || []).map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0)
    );

    const allPalettes = paletteIdSet.size
      ? await db.all('SELECT * FROM palettes WHERE COALESCE(is_active, 1) = 1 ORDER BY display_order ASC, id ASC')
      : [];
    const palettes = allPalettes
      .filter((p) => paletteIdSet.has(Number(p.id)))
      .map((p) => ({
        ...p,
        campaign_images: safeJsonParse(p.campaign_images, [])
      }));

    const allProducts = (productIdSet.size || paletteIdSet.size)
      ? await db.all("SELECT * FROM products WHERE COALESCE(selling_mode, 'pre_order') != 'not_for_sale' ORDER BY id DESC")
      : [];
    const products = allProducts
      .filter((pr) => productIdSet.has(Number(pr.id)) || paletteIdSet.has(Number(pr.palette_id)))
      .map((pr) => {
        const images = safeJsonParse(pr.images, pr.image_url ? [pr.image_url] : []);
        return {
          ...pr,
          images: Array.isArray(images) ? images : [],
          sizes: safeJsonParse(pr.sizes, ['XS', 'S', 'M', 'L', 'XL']),
          variants: safeJsonParse(pr.variants, [])
        };
      });

    let discount = null;
    if (campaign.discount_code) {
      discount = await db.get(
        'SELECT code, type, value, min_order, starts_at, ends_at, is_active FROM discount_codes WHERE UPPER(code) = UPPER(?)',
        [campaign.discount_code]
      );
    }

    res.json({ campaign, palettes, products, discount });
  } catch (e) {
    console.error('Campaign detail error:', e);
    res.status(500).json({ error: 'Failed to load campaign' });
  }
});

module.exports = router;
