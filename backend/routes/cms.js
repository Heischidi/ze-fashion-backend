const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { getDb } = require('../db');
const {
  safeJsonParse,
  ensureZePlatformSchema,
  DEFAULT_COMING_SOON_CONFIG
} = require('../utils/zePlatformSchema');

function isDateActive(startDate, endDate) {
  const today = new Date().toISOString().slice(0, 10);
  if (startDate && today < String(startDate)) return false;
  if (endDate && today > String(endDate)) return false;
  return true;
}

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value || '').trim()).digest();
}

function buildPublicComingSoon(rawCfg) {
  const cfg = { ...DEFAULT_COMING_SOON_CONFIG, ...(rawCfg && typeof rawCfg === 'object' ? rawCfg : {}) };
  const passcode = String(cfg.preview_passcode || DEFAULT_COMING_SOON_CONFIG.preview_passcode).trim();
  const passcode_version = sha256Buffer(passcode).toString('hex').slice(0, 12);

  return {
    enabled: cfg.enabled !== false,
    launch_at: cfg.launch_at || DEFAULT_COMING_SOON_CONFIG.launch_at,
    headline: cfg.headline || DEFAULT_COMING_SOON_CONFIG.headline,
    subtitle: cfg.subtitle || DEFAULT_COMING_SOON_CONFIG.subtitle,
    auto_open_on_zero: Boolean(cfg.auto_open_on_zero),
    passcode_version
  };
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

    // Never leak preview_passcode in public CMS payload
    settings.coming_soon_config = buildPublicComingSoon(settings.coming_soon_config);

    res.json({ blocks, quotations, settings });
  } catch (e) {
    console.error('CMS fetch error:', e);
    res.status(500).json({ error: 'Failed to load CMS content' });
  }
});

// Public live launch-gate status (never exposes preview_passcode)
router.get('/launch-status', async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const row = await db.get("SELECT value FROM store_settings WHERE key = 'coming_soon_config'");
    const raw = safeJsonParse(row?.value, {});
    res.json(buildPublicComingSoon(raw));
  } catch (e) {
    console.error('Launch status fetch error:', e);
    res.status(500).json({ error: 'Failed to load launch status' });
  }
});

// Timing-safe preview passcode verification
router.post('/verify-preview', async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const input = String(req.body?.passcode || '').trim();
    if (!input) {
      return res.status(401).json({ ok: false, error: 'Invalid access code' });
    }

    const db = await getDb();
    await ensureZePlatformSchema(db);
    const row = await db.get("SELECT value FROM store_settings WHERE key = 'coming_soon_config'");
    const cfg = { ...DEFAULT_COMING_SOON_CONFIG, ...safeJsonParse(row?.value, {}) };
    const expected = String(cfg.preview_passcode || DEFAULT_COMING_SOON_CONFIG.preview_passcode).trim();

    const inputHash = sha256Buffer(input);
    const expectedHash = sha256Buffer(expected);
    const match = inputHash.length === expectedHash.length && crypto.timingSafeEqual(inputHash, expectedHash);

    if (!match) {
      return res.status(401).json({ ok: false, error: 'Invalid access code' });
    }

    res.json({ ok: true, passcode_version: expectedHash.toString('hex').slice(0, 12) });
  } catch (e) {
    console.error('Verify preview passcode error:', e);
    res.status(500).json({ ok: false, error: 'Failed to verify access code' });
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
module.exports.buildPublicComingSoon = buildPublicComingSoon;
