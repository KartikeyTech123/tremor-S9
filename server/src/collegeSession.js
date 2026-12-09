// server/src/collegeSession.js
// Sign-in and sessions for CL / ACL accounts. Completely separate from staff login:
//
// - Accounts live in college_accounts, not users. Staff login never finds them,
//   and this login never finds staff.
// - Own cookie "tremor_college", httpOnly, SameSite=Strict, Secure in production,
//   and only sent to /api/college/*. The staff cookie is never read here.
// - The session token is signed with a key DERIVED from JWT_SECRET for this purpose
//   only, so a college token can't pass a staff check, and a staff token can't pass this one.
// - Every request re-checks the account in the database, with a token_version:
//   a password reset, account deletion or sign-out ends every open session at once.
// - Wrong passwords: 5 per email or 30 per IP in 15 minutes -> 15-minute lockout,
//   saved to security_alerts (through tracking.js alert()).
// - Same error for "no such email" and "wrong password", and the password hash is
//   always checked so response time doesn't reveal which emails exist.

import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { one, exec } from './db.js';
import { isProd } from './security.js';

export const COOKIE = 'tremor_college';
const COOKIE_PATH = '/api/college';
const SESSION_HOURS = 4;

// ---------- signed session token ----------

// Same secret rule as security.js: a dev fallback locally, a real secret in production.
function sessionKey() {
  const secret = process.env.JWT_SECRET || (isProd ? '' : 'dev-only-secret-change-me');
  if (isProd && secret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long in production.');
  }
  return crypto.createHmac('sha256', secret).update('tremor:college-session:v1').digest();
}

export function signSession(account) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { typ: 'college', sub: account.id, ver: account.token_version, iat: now, exp: now + SESSION_HOURS * 3600 };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionKey()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function readSession(token) {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', sessionKey()).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || payload.typ !== 'college' || !Number.isInteger(payload.sub)) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: isProd,
    path: COOKIE_PATH
    // no maxAge: the browser forgets it when closed
  };
}

export function setSessionCookie(res, account) {
  res.cookie(COOKIE, signSession(account), cookieOptions());
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE, cookieOptions());
}

// ---------- account lookup ----------

const ACCOUNT_SQL = `
  SELECT a.id, a.role, a.name, a.email, a.password_hash, a.token_version,
         c.id AS college_id, c.name AS college_name, c.city AS college_city, c.cc_code AS college_cc_code,
         c.temp_code AS college_temp_code
    FROM college_accounts a
    JOIN colleges c ON c.id = a.college_id`;

export function findAccountByEmail(email) {
  return one(`${ACCOUNT_SQL} WHERE lower(a.email) = $1`, [email]);
}

/** Returns the account for a valid session cookie, or null. */
export async function sessionAccount(req) {
  const payload = readSession(req.cookies?.[COOKIE]);
  if (!payload) return null;
  const acc = await one(`${ACCOUNT_SQL} WHERE a.id = $1`, [payload.sub]);
  if (!acc || Number(acc.token_version) !== payload.ver) return null;
  return acc;
}

export function publicAccount(acc) {
  return {
    account: { id: acc.id, role: acc.role, name: acc.name, email: acc.email },
    college: { id: acc.college_id, name: acc.college_name, city: acc.college_city, cc_code: acc.college_cc_code, temp_code: acc.college_temp_code }
  };
}

/** Middleware for every CL / ACL route. Sets req.account and req.college. */
export async function requireCollege(req, res, next) {
  try {
    const acc = await sessionAccount(req);
    if (!acc) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Please sign in again.' });
    }
    const { account, college } = publicAccount(acc);
    req.account = account;
    req.college = college;
    return next();
  } catch (err) {
    return next(err);
  }
}

/** Ends every open session of this account (sign-out, password reset). */
export function revokeSessions(accountId) {
  return exec(`UPDATE college_accounts SET token_version = token_version + 1 WHERE id = $1`, [accountId]);
}

// ---------- password checks ----------

let dummyHash = null;
/** Compares even when the email doesn't exist, so timing doesn't leak which emails are real. */
export async function passwordMatches(password, hash) {
  if (!hash) {
    dummyHash ??= await bcrypt.hash('tremor-timing-dummy', 12);
    await bcrypt.compare(password, dummyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}

export function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

// ---------- lockout ----------

const WINDOW_MS = 15 * 60 * 1000;
const EMAIL_LIMIT = 5;
const IP_LIMIT = 30;
const byEmail = new Map();
const byIp = new Map();

function minutesLocked(map, key) {
  const entry = map.get(key);
  if (!entry || !entry.lockedUntil) return 0;
  const left = entry.lockedUntil - Date.now();
  if (left <= 0) {
    map.delete(key);
    return 0;
  }
  return Math.ceil(left / 60000);
}

function recordFailure(map, key, limit) {
  const now = Date.now();
  let entry = map.get(key);
  if (!entry || now - entry.start > WINDOW_MS) entry = { start: now, count: 0, lockedUntil: 0 };
  entry.count += 1;
  const justLocked = entry.count === limit;
  if (entry.count >= limit) entry.lockedUntil = now + WINDOW_MS;
  map.set(key, entry);
  return justLocked;
}

export const loginGuard = {
  /** Minutes until this email / IP may try again (0 = allowed). */
  lockedMinutes(email, ip) {
    return Math.max(minutesLocked(byEmail, email), minutesLocked(byIp, ip));
  },
  failed(email, ip) {
    return {
      emailLocked: recordFailure(byEmail, email, EMAIL_LIMIT),
      ipLocked: recordFailure(byIp, ip, IP_LIMIT)
    };
  },
  succeeded(email) {
    byEmail.delete(email);
  }
};

setInterval(() => {
  const now = Date.now();
  for (const map of [byEmail, byIp]) {
    for (const [key, e] of map) {
      if (now - e.start > WINDOW_MS && (!e.lockedUntil || e.lockedUntil < now)) map.delete(key);
    }
  }
}, 10 * 60 * 1000).unref();