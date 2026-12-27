const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_ze_fashion_brand_2024_production_ready';
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://ze-fashion-backend.vercel.app').replace(/\/$/, '');

const { sendVerificationEmail } = require('../utils/email');
const crypto = require('crypto');
const passport = require('passport');

// Register
router.post('/register', async (req, res) => {
    const cleanName = String(req.body.name || '').trim();
    const cleanEmail = String(req.body.email || '').trim().toLowerCase();
    const rawPassword = String(req.body.password || '');

    if (!cleanEmail || !rawPassword) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }
    if (rawPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const hashed = bcrypt.hashSync(rawPassword, 10);
    const verificationToken = crypto.randomBytes(32).toString('hex');

    try {
        const db = await getDb();
        const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
        if (existing) {
            return res.status(400).json({ error: 'This email is already registered. Please sign in instead.' });
        }

        const result = await db.run(
            `INSERT INTO users (name, email, password_hash, is_verified, verification_token, role)
             VALUES (?, ?, ?, 1, ?, 'customer') RETURNING id`,
            [cleanName || cleanEmail.split('@')[0], cleanEmail, hashed, verificationToken]
        );
        const user = {
            id: result.lastID,
            name: cleanName || cleanEmail.split('@')[0],
            email: cleanEmail,
            role: 'customer'
        };
        const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

        res.json({
            message: 'Account created successfully.',
            token,
            user
        });
    } catch (e) {
        if (e.code === '23505' || String(e.message || '').includes('duplicate key value')) {
            return res.status(400).json({ error: 'This email is already registered.' });
        }
        console.error('Register error:', e);
        res.status(500).json({ error: 'Database error while creating account.' });
    }
});

// Login
router.post('/login', async (req, res) => {
    const cleanEmail = String(req.body.email || '').trim().toLowerCase();
    const rawPassword = String(req.body.password || '');
    if (!cleanEmail || !rawPassword) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }

    try {
        const db = await getDb();
        const user = await db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [cleanEmail]);
        if (!user) return res.status(400).json({ error: 'Invalid email or password.' });

        if (!user.password_hash) {
            return res.status(400).json({ error: 'This account uses Google Sign-In. Please click Continue with Google.' });
        }

        const valid = bcrypt.compareSync(rawPassword, user.password_hash);
        if (!valid) return res.status(400).json({ error: 'Invalid email or password.' });

        const safeUser = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role || 'customer',
            avatar: user.avatar || null
        };
        const token = jwt.sign({ id: safeUser.id, email: safeUser.email, role: safeUser.role }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: safeUser });
    } catch (e) {
        console.error('Login error:', e);
        res.status(500).json({ error: 'Auth error' });
    }
});

// Provider availability check
router.get('/providers', (req, res) => {
    res.json({ google: Boolean(passport.isGoogleConfigured) });
});

// Verify Email
router.get('/verify', async (req, res) => {
    const { token } = req.query;
    if (!token) return res.status(400).send('Invalid token');

    try {
        const db = await getDb();
        const user = await db.get('SELECT * FROM users WHERE verification_token = ?', [token]);

        if (!user) {
            return res.redirect(`${FRONTEND_URL}/verify-email.html?status=error&message=Invalid token`);
        }

        await db.run('UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?', [user.id]);

        res.redirect(`${FRONTEND_URL}/verify-email.html?status=success`);
    } catch (e) {
        console.error(e);
        res.status(500).send('Server error');
    }
});

// Google Auth Routes (stateless JWT redirect — no fragile cross-site session cookies)
router.get('/google', (req, res, next) => {
    if (!passport.isGoogleConfigured) {
        return res.redirect(`${FRONTEND_URL}/signin.html?auth_error=google_not_configured`);
    }
    return passport.authenticate('google', { scope: ['profile', 'email'], session: false })(req, res, next);
});

router.get('/google/callback', (req, res, next) => {
    if (!passport.isGoogleConfigured) {
        return res.redirect(`${FRONTEND_URL}/signin.html?auth_error=google_not_configured`);
    }
    return passport.authenticate('google', { session: false }, (err, user) => {
        if (err || !user) {
            console.error('Google OAuth callback error:', err ? err.message : 'No user returned');
            return res.redirect(`${FRONTEND_URL}/signin.html?auth_error=google_failed`);
        }
        const safeUser = {
            id: user.id,
            name: user.name || '',
            email: user.email,
            role: user.role || 'customer',
            avatar: user.avatar || null
        };
        const token = jwt.sign(
            { id: safeUser.id, email: safeUser.email, role: safeUser.role },
            JWT_SECRET,
            { expiresIn: '7d' }
        );
        return res.redirect(`${FRONTEND_URL}/index.html?token=${encodeURIComponent(token)}&user=${encodeURIComponent(JSON.stringify(safeUser))}`);
    })(req, res, next);
});

module.exports = router;
