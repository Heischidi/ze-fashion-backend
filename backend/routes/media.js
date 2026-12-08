const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ensureSiteMediaReady } = require('../utils/siteMedia');
const { ensureAssetsTable } = require('../utils/mediaStorage');

// Serve persisted uploaded images stored in PostgreSQL fallback storage
router.get('/asset/:id', async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return res.status(404).send('Asset not found');
  }

  try {
    const db = await getDb();
    await ensureAssetsTable(db);
    const asset = await db.get('SELECT mime_type, data FROM uploaded_assets WHERE id = ?', [id]);
    if (!asset || !asset.data) {
      return res.status(404).send('Asset not found');
    }

    res.set('Content-Type', asset.mime_type || 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(asset.data);
  } catch (e) {
    console.error('Failed to serve uploaded asset:', e);
    res.status(500).send('Failed to load image');
  }
});

// Public endpoint consumed by storefront pages to hydrate banners, backgrounds, and lookbook
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const db = await getDb();
    await ensureSiteMediaReady(db);

    const rows = await db.all(
      'SELECT id, section, slot_key, title, eyebrow, subtitle, cta_text, cta_href, secondary_cta_text, secondary_cta_href, image_url, alt_text, sort_order, is_active FROM site_media ORDER BY sort_order ASC, id ASC'
    );

    let firstPalette = { name: 'Genesis', slug: 'genesis' };
    try {
      const palRow = await db.get(
        'SELECT name, slug FROM palettes WHERE COALESCE(is_active, 1) = 1 ORDER BY display_order ASC, id ASC LIMIT 1'
      );
      if (palRow && palRow.name) {
        firstPalette = { name: palRow.name, slug: palRow.slug || 'genesis' };
      }
    } catch (_) {}

    const paletteNameUpper = String(firstPalette.name).toUpperCase();
    const paletteSlugEnc = encodeURIComponent(firstPalette.slug || 'genesis');
    const resolveHeroPlaceholders = (row) => ({
      ...row,
      eyebrow: String(row.eyebrow || '').replace(/\[PALETTE NAME\]/g, paletteNameUpper),
      title: String(row.title || '').replace(/\[PALETTE NAME\]/g, paletteNameUpper),
      subtitle: String(row.subtitle || '').replace(/\[PALETTE NAME\]/g, paletteNameUpper),
      cta_href: String(row.cta_href || '').replace(/\[PALETTE_SLUG\]/g, paletteSlugEnc),
      secondary_cta_href: String(row.secondary_cta_href || '').replace(/\[PALETTE_SLUG\]/g, paletteSlugEnc)
    });

    const payload = {
      hero_banner: [],
      lookbook: [],
      lookbook_still: [],
      background: [],
      editorial: [],
      slots: {}
    };

    for (const row of rows) {
      if (row.slot_key) {
        payload.slots[row.slot_key] = row;
      }
      if (row.section === 'hero_banner' || row.section === 'lookbook' || row.section === 'lookbook_still') {
        if (Number(row.is_active) === 1 && row.image_url) {
          payload[row.section].push(row.section === 'hero_banner' ? resolveHeroPlaceholders(row) : row);
        }
      } else if (payload[row.section]) {
        payload[row.section].push(row);
      }
    }

    res.json(payload);
  } catch (e) {
    console.error('Failed to fetch site media:', e);
    res.status(500).json({ error: 'Failed to load site media' });
  }
});

module.exports = router;
