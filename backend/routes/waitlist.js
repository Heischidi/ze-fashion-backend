const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { ensureZePlatformSchema } = require('../utils/zePlatformSchema');
const { sendWaitlistWelcome } = require('../utils/email');

// POST /api/waitlist
router.post('/', async (req, res) => {
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const { name, firstName, lastName } = req.body || {};

    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // Handle name splitting if only name is provided
    let finalFirstName = String(firstName || '').trim();
    let finalLastName = String(lastName || '').trim();

    if (name && !finalFirstName && !finalLastName) {
        const parts = String(name).trim().split(/\s+/);
        finalFirstName = parts[0] || '';
        finalLastName = parts.slice(1).join(' ') || '';
    }

    const fullName = [finalFirstName, finalLastName].filter(Boolean).join(' ') || 'Early Access Guest';
    const ticketId = Math.random().toString(36).substring(2, 10).toUpperCase();

    try {
        const db = await getDb();
        await ensureZePlatformSchema(db);
        await db.run(
            `INSERT INTO waitlist_subscribers (email, name, ticket_id)
             VALUES (?, ?, ?)
             ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name`,
            [rawEmail, fullName, ticketId]
        );
    } catch (dbErr) {
        console.error('Waitlist DB save error:', dbErr);
        return res.status(500).json({ error: 'Could not save your email. Please try again.' });
    }

    // Non-fatal welcome email so slow/unconfigured SMTP never loses a signup
    try {
        await sendWaitlistWelcome(rawEmail, finalFirstName || 'Guest', finalLastName || '', ticketId);
    } catch (emailErr) {
        console.error('Waitlist email send error (non-fatal):', emailErr);
    }

    res.json({
        success: true,
        message: 'You are on the list — we will notify you at launch.'
    });
});

module.exports = router;
