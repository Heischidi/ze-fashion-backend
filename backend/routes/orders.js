const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const axios = require('axios');
const { getDb } = require('../db');
const { authMiddleware, optionalAuthMiddleware } = require('../utils/rbac');
const { ensureZePlatformSchema, safeJsonParse, enrichProduct } = require('../utils/zePlatformSchema');
const { sendGiftNotification, sendSpaEntitlementEmail, sendOrderConfirmationEmail } = require('../utils/email');
const { upload, storeUploadedFile } = require('../utils/mediaStorage');

function runEvidenceUpload(mw) {
  return (req, res, next) => {
    mw(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message || 'Evidence upload failed' });
      next();
    });
  };
}

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'sk_test_PLACEHOLDER';

function isDateActive(startDate, endDate) {
  const today = new Date().toISOString().slice(0, 10);
  if (startDate && today < String(startDate)) return false;
  if (endDate && today > String(endDate)) return false;
  return true;
}

async function computeOrderQuote(db, { items = [], state_or_zone = 'Abuja (FCT)', discount_code = '', use_ze_credit = false, user_id = null }) {
  await ensureZePlatformSchema(db);

  const safeItems = Array.isArray(items) ? items : [];
  const allProducts = await db.all('SELECT * FROM products');
  const productMap = new Map(allProducts.map(p => [Number(p.id), p]));

  let subtotal = 0;
  let totalWeightKg = 0;
  const preorderTerms = [];
  const hydratedItems = [];

  for (const it of safeItems) {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const dbProd = /^\d+$/.test(String(it.id || '')) ? productMap.get(Number(it.id)) : null;
    const enriched = dbProd ? enrichProduct(dbProd) : null;
    const mode = String(enriched?.selling_mode || it.selling_mode || 'pre_order').toLowerCase();
    const unitPrice = enriched ? Number(enriched.price || 0) : (Number(it.price) || 0);
    const compareAtPrice = (enriched && enriched.compare_at_price)
      ? Number(enriched.compare_at_price)
      : (Number(it.compare_at_price) > unitPrice ? Number(it.compare_at_price) : null);
    const weightKg = dbProd ? Number(dbProd.weight_kg || 0.5) : (Number(it.weight_kg) || 0.5);

    subtotal += unitPrice * qty;
    totalWeightKg += weightKg * qty;

    let itemPreNote = it.preorder_terms_snapshot || '';
    if (!itemPreNote && (mode === 'pre_order' || mode === 'preorder' || mode === 'in_stock_and_preorder')) {
      const openD = dbProd?.preorder_open_date || '2026-12-13';
      const closeD = dbProd?.preorder_close_date || '2027-01-13';
      const fulfil = dbProd?.expected_fulfilment_text || 'Expected delivery begins February 2027';
      itemPreNote = `Pre-order (${openD} to ${closeD}) · ${fulfil}`;
    }
    if (itemPreNote) preorderTerms.push(`${dbProd?.title || it.title || 'Art Piece'}: ${itemPreNote}`);

    hydratedItems.push({
      ...it,
      title: dbProd?.title || it.title || it.name || 'Zë Art Piece',
      name: dbProd?.title || it.name || it.title || 'Zë Art Piece',
      price: unitPrice,
      compare_at_price: compareAtPrice,
      quantity: qty,
      weight_kg: weightKg,
      selling_mode: mode,
      preorder_terms_snapshot: itemPreNote || undefined
    });
  }

  // Load settings
  const settingRows = await db.all('SELECT key, value FROM store_settings');
  const settings = {};
  for (const r of settingRows) settings[r.key] = safeJsonParse(r.value, {});
  const deliveryCfg = settings.delivery_config || {};
  const spaCfg = settings.spa_config || {};

  // Delivery calculation (weight + zone)
  const rates = await db.all('SELECT * FROM shipping_rates WHERE COALESCE(is_active, 1) = 1 ORDER BY id ASC');
  const zoneClean = String(state_or_zone || 'Abuja (FCT)').trim().toLowerCase();
  const matchedRate = rates.find(r => String(r.state_or_zone || '').toLowerCase() === zoneClean)
    || rates.find(r => zoneClean.includes('abuja') && String(r.state_or_zone || '').toLowerCase().includes('abuja'))
    || rates[rates.length - 1]
    || null;

  const isAbuja = zoneClean.includes('abuja') || zoneClean.includes('fct');
  const baseFee = matchedRate ? Number(matchedRate.base_fee || 0) : Number(isAbuja ? (deliveryCfg.base_abuja_fee ?? 3500) : (deliveryCfg.base_interstate_fee ?? 7500));
  const perKgFee = matchedRate ? Number(matchedRate.per_kg_fee || 0) : Number(deliveryCfg.per_kg_fee ?? 1500);

  let deliveryFee = hydratedItems.length > 0
    ? baseFee + Math.max(0, Math.ceil(totalWeightKg) - 1) * perKgFee
    : 0;
  let freeDeliveryApplied = false;

  const freeEnabled = Boolean(deliveryCfg.free_delivery_enabled ?? deliveryCfg.free_threshold_enabled);
  const freeThreshold = Number(deliveryCfg.free_delivery_threshold ?? deliveryCfg.free_threshold ?? 100000);
  if (freeEnabled && subtotal >= freeThreshold && hydratedItems.length > 0 && isAbuja) {
    deliveryFee = 0;
    freeDeliveryApplied = true;
  }

  // Discount code evaluation
  let discountAmount = 0;
  let appliedDiscountCode = null;
  let appliedDiscountType = null;
  let appliedDiscountValue = 0;
  let discountError = null;
  const cleanCode = String(discount_code || '').trim().toUpperCase();
  if (cleanCode) {
    const codeRow = await db.get(
      'SELECT * FROM discount_codes WHERE UPPER(code) = ? AND COALESCE(is_active, 1) = 1',
      [cleanCode]
    );
    if (!codeRow) {
      discountError = 'Promo code not found or inactive.';
    } else if (!isDateActive(codeRow.starts_at, codeRow.ends_at)) {
      discountError = 'This promo code has expired or is not yet active.';
    } else if (codeRow.max_uses && Number(codeRow.used_count || 0) >= Number(codeRow.max_uses)) {
      discountError = 'This promo code has reached its usage limit.';
    } else if (subtotal < Number(codeRow.min_order || 0)) {
      discountError = `Minimum order of ₦${Number(codeRow.min_order).toLocaleString()} required for ${cleanCode}.`;
    } else {
      appliedDiscountCode = codeRow.code;
      appliedDiscountType = codeRow.type === 'fixed' ? 'fixed' : 'percent';
      appliedDiscountValue = Number(codeRow.value || 0);
      if (appliedDiscountType === 'percent') {
        const clampedPct = Math.min(100, Math.max(0, appliedDiscountValue));
        discountAmount = Math.min(subtotal, Math.max(0, Math.round((subtotal * clampedPct) / 100)));
      } else {
        discountAmount = Math.min(subtotal, Math.max(0, appliedDiscountValue));
      }
    }
  }

  const netBeforeCredit = Math.max(0, subtotal - discountAmount + deliveryFee);

  // Zë Credit balance application
  let zeCreditAvailable = 0;
  let zeCreditApplied = 0;
  if (user_id) {
    const uRow = await db.get('SELECT ze_credit_balance FROM users WHERE id = ?', [user_id]);
    zeCreditAvailable = Math.max(0, Number(uRow?.ze_credit_balance || 0));
    if (use_ze_credit && zeCreditAvailable > 0) {
      zeCreditApplied = Math.min(zeCreditAvailable, netBeforeCredit);
    }
  }

  const total = Math.max(0, netBeforeCredit - zeCreditApplied);
  const spaThreshold = Number(spaCfg.threshold ?? 65000);
  const spaEligible = Boolean(spaCfg.enabled !== false && subtotal > spaThreshold);

  return {
    items: hydratedItems,
    subtotal,
    total_weight_kg: Math.round(totalWeightKg * 100) / 100,
    delivery_fee: deliveryFee,
    free_delivery_applied: freeDeliveryApplied,
    estimated_days: matchedRate?.estimated_days || '2-5 business days',
    discount_code: appliedDiscountCode,
    discount_type: appliedDiscountType,
    discount_value: appliedDiscountValue,
    discount_amount: discountAmount,
    discount_error: discountError,
    ze_credit_available: zeCreditAvailable,
    ze_credit_applied: zeCreditApplied,
    total,
    spa_eligible: spaEligible,
    spa_threshold: spaThreshold,
    spa_location: spaCfg.location || 'Gwarinpa, Abuja',
    preorder_terms_snapshot: preorderTerms.length ? preorderTerms.join(' | ') : '',
    shipping_rates: rates
  };
}

