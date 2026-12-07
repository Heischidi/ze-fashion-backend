const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { getDb } = require('../db');
const { authMiddleware } = require('../utils/rbac');
const { ensureZePlatformSchema, safeJsonParse } = require('../utils/zePlatformSchema');

// Get full profile including measurements & Zë Credit balance
router.get('/', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const user = await db.get(
      'SELECT id, name, email, phone, role, measurements, ze_credit_balance, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({
      ...user,
      measurements: safeJsonParse(user.measurements, null),
      ze_credit_balance: Number(user.ze_credit_balance || 0)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Update profile (name, phone, password, measurements)
router.put('/', authMiddleware, async (req, res) => {
  const { name, email, phone, password, measurements } = req.body;
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const updates = [];
    const params = [];

    if (name !== undefined) {
      updates.push('name = ?');
      params.push(String(name).trim());
    }
    if (email !== undefined) {
      updates.push('email = ?');
      params.push(String(email).trim());
    }
    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(String(phone).trim());
    }
    if (password) {
      updates.push('password_hash = ?');
      params.push(bcrypt.hashSync(password, 10));
    }
    if (measurements !== undefined) {
      updates.push('measurements = ?');
      params.push(typeof measurements === 'string' ? measurements : JSON.stringify(measurements || {}));
    }

    if (updates.length === 0) return res.json({ success: true });

    params.push(req.user.id);
    await db.run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    const user = await db.get(
      'SELECT id, name, email, phone, role, measurements, ze_credit_balance FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json({
      success: true,
      user: {
        ...user,
        measurements: safeJsonParse(user.measurements, null),
        ze_credit_balance: Number(user.ze_credit_balance || 0)
      }
    });
  } catch (e) {
    console.error('Profile Update Error:', e);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Dedicated Body Measurements Endpoints
router.get('/measurements', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const row = await db.get('SELECT measurements FROM users WHERE id = ?', [req.user.id]);
    res.json({ measurements: safeJsonParse(row?.measurements, null) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to load measurements' });
  }
});

router.put('/measurements', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const payload = req.body.measurements !== undefined ? req.body.measurements : req.body;
    const cleaned = {
      unit: payload?.unit === 'in' ? 'in' : 'cm',
      bust: payload?.bust !== '' && payload?.bust !== undefined ? Number(payload.bust) : null,
      chest: payload?.chest !== '' && payload?.chest !== undefined ? Number(payload.chest) : null,
      waist: payload?.waist !== '' && payload?.waist !== undefined ? Number(payload.waist) : null,
      hips: payload?.hips !== '' && payload?.hips !== undefined ? Number(payload.hips) : null,
      shoulder: payload?.shoulder !== '' && payload?.shoulder !== undefined ? Number(payload.shoulder) : null,
      inseam: payload?.inseam !== '' && payload?.inseam !== undefined ? Number(payload.inseam) : null,
      height: payload?.height !== '' && payload?.height !== undefined ? Number(payload.height) : null,
      fit_preference: ['fitted', 'regular', 'relaxed'].includes(payload?.fit_preference) ? payload.fit_preference : 'regular',
      notes: String(payload?.notes || '').trim(),
      updated_at: new Date().toISOString()
    };
    await db.run('UPDATE users SET measurements = ? WHERE id = ?', [JSON.stringify(cleaned), req.user.id]);
    res.json({ success: true, measurements: cleaned });
  } catch (e) {
    console.error('Save measurements error:', e);
    res.status(500).json({ error: 'Failed to save measurements' });
  }
});

// Customer Zë Credit balance & history
router.get('/credit-ledger', authMiddleware, async (req, res) => {
  try {
    const db = await getDb();
    await ensureZePlatformSchema(db);
    const u = await db.get('SELECT ze_credit_balance FROM users WHERE id = ?', [req.user.id]);
    const entries = await db.all(
      'SELECT * FROM ze_credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    res.json({
      balance: Number(u?.ze_credit_balance || 0),
      entries
    });
  } catch (e) {
    console.error('Credit ledger error:', e);
    res.status(500).json({ error: 'Failed to fetch credit ledger' });
  }
});

module.exports = router;
