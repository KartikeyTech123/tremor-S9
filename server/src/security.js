import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { one, exec, STAFF_ROLES } from './db.js';

export const isProd = process.env.NODE_ENV === 'production';
const SECRET = process.env.JWT_SECRET || (isProd ? null : 'dev-only-secret-change-me');
if (!SECRET) throw new Error('JWT_SECRET must be set in production');
if (isProd && SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters in production');

/** A fixed 32-byte key for one purpose, made from JWT_SECRET (staffSecurity.js: two-factor secrets). */
export const deriveKey = (purpose) => crypto.createHash('sha256').update(`${purpose}|${SECRET}`).digest();

/** Short-lived signed note between the password step and the code step of the staff login. */
export function signTicket(payload, minutes) {
  return jwt.sign({ ...payload, purpose: 'staff-2fa' }, SECRET, { expiresIn: `${minutes}m`, algorithm: 'HS256' });
}
export function readTicket(token) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  try {
    const t = jwt.verify(token, SECRET, { algorithms: ['HS256'] });
    return t.purpose === 'staff-2fa' ? t : null;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = 'tremor_session';
export const CSRF_COOKIE = 'tremor_csrf';
export const VISITOR_COOKIE = 'tremor_vid';
const SESSION_HOURS = 1;

const base = { httpOnly: true, sameSite: 'strict', secure: isProd, path: '/' };

// Session cookie: no maxAge, so the browser deletes it when it is closed.
// "ver" is the user's token_version: bumping it in the database ends every open session.
export function startSession(res, user) {
  const token = jwt.sign(
    { sub: user.id, role: user.role, name: user.name, ver: Number(user.token_version) || 0 },
    SECRET,
    { expiresIn: `${SESSION_HOURS}h`, algorithm: 'HS256' }
  );
  res.cookie(SESSION_COOKIE, token, base);
}

export function endSession(res) {
  res.clearCookie(SESSION_COOKIE, base);
  res.clearCookie(CSRF_COOKIE, { path: '/', sameSite: 'strict', secure: isProd });
}

/** Signs a staff user out everywhere (logout, password change). */
export function revokeStaffSessions(userId) {
  return exec('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [userId]);
}

/** The signed token only. Used for logging; NEVER for access decisions (use requireAuth). */
export function currentUser(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== 'string' || token.length > 2048) return null;
  try {
    return jwt.verify(token, SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
}

/**
 * Checks the token AND the database: the account must still exist, still be a staff role,
 * and the token version must match. Role changes and deletions apply on the next request.
 */
export async function staffFromRequest(req) {
  const t = currentUser(req);
  if (!t || !Number.isSafeInteger(t.sub)) return null;
  const row = await one('SELECT id, name, email, role, level, token_version FROM users WHERE id = $1', [t.sub]);
  if (!row || !STAFF_ROLES.includes(row.role)) return null;
  if ((Number(row.token_version) || 0) !== (Number(t.ver) || 0)) return null;
  return row;
}

export async function requireAuth(req, res, next) {
  if (req.staffChecked) return next();
  try {
    const row = await staffFromRequest(req);
    if (!row) {
      endSession(res);
      return res.status(401).json({ error: 'Please sign in first.' });
    }
    req.user = { sub: row.id, role: row.role, level: row.level || null, name: row.name };
    req.staffChecked = true;
    return next();
  } catch (err) {
    return next(err);
  }
}

/** A Member can open their department's tabs but not change anything in them. */
export const canEdit = (user) => Boolean(user) && (user.role === 'cp' || user.level !== 'member');
const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

// roles are departments ('events', 'pr' ...) plus 'cp'. Any change (POST, PUT, PATCH, DELETE)
// also needs the HOD or Manager level, so a Member is view-only everywhere at once.
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    requireAuth(req, res, () => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have access to this area.' });
      }
      if (!READS.has(req.method) && !canEdit(req.user)) {
        return res.status(403).json({ error: 'Members can view this but not change it. Ask your HOD or Manager.' });
      }
      next();
    });

// CSRF (double-submit cookie): every write request must send the cookie value back in a header.
// beacon-logout is exempt: it only clears this browser's cookies, and SameSite=Strict means
// another site can't send our cookies with it anyway.
const EXEMPT = new Set(['/api/auth/beacon-logout']);
export function csrfCheck(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (EXEMPT.has(req.originalUrl.split('?')[0])) return next();
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get('x-csrf-token');
  const ok =
    typeof cookie === 'string' && typeof header === 'string' && cookie.length > 0 &&
    cookie.length === header.length &&
    crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
  if (!ok) return res.status(403).json({ error: 'Security check failed. Refresh the page and try again.' });
  next();
}

// Login lockout: 5 wrong passwords locks that IP + email for 15 minutes
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map();
export function isLocked(key) {
  const f = failures.get(key);
  return f && f.lockedUntil > Date.now() ? f.lockedUntil : 0;
}
export function recordFailure(key) {
  const f = failures.get(key) || { count: 0, lockedUntil: 0, last: 0 };
  f.count += 1;
  f.last = Date.now();
  if (f.count >= 5) {
    f.lockedUntil = Date.now() + LOCK_MS;
    f.count = 0;
  }
  failures.set(key, f);
  return f.lockedUntil;
}
export function clearFailures(key) {
  failures.delete(key);
}
// Forget old entries so a flood of random emails can't grow memory forever
setInterval(() => {
  const now = Date.now();
  for (const [key, f] of failures) {
    if (f.lockedUntil < now && now - f.last > LOCK_MS) failures.delete(key);
  }
}, 10 * 60 * 1000).unref();

// ---------- Staff area: secret address + optional IP allowlist ----------
// STAFF_LOGIN_PATH  the staff login address (must match VITE_STAFF_LOGIN_PATH in client/.env).
// STAFF_ALLOWED_IPS optional, comma-separated, e.g. "203.0.113.7, 198.51.100.*". When set, any other
//                   IP gets "not found" for the staff login page, the dashboard and every staff API,
//                   so the staff area is invisible from outside. Behind a proxy, also set TRUST_PROXY=1.
// The address is never in the website's code: the server writes it into the page only for the login page and the
// dashboard, and only on a trusted device (index.js, "tremor-staff-path"). Letters, digits, - and _ only.
const wantedPath = '/' + String(process.env.STAFF_LOGIN_PATH || '').replace(/^\/+|\/+$/g, '');
export const STAFF_LOGIN_PATH = /^\/[A-Za-z0-9_-]{6,64}$/.test(wantedPath) ? wantedPath : '/staff-login';
if (STAFF_LOGIN_PATH === '/staff-login') {
  console.warn('STAFF_LOGIN_PATH is not set (or not 6-64 letters, digits, - or _): the Core Login is at /staff-login, which is easy to guess.');
}

const STAFF_IPS = String(process.env.STAFF_ALLOWED_IPS || '')
  .split(',').map((s) => s.trim()).filter(Boolean);

const plainIp = (ip) => String(ip || '').replace(/^::ffff:/, '');

export function staffIpAllowed(req) {
  if (!STAFF_IPS.length) return true; // no list set: open to every IP (passwords still required)
  const ip = plainIp(req.ip);
  return STAFF_IPS.some((rule) => (rule.endsWith('*') ? ip.startsWith(rule.slice(0, -1)) : ip === rule));
}

// The staff gate (IP list + trusted devices) is staffGate in staffSecurity.js.