// Public shipping rates list
router.get('/shipping-rates', async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const items = await db.all('SELECT * FROM shipping_rates WHERE COALESCE(is_active, 1) = 1 ORDER BY id ASC');
    res.json({ items });
  } catch (e) {
    console.error('Shipping rates error:', e);
    res.status(500).json({ error: 'Failed to fetch shipping rates' });
  }
});

// Order price/weight/discount/delivery quote
router.post('/quote', optionalAuthMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    const quote = await computeOrderQuote(db, {
      items: req.body?.items || [],
      state_or_zone: req.body?.state_or_zone || 'Abuja (FCT)',
      discount_code: req.body?.discount_code || '',
      use_ze_credit: Boolean(req.body?.use_ze_credit),
      user_id: req.user?.id || null
    });
    res.json(quote);
  } catch (e) {
    console.error('Order quote error:', e);
    res.status(500).json({ error: 'Failed to calculate order quote' });
  }
});

// Create Order (supports logged-in customers AND guest checkout)
router.post('/', optionalAuthMiddleware, async (req, res) => {
  const {
    items,
    shipping_address,
    state_or_zone,
    discount_code,
    use_ze_credit,
    is_gift,
    gift_mode,
    gift_message,
    recipient_email,
    giver_name,
    guest_email,
    payment_reference
  } = req.body;

  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);

    if (!req.user && !guest_email) {
      return res.status(400).json({ error: 'Guest email address is required when checking out without an account' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your shopping bag is empty' });
    }

    const quote = await computeOrderQuote(db, {
      items,
      state_or_zone: state_or_zone || shipping_address?.state || shipping_address?.city || 'Abuja (FCT)',
      discount_code,
      use_ze_credit: Boolean(use_ze_credit),
      user_id: req.user?.id || null
    });

    const refClean = String(payment_reference || '').trim();
    if (quote.total > 0) {
      if (!refClean || refClean === 'ZE-CREDIT-COVERED') {
        return res.status(400).json({ error: 'A valid payment reference is required for orders with a balance due' });
      }
      const replayOrder = await db.get('SELECT id FROM orders WHERE payment_reference = ? LIMIT 1', [refClean]);
      if (replayOrder) {
        return res.status(409).json({ error: 'This payment reference has already been used for an order' });
      }
      if (PAYSTACK_SECRET_KEY && !PAYSTACK_SECRET_KEY.includes('PLACEHOLDER')) {
        try {
          const payVerifyDto = await axios.get(`https://api.paystack.co/transaction/verify/${encodeURIComponent(refClean)}`, {
            headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }
          });
          const payData = payVerifyDto.data?.data;
          if (payData?.status !== 'success') {
            return res.status(400).json({ error: 'Payment verification failed: Status not success' });
          }
          if (Number(payData?.amount || 0) < Math.round(quote.total * 100)) {
            return res.status(400).json({ error: 'Payment verification failed: Paid amount is less than order total' });
          }
        } catch (verErr) {
          console.error('Payment verification error:', verErr.message);
          return res.status(400).json({ error: 'Payment verification failed' });
        }
      }
    }

    const storedPaymentRef = quote.total === 0 ? (refClean || 'ZE-CREDIT-COVERED') : refClean;
    const trackingToken = 'ZE-TRK-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const hasPreorder = quote.items.some(i => ['pre_order', 'preorder', 'in_stock_and_preorder'].includes(i.selling_mode));
    const initialStatus = storedPaymentRef
      ? (hasPreorder ? 'preorder_confirmed' : 'payment_confirmed')
      : 'pending';

    const resolvedGiftMode = gift_mode && ['standard', 'surprise', 'none'].includes(gift_mode)
      ? gift_mode
      : (is_gift ? 'standard' : 'none');

    const finalGuestEmail = req.user?.email || String(guest_email || '').trim().toLowerCase() || null;

    const insertRes = await db.run(
      `INSERT INTO orders (
        user_id, guest_email, tracking_token, payment_reference,
        items, total, delivery_fee, discount_code, discount_amount, ze_credit_used,
        preorder_terms_snapshot, shipping_address, status,
        is_gift, gift_mode, gift_message, recipient_email, giver_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        req.user?.id || null,
        finalGuestEmail,
        trackingToken,
        storedPaymentRef,
        JSON.stringify(quote.items),
        quote.total,
        quote.delivery_fee,
        quote.discount_code,
        quote.discount_amount,
        quote.ze_credit_applied,
        quote.preorder_terms_snapshot || null,
        JSON.stringify(shipping_address || {}),
        initialStatus,
        resolvedGiftMode !== 'none' ? 1 : 0,
        resolvedGiftMode,
        gift_message || null,
        recipient_email || null,
        giver_name || req.user?.name || (shipping_address ? `${shipping_address.firstName || ''} ${shipping_address.lastName || ''}`.trim() : 'Zë Patron')
      ]
    );

    const orderId = insertRes.lastID;

    // Reserve stock for ready_to_buy Art Pieces
    for (const it of quote.items) {
      if (it.selling_mode === 'ready_to_buy' && /^\d+$/.test(String(it.id || ''))) {
        await db.run(
          'UPDATE products SET reserved_stock = COALESCE(reserved_stock, 0) + ? WHERE id = ?',
          [it.quantity, Number(it.id)]
        );
      }
    }

    // Increment discount code usage if applied
    if (quote.discount_code) {
      await db.run('UPDATE discount_codes SET used_count = COALESCE(used_count, 0) + 1 WHERE code = ?', [quote.discount_code]);
    }

    // Deduct Zë Credit if applied
    if (req.user?.id && quote.ze_credit_applied > 0) {
      await db.run(
        'UPDATE users SET ze_credit_balance = GREATEST(0, COALESCE(ze_credit_balance, 0) - ?) WHERE id = ?',
        [quote.ze_credit_applied, req.user.id]
      );
      await db.run(
        'INSERT INTO ze_credit_ledger (user_id, delta, reason, order_id) VALUES (?, ?, ?, ?)',
        [req.user.id, -quote.ze_credit_applied, `Applied to Order #${orderId}`, orderId]
      );
    }

    // Clear logged-in user's cart
    if (req.user?.id) {
      await db.run('DELETE FROM carts WHERE user_id = ?', [req.user.id]);
    }

    // Automatic buyer order / pre-order confirmation email (non-blocking)
    if (finalGuestEmail) {
      const buyerName = req.user?.name
        || [shipping_address?.firstName, shipping_address?.lastName].filter(Boolean).join(' ')
        || giver_name
        || 'Valued Patron';
      sendOrderConfirmationEmail(finalGuestEmail, {
        id: orderId,
        tracking_token: trackingToken,
        status: initialStatus,
        payment_reference: storedPaymentRef,
        customer_name: buyerName,
        items: quote.items,
        subtotal: quote.subtotal,
        delivery_fee: quote.delivery_fee,
        discount_code: quote.discount_code,
        discount_amount: quote.discount_amount,
        ze_credit_used: quote.ze_credit_applied,
        total: quote.total,
        preorder_terms_snapshot: quote.preorder_terms_snapshot,
        shipping_address: shipping_address || {},
        gift_mode: resolvedGiftMode
      }).catch(err => console.error('Failed to send order confirmation email:', err));
    }

    // Dual-mode gifting: notify recipient immediately ONLY on 'standard' gift
    if (resolvedGiftMode === 'standard' && recipient_email) {
      const senderLabel = giver_name || req.user?.name || 'A Friend';
      sendGiftNotification(recipient_email, gift_message, senderLabel, quote.items)
        .catch(err => console.error('Failed to send gift email:', err));
    }

    // Free Spa Session entitlement (1 per order > threshold)
    let spaEntitlement = null;
    if (quote.spa_eligible) {
      const spaSetting = await db.get('SELECT value FROM store_settings WHERE key = ?', ['spa_config']);
      const spaCfg = safeJsonParse(spaSetting?.value, {});
      const validityDays = Number(spaCfg.validity_days || 7);
      const expiresAt = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000).toISOString();
      const spaCode = 'ZE-SPA-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      const customerEmail = finalGuestEmail || recipient_email || '';

      await db.run(
        `INSERT INTO spa_entitlements (order_id, user_id, customer_email, code, location, contact_phone, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          req.user?.id || null,
          customerEmail,
          spaCode,
          spaCfg.location || 'Gwarinpa, Abuja',
          spaCfg.contact_phone || '+234 701 748 3293',
          expiresAt
        ]
      );

      spaEntitlement = {
        order_id: orderId,
        code: spaCode,
        location: spaCfg.location || 'Gwarinpa, Abuja',
        contact_phone: spaCfg.contact_phone || '+234 701 748 3293',
        expires_at: expiresAt
      };

      if (customerEmail) {
        const custName = giver_name || req.user?.name || shipping_address?.firstName || 'Valued Patron';
        sendSpaEntitlementEmail(customerEmail, custName, spaEntitlement).catch(() => {});
      }
    }

    // Non-blocking first-party analytics purchase beacon
    try {
      await db.run(
        'INSERT INTO analytics_events (session_id, event_type, page_path, value) VALUES (?, ?, ?, ?)',
        [req.body?.session_id ? String(req.body.session_id).slice(0, 120) : null, 'purchase', '/checkout.html', quote.total]
      );
    } catch (_) {}

    res.json({
      success: true,
      order_id: orderId,
      tracking_token: trackingToken,
      spa_entitlement: spaEntitlement
    });
  } catch (e) {
    console.error('Create order error:', e);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// Public Order Tracking by Tracking Token (sanitized — never exposes internal staff names or checklists)
router.get('/track/:token', async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const token = String(req.params.token || '').trim();
    const order = await db.get('SELECT * FROM orders WHERE tracking_token = ?', [token]);
    if (!order) return res.status(404).json({ error: 'Order tracking code not found' });

    const fulfilment = await db.get(
      'SELECT rider_name_snapshot, rider_phone_snapshot, tracking_reference, dispatched_at, delivered_at FROM order_fulfilment_records WHERE order_id = ?',
      [order.id]
    );
    const complaintRows = await db.all(
      'SELECT id, issue_summary, evidence_urls, status, resolution_type, resolution_notes, refund_choice, refund_amount, created_at FROM order_complaints WHERE order_id = ? ORDER BY created_at DESC',
      [order.id]
    );

    const addr = safeJsonParse(order.shipping_address, {});
    const isGift = Number(order.is_gift) === 1;
    const rawItems = safeJsonParse(order.items, []);

    res.json({
      id: order.id,
      tracking_token: order.tracking_token,
      status: order.status,
      created_at: order.created_at,
      preorder_terms_snapshot: order.preorder_terms_snapshot,
      destination: [addr.city, addr.state].filter(Boolean).join(', ') || 'Nigeria',
      is_gift: isGift,
      items: rawItems.map(it => ({
        title: it.title || it.name,
        quantity: it.quantity || 1,
        size: it.size || null,
        image: it.image || null,
        price: isGift ? undefined : it.price
      })),
      delivery: fulfilment ? {
        rider_name: fulfilment.rider_name_snapshot || null,
        rider_phone: fulfilment.rider_phone_snapshot || null,
        tracking_reference: fulfilment.tracking_reference || null,
        dispatched_at: fulfilment.dispatched_at || null,
        delivered_at: fulfilment.delivered_at || null
      } : null,
      complaints: complaintRows.map(c => ({ ...c, evidence_urls: safeJsonParse(c.evidence_urls, []) }))
    });
  } catch (e) {
    console.error('Public track error:', e);
    res.status(500).json({ error: 'Failed to fetch tracking information' });
  }
});

// Submit Post-Delivery Complaint (STRICTLY after order is marked Delivered)
router.post('/:id/complaints', optionalAuthMiddleware, runEvidenceUpload(upload.array('evidence', 5)), async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const matchesUser = req.user?.id && Number(order.user_id) === Number(req.user.id);
    const matchesToken = req.body?.tracking_token && order.tracking_token && String(req.body.tracking_token).trim() === String(order.tracking_token).trim();
    if (!matchesUser && !matchesToken) {
      return res.status(403).json({ error: 'Not authorized to submit a report for this order' });
    }

    if (String(order.status || '').toLowerCase() !== 'delivered') {
      return res.status(400).json({ error: 'Complaints can only be submitted after an order has been marked Delivered.' });
    }

    const issueSummary = String(req.body.issue_summary || '').trim();
    if (!issueSummary) {
      return res.status(400).json({ error: 'Please describe the issue with your Art Piece(s).' });
    }

    const evidenceUrls = [];
    for (const file of (req.files || [])) {
      const stored = await storeUploadedFile(db, file, req);
      if (stored?.url) evidenceUrls.push(stored.url);
    }

    const customerEmail = req.user?.email || order.guest_email || null;
    const insertRes = await db.run(
      `INSERT INTO order_complaints (order_id, user_id, customer_email, issue_summary, evidence_urls, status)
       VALUES (?, ?, ?, ?, ?, 'open') RETURNING id`,
      [order.id, req.user?.id || order.user_id || null, customerEmail, issueSummary, JSON.stringify(evidenceUrls)]
    );

    const created = await db.get('SELECT * FROM order_complaints WHERE id = ?', [insertRes.lastID]);
    res.json({ success: true, complaint: { ...created, evidence_urls: evidenceUrls } });
  } catch (e) {
    console.error('Create complaint error:', e);
    res.status(500).json({ error: 'Failed to submit complaint' });
  }
});

// Choose Refund Method (Zë Credit vs Original Payment Method) when refund is approved
router.put('/complaints/:complaintId/refund-choice', optionalAuthMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const complaint = await db.get('SELECT * FROM order_complaints WHERE id = ?', [req.params.complaintId]);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

    const order = await db.get('SELECT * FROM orders WHERE id = ?', [complaint.order_id]);
    if (!order) return res.status(404).json({ error: 'Related order not found' });

    const matchesUser = req.user?.id && (Number(order.user_id) === Number(req.user.id) || Number(complaint.user_id) === Number(req.user.id));
    const matchesToken = req.body?.tracking_token && order.tracking_token && String(req.body.tracking_token).trim() === String(order.tracking_token).trim();
    if (!matchesUser && !matchesToken) {
      return res.status(403).json({ error: 'Not authorized for this complaint' });
    }

    if (complaint.resolution_type !== 'refund' || complaint.status !== 'approved') {
      return res.status(400).json({ error: 'Refund choice is only available after a refund decision is approved.' });
    }
    if (complaint.refund_choice) {
      return res.status(400).json({ error: `Refund choice (${complaint.refund_choice}) already recorded.` });
    }

    const choice = req.body?.choice;
    if (!['ze_credit', 'original_payment'].includes(choice)) {
      return res.status(400).json({ error: 'Choice must be ze_credit or original_payment' });
    }

    if (choice === 'ze_credit') {
      let targetUserId = req.user?.id || complaint.user_id || order.user_id;
      if (!targetUserId && (complaint.customer_email || order.guest_email)) {
        const u = await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [complaint.customer_email || order.guest_email]);
        if (u) targetUserId = u.id;
      }
      if (!targetUserId) {
        return res.status(400).json({ error: 'Create or sign into a Zë account with your order email to receive instant Zë Credit, or choose Original Payment Method.' });
      }
      const creditAmt = Number(complaint.refund_amount || order.total || 0);
      await db.run('UPDATE users SET ze_credit_balance = COALESCE(ze_credit_balance, 0) + ? WHERE id = ?', [creditAmt, targetUserId]);
      await db.run(
        'INSERT INTO ze_credit_ledger (user_id, delta, reason, order_id, complaint_id) VALUES (?, ?, ?, ?, ?)',
        [targetUserId, creditAmt, `Refund credit for Order #${order.id}`, order.id, complaint.id]
      );
      await db.run(
        "UPDATE order_complaints SET refund_choice = 'ze_credit', status = 'resolved', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [complaint.id]
      );
      return res.json({ success: true, refund_choice: 'ze_credit', credited_amount: creditAmt });
    }

    await db.run(
      "UPDATE order_complaints SET refund_choice = 'original_payment', status = 'refund_processing', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [complaint.id]
    );
    res.json({ success: true, refund_choice: 'original_payment', note: 'Target refund processing: 3–5 business days after approval.' });
  } catch (e) {
    console.error('Refund choice error:', e);
    res.status(500).json({ error: 'Failed to save refund choice' });
  }
});

