import crypto from 'node:crypto';
import { exec } from './db.js';
import { VISITOR_COOKIE, currentUser, isProd } from './security.js';

// Gives every browser an anonymous visitor id so traffic can be counted without a login
export function visitorMiddleware(req, res, next) {
  let vid = req.cookies?.[VISITOR_COOKIE];
  if (!vid) {
    vid = crypto.randomUUID();
    res.cookie(VISITOR_COOKIE, vid, {
      httpOnly: true, sameSite: 'lax', secure: isProd, path: '/', maxAge: 180 * 24 * 3600 * 1000
    });
  }
  req.visitorId = vid;
  next();
}

// Who made the request: a staff user (users table), a college CL / ACL (college_accounts), or a guest.
// College accounts are logged with role "college_cl" / "college_acl" and no user_id, because
// user_id points at the staff "users" table.
function actor(req) {
  const u = currentUser(req);
  if (u) return { userId: u.sub, role: u.role };
  if (req.account) return { userId: null, role: `college_${req.account.role}` };
  return { userId: null, role: 'guest' };
}

// Writes one readable row per action. Passwords, tokens and form contents are never logged.
// Runs in the background so logging never slows down a visitor's request.
// user: the staff member, when the request itself doesn't carry their session yet (signing in)
export function write({ req, status = 200, method, path, event = 'request', target = null, user = null }) {
  const who = user ? { userId: user.id, role: user.role } : actor(req);
  exec(
    `INSERT INTO activity_logs (ts, visitor_id, user_id, role, ip, method, path, status, event, target, user_agent, referrer)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      Date.now(),
      req.visitorId || null,
      who.userId,
      who.role,
      req.ip || 'unknown',
      method || req.method,
      String(path || req.originalUrl.split('?')[0]).slice(0, 300),
      status,
      event,
      target ? String(target).slice(0, 200) : null,
      String(req.get('user-agent') || '').slice(0, 300),
      String(req.get('referer') || '').slice(0, 300)
    ]
  ).catch((err) => console.error('Activity log failed:', err.message));
}

export function requestLogger(req, res, next) {
  const url = req.originalUrl;
  if (url.startsWith('/api/track') || url.startsWith('/api/csrf')) return next();
  res.on('finish', () => write({ req, status: res.statusCode }));
  next();
}

// mailer.js registers here, so every alert is also emailed to the admin (ALERT_EMAIL).
// (A listener instead of an import, because mailer.js already imports this file.)
let alertListener = null;
export function onAlert(fn) {
  alertListener = fn;
}

export function alert(kind, ip, detail) {
  exec('INSERT INTO security_alerts (ts, ip, kind, detail) VALUES ($1,$2,$3,$4)',
    [Date.now(), ip || 'unknown', kind, String(detail).slice(0, 300)])
    .catch((err) => console.error('Alert save failed:', err.message));
  try {
    alertListener?.(kind, ip || 'unknown', String(detail).slice(0, 300));
  } catch (err) {
    console.error('Alert email failed:', err.message);
  }
}