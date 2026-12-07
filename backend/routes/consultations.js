const express = require('express');
const router = express.Router();
const axios = require('axios');
const { getDb } = require('../db');
const { authMiddleware, optionalAuthMiddleware } = require('../utils/rbac');
const { ensureZePlatformSchema, safeJsonParse } = require('../utils/zePlatformSchema');
const { sendConsultationConfirmationEmail } = require('../utils/email');

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'sk_test_PLACEHOLDER';

function isDateActive(startDate, endDate) {
  const today = new Date().toISOString().slice(0, 10);
  if (startDate && today < String(startDate)) return false;
  if (endDate && today > String(endDate)) return false;
  return true;
}

async function getConsultationPricingState(db) {
  await ensureZePlatformSchema(db);
  const row = await db.get('SELECT value FROM store_settings WHERE key = ?', ['consultation_config']);
  const cfg = safeJsonParse(row?.value, {});
  const fee = Number(cfg.fee ?? 25000);
  const feeEnabled = cfg.fee_enabled !== false;
  const inPromo = Boolean(
    cfg.promo_free_start &&
    cfg.promo_free_end &&
    isDateActive(cfg.promo_free_start, cfg.promo_free_end)
  );
  const isCurrentlyFree = !feeEnabled || inPromo;
  return {
    fee,
    fee_enabled: feeEnabled,
    promo_free_start: cfg.promo_free_start || null,
    promo_free_end: cfg.promo_free_end || null,
    booking_note: cfg.booking_note || 'One-on-one personal styling session with a Zë representative.',
    is_currently_free: isCurrentlyFree,
    effective_fee: isCurrentlyFree ? 0 : fee
  };
}

// Public consultation pricing status
router.get('/pricing', async (req, res) => {
  try {
    const db = await getDb();
    const pricing = await getConsultationPricingState(db);
    res.json(pricing);
  } catch (e) {
    console.error('Consultation pricing error:', e);
    res.status(500).json({ error: 'Failed to load consultation pricing' });
  }
});

// Book a styling consultation (authenticated or guest)
router.post('/book', optionalAuthMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    const pricing = await getConsultationPricingState(db);
    const { customer_name, customer_email, customer_phone, preferred_date, fit_preferences, payment_reference } = req.body;

    if (!customer_name || !customer_email || !preferred_date) {
      return res.status(400).json({ error: 'Name, email, and preferred date are required' });
    }

    const effectiveFee = pricing.effective_fee;
    let paymentStatus = effectiveFee === 0 ? 'free_promo' : 'pending';

    if (effectiveFee > 0 && payment_reference) {
      if (PAYSTACK_SECRET_KEY && !PAYSTACK_SECRET_KEY.includes('PLACEHOLDER')) {
        const ver = await axios.get(`https://api.paystack.co/transaction/verify/${encodeURIComponent(payment_reference)}`, {
          headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }
        });
        if (ver.data?.data?.status !== 'success') {
          return res.status(400).json({ error: 'Consultation payment verification failed' });
        }
      }
      paymentStatus = 'paid';
    }

    let measurementsSnapshot = null;
    if (req.user?.id) {
      const u = await db.get('SELECT measurements FROM users WHERE id = ?', [req.user.id]);
      measurementsSnapshot = u?.measurements || null;
    }

    const insertRes = await db.run(
      `INSERT INTO consultations (
        user_id, customer_name, customer_email, customer_phone, preferred_date,
        fee_amount, is_free_promo, payment_reference, payment_status, status,
        measurements_snapshot, fit_preferences
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        req.user?.id || null,
        String(customer_name).trim(),
        String(customer_email).trim().toLowerCase(),
        String(customer_phone || '').trim(),
        String(preferred_date).trim(),
        effectiveFee,
        pricing.is_currently_free ? 1 : 0,
        payment_reference || null,
        paymentStatus,
        'requested',
        measurementsSnapshot,
        fit_preferences || ''
      ]
    );

    const created = await db.get('SELECT * FROM consultations WHERE id = ?', [insertRes.lastID]);
    sendConsultationConfirmationEmail(created.customer_email, created).catch(() => {});

    res.json({ success: true, booking: created });
  } catch (e) {
    console.error('Consultation booking error:', e);
    res.status(500).json({ error: 'Failed to book styling consultation' });
  }
});

// Logged-in customer's bookings and Curated Selections
router.get('/my', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const email = String(req.user.email || '').trim().toLowerCase();

    const bookings = await db.all(
      `SELECT * FROM consultations
       WHERE user_id = ? OR LOWER(customer_email) = ?
       ORDER BY created_at DESC`,
      [req.user.id, email]
    );

    const rawSelections = await db.all(
      `SELECT * FROM curated_selections
       WHERE (user_id = ? OR LOWER(customer_email) = ?) AND COALESCE(is_active, 1) = 1
       ORDER BY created_at DESC`,
      [req.user.id, email]
    );

    const products = await db.all('SELECT * FROM products');
    const productMap = new Map(products.map(p => [Number(p.id), p]));

    const curated_selections = rawSelections.map(sel => {
      const rawItems = safeJsonParse(sel.items, []);
      const hydratedItems = (Array.isArray(rawItems) ? rawItems : []).map(it => {
        const prod = productMap.get(Number(it.product_id));
        if (!prod) return it;
        return {
          ...it,
          product: {
            ...prod,
            images: safeJsonParse(prod.images, []),
            variants: safeJsonParse(prod.variants, []),
            piece_notes: safeJsonParse(prod.piece_notes, {})
          }
        };
      });
      return { ...sel, items: hydratedItems };
    });

    res.json({ bookings, curated_selections });
  } catch (e) {
    console.error('My consultations error:', e);
    res.status(500).json({ error: 'Failed to load consultations and curated selections' });
  }
});

module.exports = router;
