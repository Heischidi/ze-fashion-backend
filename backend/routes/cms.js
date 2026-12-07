const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { safeJsonParse } = require('../utils/zePlatformSchema');

function isDateActive(startDate, endDate) {
  const today = new Date().toISOString().slice(0, 10);
  if (startDate && today < String(startDate)) return false;
  if (endDate && today > String(endDate)) return false;
  return true;
}

// Public CMS bundle (blocks + scheduled active quotations + public config)
router.get('/', async (req, res) => {
  try {
    const db = await getDb();
    const blockRows = await db.all('SELECT key, title, content, meta, updated_at FROM cms_blocks');
    const blocks = {};
    for (const row of blockRows) {
      blocks[row.key] = {
        key: row.key,
        title: row.title,
        content: row.content,
        meta: safeJsonParse(row.meta, {}),
        updated_at: row.updated_at
      };
    }

    const quoteRows = await db.all(
      'SELECT * FROM quotations WHERE COALESCE(is_active, 1) = 1 ORDER BY display_order ASC, id ASC'
    );
    const quotations = quoteRows.filter(q => isDateActive(q.start_date, q.end_date));

    const settingRows = await db.all('SELECT key, value FROM store_settings');
    const settings = {};
    for (const row of settingRows) {
      settings[row.key] = safeJsonParse(row.value, {});
    }

    // Compute live launch-week consultation promo status
    const consultCfg = settings.consultation_config || {};
    const inFreePromo = Boolean(
      consultCfg.promo_free_start &&
      consultCfg.promo_free_end &&
      isDateActive(consultCfg.promo_free_start, consultCfg.promo_free_end)
    );
    const feeEnabled = consultCfg.fee_enabled !== false;
    settings.consultation_config = {
      ...consultCfg,
      is_currently_free: !feeEnabled || inFreePromo,
      effective_fee: (!feeEnabled || inFreePromo) ? 0 : Number(consultCfg.fee || 25000)
    };

    res.json({ blocks, quotations, settings });
  } catch (e) {
    console.error('CMS fetch error:', e);
    res.status(500).json({ error: 'Failed to load CMS content' });
  }
});

router.get('/:key', async (req, res) => {
  try {
    const db = await getDb();
    const row = await db.get('SELECT key, title, content, meta, updated_at FROM cms_blocks WHERE key = ?', [req.params.key]);
    if (!row) return res.status(404).json({ error: 'Content block not found' });
    res.json({
      ...row,
      meta: safeJsonParse(row.meta, {})
    });
  } catch (e) {
    console.error('CMS block fetch error:', e);
    res.status(500).json({ error: 'Failed to load content block' });
  }
});

module.exports = router;
