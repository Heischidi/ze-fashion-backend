const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const axios = require('axios');
const { getDb } = require('../db');
const { optionalAuthMiddleware } = require('../utils/rbac');
const { ensureZePlatformSchema, safeJsonParse } = require('../utils/zePlatformSchema');

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'sk_test_PLACEHOLDER';

// Initialize Payment (supports both authenticated and guest checkout)
router.post('/initialize', optionalAuthMiddleware, async (req, res) => {
  const { email, amount } = req.body;
  if (!email || !amount) {
    return res.status(400).json({ error: 'Email and amount are required' });
  }

  try {
    const response = await axios.post('https://api.paystack.co/transaction/initialize', {
      email,
      amount: Math.round(Number(amount) * 100),
      callback_url: '',
      metadata: {
        user_id: req.user?.id || null,
        guest: !req.user?.id
      }
    }, {
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json'
      }
    });

    res.json(response.data.data);
  } catch (error) {
    console.error('Paystack Init Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Payment initialization failed' });
  }
});

// Verify Payment (supports both authenticated and guest checkout)
router.get('/verify/:reference', optionalAuthMiddleware, async (req, res) => {
  const { reference } = req.params;

  try {
    const response = await axios.get(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }
    });

    const data = response.data.data;
    if (data.status === 'success') {
      res.json({ success: true, data });
    } else {
      res.status(400).json({ success: false, message: 'Transaction not successful' });
    }
  } catch (error) {
    console.error('Paystack Verify Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'Payment verification failed' });
  }
});

// Paystack Webhook Handler (HMAC-SHA512 verified)
router.post('/webhook', async (req, res) => {
  try {
    const signature = String(req.headers['x-paystack-signature'] || '');
    const rawPayload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const expected = crypto
      .createHmac('sha512', PAYSTACK_SECRET_KEY)
      .update(rawPayload)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (!signature || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const event = req.body?.event;
    const data = req.body?.data || {};
    const db = await getDb();
    await ensureZePlatformSchema(db);

    if (event === 'charge.success' && data.reference) {
      const order = await db.get('SELECT * FROM orders WHERE payment_reference = ?', [String(data.reference)]);
      if (order && order.status === 'pending') {
        const parsedItems = safeJsonParse(order.items, []);
        const hasPreorder = Array.isArray(parsedItems) && parsedItems.some((i) =>
          ['pre_order', 'preorder', 'in_stock_and_preorder'].includes(String(i?.selling_mode || 'pre_order').toLowerCase())
        );
        const nextStatus = hasPreorder ? 'preorder_confirmed' : 'payment_confirmed';

        await db.run('UPDATE orders SET status = ? WHERE id = ?', [nextStatus, order.id]);

        const existingFul = await db.get('SELECT * FROM order_fulfilment_records WHERE order_id = ?', [order.id]);
        const history = safeJsonParse(existingFul?.status_history, []);
        history.push({ status: nextStatus, at: new Date().toISOString(), by: 'paystack_webhook' });
        if (existingFul) {
          await db.run(
            'UPDATE order_fulfilment_records SET status_history = ?, updated_at = CURRENT_TIMESTAMP WHERE order_id = ?',
            [JSON.stringify(history), order.id]
          );
        } else {
          await db.run(
            'INSERT INTO order_fulfilment_records (order_id, status_history) VALUES (?, ?)',
            [order.id, JSON.stringify(history)]
          );
        }
      }
    } else if (event === 'refund.processed' && data.transaction_reference) {
      const order = await db.get('SELECT id FROM orders WHERE payment_reference = ?', [String(data.transaction_reference)]);
      if (order) {
        await db.run(
          `UPDATE order_complaints
           SET status = 'closed', updated_at = CURRENT_TIMESTAMP
           WHERE order_id = ? AND refund_choice = 'original_payment' AND status != 'closed'`,
          [order.id]
        );
      }
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.error('Paystack Webhook Error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

module.exports = router;
