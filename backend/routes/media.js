const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ensureSiteMediaReady } = require('../utils/siteMedia');

// Public endpoint consumed by storefront pages to hydrate banners, backgrounds, and lookbook
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const db = await getDb();
    await ensureSiteMediaReady(db);

    const rows = await db.all(
      'SELECT id, section, slot_key, title, eyebrow, subtitle, cta_text, cta_href, secondary_cta_text, secondary_cta_href, image_url, alt_text, sort_order, is_active FROM site_media ORDER BY sort_order ASC, id ASC'
    );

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
          payload[row.section].push(row);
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
