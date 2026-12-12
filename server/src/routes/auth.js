// Staff sign-in only (CP, and HOD / Manager / Member logins of each department). Used by the secret staff login page.
// College CL / ACL sign in through /api/college/auth (routes/college.js), a separate system.

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { one, STAFF_ROLES } from '../db.js';
import {
  startSession, endSession, staffFromRequest, revokeStaffSessions, isLocked, recordFailure, clearFailures
} from '../security.js';
import { write, alert } from '../tracking.js';
import { clean } from '../validate.js';
import { wrap } from '../contingentShared.js';

const router = Router();

const findByEmail = (email) =>
  one('SELECT id, name, email, role, level, password_hash, token_version FROM users WHERE email = $1', [email]);
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, level: u.level || null });
const isStaff = (u) => Boolean(u && STAFF_ROLES.includes(u.role));

// Checked when the email is unknown, so the response time doesn't reveal which emails exist
let dummyHash = null;

router.post('/login', wrap(async (req, res) => {
  const email = clean(req.body?.email, 254).toLowerCase();
  const password = String(req.body?.password ?? '').slice(0, 128);
  if (!email || !password) return res.status(400).json({ error: 'Enter your email and password.' });
  const key = `${req.ip}|${email}`;

  const lockedUntil = isLocked(key);
  if (lockedUntil) {
    const mins = Math.ceil((lockedUntil - Date.now()) / 60000);
    write({ req, status: 429, event: 'login_blocked', target: email });
    return res.status(429).json({ error: `Too many wrong attempts. Try again in ${mins} minute(s).` });
  }

  const user = await findByEmail(email);
  let ok = false;
  if (isStaff(user) && user.password_hash) {
    ok = await bcrypt.compare(password, user.password_hash);
  } else {
    dummyHash ??= await bcrypt.hash('tremor-timing-dummy', 12);
    await bcrypt.compare(password, dummyHash);
  }
  if (!ok) {
    const until = recordFailure(key);
    write({ req, status: 401, event: 'login_failed', target: email });
    if (until) alert('Account locked after 5 wrong passwords', req.ip, email);
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }

  clearFailures(key);
  startSession(res, user);
  write({ req, event: 'login_success', target: user.role });
  res.json({ user: publicUser(user) });
}));

router.get('/me', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const row = await staffFromRequest(req);
  if (!row) {
    if (req.cookies?.tremor_session) endSession(res);
    return res.json({ user: null });
  }
  res.json({ user: publicUser(row) });
}));

// Signs out on every device: older session tokens stop working at once
router.post('/logout', wrap(async (req, res) => {
  const row = await staffFromRequest(req);
  if (row) await revokeStaffSessions(row.id);
  write({ req, event: 'logout' });
  endSession(res);
  res.json({ ok: true });
}));

// Sent when the browser tab is closed (no CSRF header possible here; it only clears this browser's cookies)
router.post('/beacon-logout', (req, res) => {
  write({ req, event: 'exit_site' });
  endSession(res);
  res.json({ ok: true });
});

export default router;
