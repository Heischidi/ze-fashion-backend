const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ensureZePlatformSchema } = require('../utils/zePlatformSchema');

const ALLOWED_EVENT_TYPES = new Set([
  'page_view',
  'product_view',
  'add_to_cart',
  'checkout_start',
  'purchase'
]);

// First-party privacy-respecting analytics beacon
router.post('/event', async (req, res) => {
  try {
    const eventType = String(req.body?.event_type || '').trim();
    if (!ALLOWED_EVENT_TYPES.has(eventType)) {
      return res.status(400).json({ error: 'Unsupported analytics event_type' });
    }

    const db = await getDb();
    await ensureZePlatformSchema(db);

    const sessionId = req.body?.session_id ? String(req.body.session_id).trim().slice(0, 120) : null;
    const pagePath = req.body?.page_path ? String(req.body.page_path).trim().slice(0, 255) : null;
    const rawPid = req.body?.product_id;
    const productId = rawPid !== undefined && rawPid !== null && /^\d+$/.test(String(rawPid))
      ? Number(rawPid)
      : null;
    const referrer = req.body?.referrer ? String(req.body.referrer).trim().slice(0, 255) : null;
    const utmSource = req.body?.utm_source ? String(req.body.utm_source).trim().slice(0, 120) : null;
    const rawVal = req.body?.value;
    const value = rawVal !== undefined && rawVal !== null && Number.isFinite(Number(rawVal))
      ? Number(rawVal)
      : null;

    await db.run(
      `INSERT INTO analytics_events (session_id, event_type, page_path, product_id, referrer, utm_source, value)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [sessionId, eventType, pagePath, productId, referrer, utmSource, value]
    );

    res.status(201).json({ ok: true });
  } catch (e) {
    console.error('Analytics event error:', e);
    res.status(500).json({ error: 'Failed to record event' });
  }
});

module.exports = router;
