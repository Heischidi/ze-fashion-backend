const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_for_ze_fashion_brand_2024_production_ready';

const STAFF_ROLES = new Set(['super_admin', 'admin', 'operations', 'stylist', 'content', 'finance']);
const ALL_ROLES = new Set([...STAFF_ROLES, 'customer']);

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function authMiddleware(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function optionalAuthMiddleware(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();
  try {
    req.user = jwt.verify(token, JWT_SECRET);
  } catch (e) {
    req.user = null;
  }
  return next();
}

function requireStaff(req, res, next) {
  return authMiddleware(req, res, () => {
    const role = String(req.user?.role || '').toLowerCase();
    if (!STAFF_ROLES.has(role)) {
      return res.status(403).json({ error: 'Forbidden: staff access required' });
    }
    return next();
  });
}

function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles.map(r => String(r).toLowerCase()));
  return (req, res, next) => {
    return authMiddleware(req, res, () => {
      const role = String(req.user?.role || '').toLowerCase();
      if (role === 'super_admin' || role === 'admin' || allowed.has(role)) {
        return next();
      }
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    });
  };
}

async function logAudit(db, actor, action, entityType, entityId = null, details = null) {
  try {
    if (!db) return;
    await db.run(
      `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        actor?.id || null,
        actor?.email || 'system',
        actor?.role || 'system',
        String(action || ''),
        String(entityType || ''),
        entityId !== null && entityId !== undefined ? String(entityId) : null,
        details ? (typeof details === 'string' ? details : JSON.stringify(details)) : null
      ]
    );
  } catch (err) {
    console.warn('Audit log write skipped:', err.message);
  }
}

module.exports = {
  STAFF_ROLES,
  ALL_ROLES,
  authMiddleware,
  optionalAuthMiddleware,
  requireStaff,
  requireRole,
  logAudit
};