// Get Logged-in User Orders (with sanitized delivery rider + complaints)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const orders = await db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    const fulRows = await db.all('SELECT order_id, rider_name_snapshot, rider_phone_snapshot, tracking_reference, dispatched_at, delivered_at FROM order_fulfilment_records');
    const fulMap = new Map(fulRows.map(f => [Number(f.order_id), f]));
    const compRows = await db.all('SELECT id, order_id, issue_summary, evidence_urls, status, resolution_type, resolution_notes, refund_choice, refund_amount, created_at FROM order_complaints ORDER BY created_at DESC');

    const parsed = orders.map(o => {
      const f = fulMap.get(Number(o.id));
      const orderComps = compRows
        .filter(c => Number(c.order_id) === Number(o.id))
        .map(c => ({ ...c, evidence_urls: safeJsonParse(c.evidence_urls, []) }));
      return {
        ...o,
        items: safeJsonParse(o.items, []),
        shipping_address: safeJsonParse(o.shipping_address, {}),
        delivery: f ? {
          rider_name: f.rider_name_snapshot || null,
          rider_phone: f.rider_phone_snapshot || null,
          tracking_reference: f.tracking_reference || null,
          dispatched_at: f.dispatched_at || null,
          delivered_at: f.delivered_at || null
        } : null,
        complaints: orderComps
      };
    });
    res.json(parsed);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get Received Gifts (standard gifts or delivered surprise gifts)
router.get('/received/gifts', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    const orders = await db.all(
      `SELECT * FROM orders
       WHERE LOWER(recipient_email) = LOWER(?)
         AND (COALESCE(gift_mode, 'standard') != 'surprise' OR status = 'delivered')
       ORDER BY created_at DESC`,
      [req.user.email]
    );

    const parsed = orders.map(o => ({
      id: o.id,
      status: o.status,
      gift_message: o.gift_message,
      giver_name: o.giver_name,
      created_at: o.created_at,
      items: safeJsonParse(o.items, []).map(it => ({ ...it, price: undefined })),
      shipping_address: safeJsonParse(o.shipping_address, {})
    }));
    res.json(parsed);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch gifts' });
  }
});

// Get Order by ID (Logged-in Owner)
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    const order = await db.get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    order.items = safeJsonParse(order.items, []);
    order.shipping_address = safeJsonParse(order.shipping_address, {});
    res.json(order);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

module.exports = router;
