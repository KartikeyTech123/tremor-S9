// Staff sign-in only (CP, and HOD / Manager / Member logins of each department). Used by the secret staff login page.
// College CL / ACL sign in through /api/college/auth (routes/college.js), a separate system.
//
// Two steps (staffSecurity.js):
//   POST /login        { email, password }  -> { step: 'code', ticket }                      two-factor is set up
//                                           -> { step: 'setup', ticket, secret, otpauth }    first time: add it to the app
//   POST /login/code   { ticket, code }     -> { user }  the 6-digit code from Google Authenticator
//   POST /login/setup  { ticket, code }     -> { user }  the first code, which also turns two-factor on
// The ticket is a signed note that lasts TICKET_MINUTES; 5 wrong codes end it and lock the login for 15 minutes.
// Everything here sits behind the staff gate: untrusted browsers get 404 before reaching it.

import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { one, exec, STAFF_ROLES } from '../db.js';
import {
  startSession, endSession, staffFromRequest, revokeStaffSessions, isLocked, recordFailure, clearFailures,
  signTicket, readTicket, isProd
} from '../security.js';
import { checkTotp, newTotpSecret, otpauthUrl, groupSecret, sealSecret, openSecret } from '../staffSecurity.js';
import { write, alert } from '../tracking.js';
import { clean } from '../validate.js';
import { wrap } from '../contingentShared.js';

const router = Router();

const USER_COLUMNS = 'id, name, email, role, level, password_hash, token_version, totp_secret, totp_pending, totp_enabled, totp_last_step';
const findByEmail = (email) => one(`SELECT ${USER_COLUMNS} FROM users WHERE email = $1`, [email]);
const findById = (id) => one(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);

const TICKET_MINUTES = 10;

// Local testing only: STAFF_2FA=off in server/.env skips the Google Authenticator step, but only when
// NODE_ENV is not production, the server is not behind a proxy (TRUST_PROXY, as on the live server, where
// every visitor arrives from nginx on this same computer) AND the login comes from this same computer.
// The live site never skips it.
const SKIP_2FA = !isProd && process.env.TRUST_PROXY !== '1' && process.env.STAFF_2FA === 'off';
if (process.env.STAFF_2FA === 'off' && !SKIP_2FA) console.warn('STAFF_2FA=off ignored: not allowed in production or behind a proxy.');
const fromThisComputer = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket?.remoteAddress);
if (SKIP_2FA) console.warn('Staff two-factor: OFF for logins from this computer (STAFF_2FA=off, not production).');
const CODE_TRIES = 5;
// Ticket id -> wrong codes so far (CODE_TRIES = used up, also after a successful sign-in).
// Kept until the ticket itself has expired, so a used ticket can never work again.
const ticketTries = new Map();
const triesOf = (t) => ticketTries.get(t.jti)?.n || 0;
const setTries = (t, n) => ticketTries.set(t.jti, { n, until: t.exp * 1000 });
setInterval(() => {
  const now = Date.now();
  for (const [id, v] of ticketTries) if (v.until < now) ticketTries.delete(id);
}, 60 * 1000).unref();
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

  if (SKIP_2FA && fromThisComputer(req)) {
    clearFailures(key);
    startSession(res, user);
    write({ req, event: 'login_success', target: `${user.role} (local, two-factor skipped)`, user });
    return res.json({ user: publicUser(user) });
  }

  // Password right: now the second step. Not signed in yet.
  const ticket = signTicket({ sub: user.id, ver: Number(user.token_version) || 0, jti: crypto.randomUUID() }, TICKET_MINUTES);
  if (user.totp_enabled && user.totp_secret) {
    write({ req, event: 'login_password_ok', target: user.role, user });
    return res.json({ step: 'code', ticket });
  }
  // First time: a new secret to add to Google Authenticator (kept until the first code confirms it)
  const secret = newTotpSecret();
  await exec('UPDATE users SET totp_pending = $1 WHERE id = $2', [sealSecret(secret), user.id]);
  write({ req, event: 'login_2fa_setup_started', target: user.role, user });
  res.json({ step: 'setup', ticket, secret: groupSecret(secret), otpauth: otpauthUrl(secret, user.email) });
}));

/** The second step, shared by /login/code and /login/setup. */
async function secondStep(req, res, setup) {
  res.setHeader('Cache-Control', 'no-store');
  const t = readTicket(req.body?.ticket);
  if (!t || !Number.isSafeInteger(t.sub)) {
    return res.status(401).json({ error: 'This sign-in has timed out. Enter your email and password again.' });
  }
  const user = await findById(t.sub);
  if (!isStaff(user) || (Number(user.token_version) || 0) !== t.ver || triesOf(t) >= CODE_TRIES) {
    return res.status(401).json({ error: 'This sign-in has timed out. Enter your email and password again.' });
  }
  const key = `${req.ip}|${user.email}`;
  const lockedUntil = isLocked(key);
  if (lockedUntil) {
    const mins = Math.ceil((lockedUntil - Date.now()) / 60000);
    return res.status(429).json({ error: `Too many wrong attempts. Try again in ${mins} minute(s).` });
  }

  const secret = openSecret(setup ? user.totp_pending : user.totp_secret);
  if (!secret || setup === user.totp_enabled) {
    return res.status(401).json({ error: 'Two-factor sign-in needs to be set up again. Enter your email and password again.' });
  }
  const step = checkTotp(secret, req.body?.code, setup ? 0 : user.totp_last_step);
  if (!step) {
    const tries = triesOf(t) + 1;
    setTries(t, tries);
    const until = recordFailure(key);
    write({ req, status: 401, event: 'login_2fa_failed', target: user.email, user });
    if (until) alert('Staff login locked after 5 wrong two-factor codes', req.ip, user.email);
    if (tries >= CODE_TRIES) {
      return res.status(401).json({ error: 'Too many wrong codes. Enter your email and password again.' });
    }
    return res.status(401).json({ error: 'That code is not right. Check the time on your phone and use the newest code.' });
  }

  // Code right: the same code can't be used again (checked against totp_last_step)
  const saved = setup
    ? await exec(
      `UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_enabled = true, totp_last_step = $2
        WHERE id = $1 AND totp_pending = $3`,
      [user.id, step, user.totp_pending]
    )
    : await exec('UPDATE users SET totp_last_step = $2 WHERE id = $1 AND totp_last_step < $2', [user.id, step]);
  if (!saved.rowCount) {
    return res.status(401).json({ error: 'That code was already used. Wait for the next one.' });
  }
  setTries(t, CODE_TRIES); // a ticket signs in once
  clearFailures(key);
  startSession(res, user);
  write({ req, event: 'login_success', target: setup ? `${user.role} (two-factor turned on)` : user.role, user });
  res.json({ user: publicUser(user) });
}

router.post('/login/code', wrap((req, res) => secondStep(req, res, false)));
router.post('/login/setup', wrap((req, res) => secondStep(req, res, true)));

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
  write({ req, event: 'logout', user: row });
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
