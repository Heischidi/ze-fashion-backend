const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const { getDb } = require('../db');
const { ensureZePlatformSchema } = require('../utils/zePlatformSchema');

const isGoogleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
passport.isGoogleConfigured = isGoogleConfigured;

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
    try {
        const db = await getDb();
        const user = await db.get('SELECT id, name, email, role, avatar, google_id FROM users WHERE id = ?', [id]);
        done(null, user);
    } catch (err) {
        done(err, null);
    }
});

if (isGoogleConfigured) {
    passport.use(new GoogleStrategy({
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || '/api/auth/google/callback',
        proxy: true
    }, async (accessToken, refreshToken, profile, done) => {
        try {
            const db = await getDb();
            await ensureZePlatformSchema(db);

            const email = String(profile.emails?.[0]?.value || '').trim().toLowerCase();
            if (!email) {
                return done(new Error('Google account did not return an email address.'), null);
            }
            const photo = profile.photos?.[0]?.value || null;
            const displayName = String(profile.displayName || '').trim() || email.split('@')[0];

            // 1. Match by google_id
            let user = await db.get('SELECT * FROM users WHERE google_id = ?', [profile.id]);
            if (user) {
                return done(null, {
                    id: user.id,
                    name: user.name || displayName,
                    email: user.email,
                    role: user.role || 'customer',
                    avatar: user.avatar || photo
                });
            }

            // 2. Match by email (link existing account)
            user = await db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email]);
            if (user) {
                await db.run(
                    'UPDATE users SET google_id = ?, avatar = COALESCE(?, avatar), is_verified = 1 WHERE id = ?',
                    [profile.id, photo, user.id]
                );
                return done(null, {
                    id: user.id,
                    name: user.name || displayName,
                    email: user.email,
                    role: user.role || 'customer',
                    avatar: photo || user.avatar || null
                });
            }

            // 3. Create new customer account
            const result = await db.run(
                `INSERT INTO users (name, email, google_id, avatar, is_verified, role)
                 VALUES (?, ?, ?, ?, 1, 'customer') RETURNING id`,
                [displayName, email, profile.id, photo]
            );

            return done(null, {
                id: result.lastID,
                name: displayName,
                email,
                role: 'customer',
                avatar: photo
            });
        } catch (err) {
            console.error('Google OAuth strategy error:', err);
            return done(err, null);
        }
    }));
} else {
    console.warn('GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET missing. Google Auth disabled.');
}

module.exports = passport;
