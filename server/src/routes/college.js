// server/src/routes/college.js
// CL / ACL portal. Mounted at /api/college. Nothing here touches staff sessions.
//
// Sign-in (no session needed):
//   GET  /auth/me          current CL / ACL, or { account: null }
//   POST /auth/register    { role: "cl"|"acl", cc_code, college_name, name, email, phone, password }
//                          needs a CC code uploaded by the CP; each code allows one CL + one ACL
//   POST /auth/login       { email, password }
//   POST /auth/logout
//   POST /auth/forgot          { email }                  emails a 6-digit code (same answer whether or not the email is registered)
//   POST /auth/forgot/verify   { email, code }            checks the code
//   POST /auth/forgot/reset    { email, code, password }  sets the new password, ends old sessions, signs in
//
// Portal (CL or ACL of a college; both have the same access):
//   GET    /overview                              counts + every event with this college's count
//   GET    /students                              this college's students and their events
//   POST   /students                              add  (multipart form) full_name, phone, email,
//                                                 department, year, age + files "aadhaar" and "college_id"
//   PUT    /students/:id                          edit (same fields; attach a file only to replace it)
//   GET    /students/:id/docs/:kind               view the student's aadhaar / college_id file
//   DELETE /students/:id
//   POST   /students/:id/registrations            { event_id }
//   DELETE /students/:id/registrations/:eventId
//   POST   /registrations/bulk                    { event_id, student_ids: [..] }
//                                                 (the three registration routes are refused while staff
//                                                 have closed college event registrations: signupMode.js)
//   GET    /export.xlsx                           this college's Excel file

import crypto from 'node:crypto';
import express from 'express';
import { one, many, exec, pool, ACCOUNT_ROLES } from '../db.js';
import {
  httpError, wrap, exposeErrors, intId, refId, cleanEmail, cleanParticipant, text
} from '../contingentShared.js';
import {
  requireCollege, sessionAccount, publicAccount, findAccountByEmail, passwordMatches, hashPassword,
  setSessionCookie, clearSessionCookie, revokeSessions, loginGuard
} from '../collegeSession.js';
import { write, alert } from '../tracking.js';
import { collegeRegistered, passwordResetCode, mailEnabled } from '../mailer.js';
import { isProd } from '../security.js';
import { sendRegistrationsExcel } from '../exportRegistrations.js';
import { getSignupMode, nextTempCode, collegeRegsOpen, getRequiredDocs, closedCategories, FORM_CATEGORY, googleFormsOn } from '../signupMode.js';
import { labelOf, CATEGORY_ORDER, EVENT_ORDER } from '../festEvents.js';
import { teamSize } from '../teamSize.js';
import { capUsage, withinCaps } from '../caps.js';
import { docUpload, uploadedDocs, removeUploaded, removeDoc, docKind, sendDoc, DOC_KINDS, DOC_COLUMNS_SQL } from '../studentDocs.js';

const router = express.Router();

// Responses here contain personal data: never cache them.
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// ---------------- sign-in ----------------

router.get(
  '/auth/me',
  wrap(async (req, res) => {
    const acc = await sessionAccount(req);
    if (!acc) {
      if (req.cookies?.tremor_college) clearSessionCookie(res);
      return res.json({ account: null });
    }
    res.json({ ...publicAccount(acc), mode: await getSignupMode() });
  })
);

// Public: tells the sign-in page whether to ask for a CC code ("classic") or not ("temporary").
router.get(
  '/auth/mode',
  wrap(async (req, res) => {
    res.json({ mode: await getSignupMode() });
  })
);

router.post(
  '/auth/login',
  wrap(async (req, res) => {
    const ip = req.ip || 'unknown';
    const rawEmail = String(req.body?.email ?? '');
    const password = String(req.body?.password ?? '');
    if (!rawEmail.trim() || !password || password.length > 128 || rawEmail.length > 254) {
      throw httpError(400, 'Enter your email and password.');
    }
    let email;
    try {
      email = cleanEmail(rawEmail, { required: true });
    } catch {
      throw httpError(401, 'Invalid email or password.');
    }

    const wait = loginGuard.lockedMinutes(email, ip);
    if (wait) {
      write({ req, status: 429, event: 'login_blocked', target: `college:${email}` });
      throw httpError(429, `Too many wrong attempts. Try again in ${wait} minute${wait === 1 ? '' : 's'}.`);
    }

    const acc = await findAccountByEmail(email);
    const ok = await passwordMatches(password, acc?.password_hash);
    if (!acc || !ok) {
      const { emailLocked, ipLocked } = loginGuard.failed(email, ip);
      // "login_failed" / "login_blocked" are the names your Analytics tab already counts
      write({ req, status: 401, event: 'login_failed', target: `college:${email}` });
      if (emailLocked) alert('College login locked after 5 wrong passwords', ip, email);
      if (ipLocked) alert('College login: 30 failed attempts from one IP', ip, email);
      throw httpError(401, 'Invalid email or password.');
    }

    loginGuard.succeeded(email);
    await exec(`UPDATE college_accounts SET last_login_at = now() WHERE id = $1`, [acc.id]);
    setSessionCookie(res, acc);
    req.account = { id: acc.id, role: acc.role }; // so the activity log shows college_cl / college_acl
    write({ req, event: 'login_success', target: `${acc.role}:${acc.college_name}` });
    res.json(publicAccount(acc));
  })
);

// ---- temporary mode: no CC code is asked; the college gets the next temporary code in order ----
// Temporary codes (TC-01, TC-02 ...) are their own series in colleges.temp_code. They never touch the
// CC code list (cc_codes) or colleges.cc_code, so the normal (CC code) login is not disturbed.
// The college is found by its name. If the other leader (CL or ACL) of the same college has already
// registered, this person joins that college and sees the same temporary code. A third login is refused.
async function registerTemporary(req, res, role) {
  const collegeName = text(req.body?.college_name, 150).toUpperCase();
  if (collegeName.length < 3) throw httpError(400, 'Enter your college name.');
  const email = cleanEmail(req.body?.email, { required: true });
  const phone = cleanPhone(req.body?.phone);
  const fullName = cleanName(req.body?.name);
  const password = String(req.body?.password ?? '');
  if (password.length < 8 || password.length > 128) throw httpError(400, 'Password must be 8 to 128 characters.');
  if (await one(`SELECT id FROM users WHERE lower(email) = $1`, [email]) ||
      await one(`SELECT id FROM college_accounts WHERE lower(email) = $1`, [email])) {
    throw httpError(409, 'This email is already registered. Sign in instead.');
  }
  const hash = await hashPassword(password);

  const client = await pool.connect();
  let accountId;
  try {
    await client.query('BEGIN');
    await client.query(`SELECT pg_advisory_xact_lock(740211)`); // one registration at a time
    const all = (await client.query(`SELECT id, name, cc_code, temp_code FROM colleges`)).rows;
    let college = all.find((c) => norm(c.name) === norm(collegeName));
    if (!college) {
      const code = await nextTempCode(client);
      college = (await client.query(
        `INSERT INTO colleges (temp_code, name) VALUES ($1, $2) RETURNING id, name, cc_code, temp_code`, [code, collegeName]
      )).rows[0];
    } else if (!college.cc_code && !college.temp_code) {
      const code = await nextTempCode(client);
      await client.query(`UPDATE colleges SET temp_code = $1 WHERE id = $2`, [code, college.id]);
    }
    const taken = (await client.query(`SELECT role FROM college_accounts WHERE college_id = $1`, [college.id])).rows;
    if (taken.length >= 2) throw httpError(409, 'This college already has a CL and an ACL. Contact Team Tremor if this is a mistake.');
    if (taken.some((t) => t.role === role)) {
      throw httpError(409, `A ${role.toUpperCase()} has already registered for this college.${role === 'cl' ? ' Register as ACL instead.' : ' Register as CL instead.'}`);
    }
    const ins = await client.query(
      `INSERT INTO college_accounts (college_id, role, name, email, phone, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [college.id, role, fullName, email, phone, hash]
    );
    accountId = ins.rows[0].id;
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const acc = await findAccountByEmail(email);
  setSessionCookie(res, acc);
  req.account = { id: accountId, role };
  // A college that already had a real CC code (from normal login) keeps showing that one
  const shown = acc.college_cc_code || acc.college_temp_code;
  write({ req, status: 201, event: 'register_success', target: `${role}:${acc.college_name} (${shown})` });
  res.status(201).json({ ...publicAccount(acc), mode: 'temporary', congratulations: true });
  collegeRegistered(req, {
    role, name: acc.name, email: acc.email, college_name: acc.college_name, cc_code: shown,
    code_label: acc.college_cc_code ? 'Your CC code' : 'Your temporary code'
  });
}

// ---- registration with a CC code ----
// An unknown code gets its own message so real users know to re-check it; the college name of an
// existing code is never shown to anyone who doesn't already know it.
const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// CL / ACL phone number: required, digits only (spaces and dashes are removed), optional + at the start.
// CL / ACL full name: required, 2 to 100 characters.
// Names and college names are saved in capitals; email, phone and password exactly as typed
function cleanName(v) {
  const name = text(v, 100);
  if (name.length < 2) throw httpError(400, 'Enter your full name.');
  return name.toUpperCase();
}

function cleanPhone(v) {
  const phone = text(v, 20).replace(/[\s-]/g, '');
  if (!/^\+?[0-9]{10,15}$/.test(phone)) throw httpError(400, 'Enter a valid phone number (10 to 15 digits, optional + at the start).');
  return phone;
}

router.post(
  '/auth/register',
  wrap(async (req, res) => {
    const role = String(req.body?.role || '').toLowerCase();
    if (!ACCOUNT_ROLES.includes(role)) throw httpError(400, 'Choose CL or ACL.');
    if ((await getSignupMode()) === 'temporary') return registerTemporary(req, res, role);
    const code = text(req.body?.cc_code, 12).toUpperCase().replace(/\s+/g, '');
    if (!code) throw httpError(400, 'Enter your CC code.');
    const collegeName = text(req.body?.college_name, 150).toUpperCase();
    if (collegeName.length < 3) throw httpError(400, 'Enter your college name.');
    const email = cleanEmail(req.body?.email, { required: true });
    const phone = cleanPhone(req.body?.phone);
    const fullName = cleanName(req.body?.name);
    const password = String(req.body?.password ?? '');
    if (password.length < 8 || password.length > 128) throw httpError(400, 'Password must be 8 to 128 characters.');

    const known = await one(`SELECT code FROM cc_codes WHERE code = $1`, [code]);
    if (!known) {
      write({ req, status: 400, event: 'register_failed', target: 'college:bad-cc-code' });
      throw httpError(400, 'This CC code is not valid. Check it with Team Tremor.');
    }
    if (await one(`SELECT id FROM users WHERE lower(email) = $1`, [email]) ||
        await one(`SELECT id FROM college_accounts WHERE lower(email) = $1`, [email])) {
      throw httpError(409, 'This email is already registered. Sign in instead.');
    }
    const hash = await hashPassword(password);

    // One transaction, and the code row is locked, so two people can't take the last place together.
    const client = await pool.connect();
    let accountId;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT code FROM cc_codes WHERE code = $1 FOR UPDATE`, [code]);
      let college = (await client.query(`SELECT id, name FROM colleges WHERE upper(cc_code) = $1`, [code])).rows[0];
      if (!college) {
        const sameName = (await client.query(`SELECT id, name, cc_code FROM colleges WHERE lower(name) = lower($1)`, [collegeName])).rows[0];
        if (sameName?.cc_code) throw httpError(409, 'A college with this name is already registered with another CC code. Contact Team Tremor.');
        if (sameName) {
          // Signed up during temporary login (temporary code only): it now gets its real CC code
          await client.query(`UPDATE colleges SET cc_code = $1 WHERE id = $2`, [code, sameName.id]);
          college = sameName;
        } else {
          college = (await client.query(
            `INSERT INTO colleges (cc_code, name) VALUES ($1, $2) RETURNING id, name`, [code, collegeName]
          )).rows[0];
        }
      } else if (norm(college.name) !== norm(collegeName)) {
        throw httpError(400, 'The college name does not match the one this CC code was registered with.');
      }
      const taken = (await client.query(`SELECT role FROM college_accounts WHERE college_id = $1`, [college.id])).rows;
      if (taken.length >= 2) throw httpError(409, 'This CC code already has two logins (CL and ACL). No more can be added.');
      if (taken.some((t) => t.role === role)) {
        throw httpError(409, `A ${role.toUpperCase()} has already registered with this CC code.${role === 'cl' ? ' Register as ACL instead.' : ' Register as CL instead.'}`);
      }
      const ins = await client.query(
        `INSERT INTO college_accounts (college_id, role, name, email, phone, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [college.id, role, fullName, email, phone, hash]
      );
      accountId = ins.rows[0].id;
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    const acc = await findAccountByEmail(email);
    setSessionCookie(res, acc); // signed in straight away; the portal is the same one as before
    req.account = { id: accountId, role };
    write({ req, status: 201, event: 'register_success', target: `${role}:${acc.college_name}` });
    res.status(201).json(publicAccount(acc));
    // Confirmation email to the new CL / ACL (sent in the background; see mailer.js)
    collegeRegistered(req, { role, name: acc.name, email: acc.email, college_name: acc.college_name, cc_code: acc.college_cc_code });
  })
);

router.post(
  '/auth/logout',
  wrap(async (req, res) => {
    const acc = await sessionAccount(req);
    if (acc) {
      await revokeSessions(acc.id); // ends this session everywhere, not just this browser
      req.account = { id: acc.id, role: acc.role };
      write({ req, event: 'logout', target: `${acc.role}:${acc.college_name}` });
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  })
);

// ---------------- forgot password ----------------
// The CL / ACL types their registered email; a 6-digit code is emailed (mailer.js, "password_reset");
// they type the code, then a new password. Every request is a row in password_resets (dashboard tab
// "Password resets"). Only a hash of the code is stored. A code works for RESET_MINUTES, once, and
// RESET_TRIES wrong codes cancel it. Each email can ask for RESET_PER_WINDOW codes per 15 minutes
// (each IP is limited too, in index.js).
const RESET_MINUTES = 15;
const RESET_TRIES = 5;
const RESET_PER_WINDOW = 3;
const codeHash = (email, code) => crypto.createHash('sha256').update(`${email}|${code}`).digest('hex');
const sameHash = (a, b) => a && b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function resetEmail(raw) {
  try {
    return cleanEmail(raw, { required: true });
  } catch {
    throw httpError(400, 'Enter the email address you registered with.');
  }
}

/** The newest code for this email, checked. Wrong codes are counted. Returns the reset row. */
async function checkResetCode(req, email, rawCode) {
  const code = String(rawCode ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) throw httpError(400, 'Enter the 6-digit code from the email.');
  const row = await one(
    `SELECT id, account_id, code_hash, attempts, expires_at < now() AS expired
       FROM password_resets
      WHERE lower(email) = $1 AND status = 'pending' AND account_id IS NOT NULL
      ORDER BY created_at DESC LIMIT 1`,
    [email]
  );
  if (!row || row.expired) throw httpError(400, 'This code has expired or was already used. Ask for a new code.');
  if (!sameHash(row.code_hash, codeHash(email, code))) {
    const tries = row.attempts + 1;
    const locked = tries >= RESET_TRIES;
    await exec(`UPDATE password_resets SET attempts = $2, status = $3 WHERE id = $1`, [row.id, tries, locked ? 'locked' : 'pending']);
    write({ req, status: 400, event: 'password_reset_failed', target: `college:${email}` });
    if (locked) {
      alert('Password reset code cancelled after 5 wrong tries', req.ip, email);
      throw httpError(400, 'Too many wrong codes. This code no longer works. Ask for a new code.');
    }
    const left = RESET_TRIES - tries;
    throw httpError(400, `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
  }
  return row;
}

router.post(
  '/auth/forgot',
  wrap(async (req, res) => {
    const email = resetEmail(req.body?.email);
    const recent = await one(
      `SELECT count(*)::int AS n FROM password_resets WHERE lower(email) = $1 AND created_at > now() - interval '15 minutes'`,
      [email]
    );
    if (recent.n >= RESET_PER_WINDOW) {
      write({ req, status: 429, event: 'password_reset_blocked', target: `college:${email}` });
      throw httpError(429, 'You asked for several codes already. Use the newest code we sent, or try again in 15 minutes.');
    }

    const acc = await findAccountByEmail(email);
    if (!acc) {
      // Saved for the dashboard, but the answer is the same, so nobody can find out which emails are registered
      await exec(
        `INSERT INTO password_resets (account_id, email, expires_at, status, ip) VALUES (NULL, $1, now(), 'no_account', $2)`,
        [email, req.ip || null]
      );
      write({ req, event: 'password_reset_requested', target: `college:${email} (not registered)` });
      return res.json({ ok: true, minutes: RESET_MINUTES });
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await exec(`UPDATE password_resets SET status = 'replaced' WHERE account_id = $1 AND status = 'pending'`, [acc.id]);
    await exec(
      `INSERT INTO password_resets (account_id, email, code_hash, expires_at, ip)
       VALUES ($1, $2, $3, now() + make_interval(mins => $4), $5)`,
      [acc.id, email, codeHash(email, code), RESET_MINUTES, req.ip || null]
    );
    req.account = { id: acc.id, role: acc.role };
    write({ req, event: 'password_reset_requested', target: `${acc.role}:${acc.college_name}` });
    passwordResetCode(req, { email: acc.email, name: acc.name, code, minutes: RESET_MINUTES });
    // On a test server with no email set up, the code is printed here so the flow can still be tried
    if (!mailEnabled && !isProd) console.log(`Password reset code for ${email}: ${code}`);
    res.json({ ok: true, minutes: RESET_MINUTES });
  })
);

router.post(
  '/auth/forgot/verify',
  wrap(async (req, res) => {
    const email = resetEmail(req.body?.email);
    await checkResetCode(req, email, req.body?.code);
    res.json({ ok: true });
  })
);

router.post(
  '/auth/forgot/reset',
  wrap(async (req, res) => {
    const email = resetEmail(req.body?.email);
    const password = String(req.body?.password ?? '');
    if (password.length < 8 || password.length > 128) throw httpError(400, 'Password must be 8 to 128 characters.');
    const row = await checkResetCode(req, email, req.body?.code);
    // Used once: if two tries arrive together, only one gets through
    const claimed = await one(
      `UPDATE password_resets SET status = 'done', used_at = now() WHERE id = $1 AND status = 'pending' RETURNING id`,
      [row.id]
    );
    if (!claimed) throw httpError(400, 'This code has expired or was already used. Ask for a new code.');
    await exec(`UPDATE college_accounts SET password_hash = $1 WHERE id = $2`, [await hashPassword(password), row.account_id]);
    await revokeSessions(row.account_id); // signs out every device that had the old password
    loginGuard.succeeded(email);           // clears a lockout from wrong passwords

    const acc = await findAccountByEmail(email);
    await exec(`UPDATE college_accounts SET last_login_at = now() WHERE id = $1`, [acc.id]);
    setSessionCookie(res, acc);
    req.account = { id: acc.id, role: acc.role };
    write({ req, event: 'password_reset_done', target: `${acc.role}:${acc.college_name}` });
    res.json(publicAccount(acc));
  })
);

// ---------------- portal (signed-in CL / ACL only) ----------------

router.use(requireCollege);

// Temporary mode: the portal (students, events, documents, Excel) is paused. Nothing is deleted;
// it comes back as soon as staff switch back to "classic".
router.use(
  wrap(async (req, res, next) => {
    if ((await getSignupMode()) === 'temporary') {
      throw httpError(423, 'The contingent portal is paused for now. Your registration and CC code are saved.');
    }
    next();
  })
);

async function ownStudent(req) {
  const id = intId(req.params.id, 'student');
  const row = await one(
    `SELECT id, full_name FROM participants WHERE id = $1 AND college_id = $2`,
    [id, req.college.id]
  );
  if (!row) throw httpError(404, 'Student not found.');
  return row;
}

// Staff can close all event registrations by colleges at once (Contingent tab in the dashboard)
async function assertRegsOpen() {
  if (!(await collegeRegsOpen())) {
    throw httpError(409, 'Event registrations are closed right now. Team Tremor will let you know when they open again.');
  }
}

async function openEvent(eventIdRaw) {
  await assertRegsOpen();
  const eventId = refId(eventIdRaw, 'event');
  const event = await one(`SELECT id, name, status, category, slug FROM events WHERE id = $1`, [eventId]);
  if (!event) throw httpError(404, 'Event not found.');
  if (!event.slug) throw httpError(409, `${event.name} is no longer part of the fest.`); // taken off the Events page
  if (event.status !== 'open') throw httpError(409, `Registrations for ${event.name} are not open.`);
  if ((await closedCategories()).has(event.category)) {
    throw httpError(409, `Registrations for ${labelOf(event.category)} events are closed right now.`);
  }
  return event;
}

// The events ticked in the add-student form: "3,7,12" (multipart) or [3, 7, 12]. Each must be open.
async function chosenEvents(raw) {
  const list = Array.isArray(raw) ? raw : String(raw ?? '').split(',');
  const ids = [...new Set(list.map((v) => String(v).trim()).filter(Boolean))];
  if (ids.length > 30) throw httpError(400, 'Choose at most 30 events.');
  const events = [];
  for (const id of ids) events.push(await openEvent(id));
  return events;
}

router.get(
  '/overview',
  wrap(async (req, res) => {
    const totals = await one(
      `SELECT
         (SELECT count(*)::int FROM participants WHERE college_id = $1) AS students,
         (SELECT count(*)::int
            FROM participant_registrations r JOIN participants p ON p.id = r.participant_id
           WHERE p.college_id = $1) AS registrations,
         (SELECT count(DISTINCT r.participant_id)::int
            FROM participant_registrations r JOIN participants p ON p.id = r.participant_id
           WHERE p.college_id = $1) AS students_in_events,
         (SELECT count(DISTINCT r.event_id)::int
            FROM participant_registrations r JOIN participants p ON p.id = r.participant_id
            JOIN events e ON e.id = r.event_id AND e.slug IS NOT NULL
           WHERE p.college_id = $1) AS events_entered`,
      [req.college.id]
    );
    // Only the events on the Events page. An older event (taken off it) still shows on a student who is in it.
    const events = await many(
      `SELECT events.id, events.name, events.category, events.tier, events.event_date, events.status, events.form_url, events.facts_json,
              count(p.id)::int AS registered
         FROM events
         LEFT JOIN participant_registrations r ON r.event_id = events.id
         LEFT JOIN participants p ON p.id = r.participant_id AND p.college_id = $1
        WHERE events.slug IS NOT NULL AND events.category = ANY($2::text[])
        GROUP BY events.id
        ORDER BY ${EVENT_ORDER}`,
      [req.college.id, CATEGORY_ORDER]
    );
    // A category staff have closed (e.g. only Cultural) shows its events as closed here too
    const closed = await closedCategories();
    // Online round: while Google Forms are on, the open Cultural events come with the link to their form.
    // The forms follow their own switch, so they stay when the category is closed above.
    const formsOn = await googleFormsOn();
    const caps = await capUsage();
    for (const e of events) {
      const cap = caps.get(String(e.id));
      e.full = Boolean(cap?.full); // no new entries: every spot of its cap is taken (caps.js)
      e.spots = cap ? { max: cap.max, left: cap.left, unit: cap.unit } : null;
      let facts = [];
      try { facts = JSON.parse(e.facts_json || '[]'); } catch { /* no facts */ }
      e.size = teamSize(Array.isArray(facts) ? facts.map(String) : []);
      delete e.facts_json;
      if (!(formsOn && e.category === FORM_CATEGORY && e.status === 'open')) e.form_url = null;
      if (closed.has(e.category)) e.status = 'closed';
    }
    res.json({
      ...publicAccountFromReq(req),
      totals,
      events,
      event_registrations_open: await collegeRegsOpen(),
      required_docs: await getRequiredDocs() // which uploads the add-student form must show
    });
  })
);

function publicAccountFromReq(req) {
  return { account: req.account, college: req.college };
}

router.get(
  '/students',
  wrap(async (req, res) => {
    const rows = await many(
      `SELECT p.id, p.full_name, p.phone, p.email, p.department, p.year, p.age, p.created_at,
              ${DOC_COLUMNS_SQL},
              COALESCE(
                json_agg(
                  json_build_object('event_id', r.event_id, 'event_name', e.name, 'team', r.team)
                  ORDER BY e.name
                ) FILTER (WHERE r.id IS NOT NULL),
                '[]'
              ) AS registrations
         FROM participants p
         LEFT JOIN participant_registrations r ON r.participant_id = p.id
         LEFT JOIN events e ON e.id = r.event_id
        WHERE p.college_id = $1
        GROUP BY p.id
        ORDER BY p.full_name`,
      [req.college.id]
    );
    res.json(rows);
  })
);

async function assertPhoneFree(collegeId, phone, exceptId = null) {
  if (!phone) return;
  const dup = await one(
    `SELECT id FROM participants WHERE college_id = $1 AND phone = $2 AND ($3::int IS NULL OR id <> $3::int)`,
    [collegeId, phone, exceptId]
  );
  if (dup) throw httpError(409, 'A student with this phone number is already in your list.');
}

router.post(
  '/students',
  docUpload,
  wrap(async (req, res) => {
    try {
      const d = cleanParticipant(req.body);
      const docs = uploadedDocs(req, { required: await getRequiredDocs() }); // as switched on by staff
      await assertPhoneFree(req.college.id, d.phone);
      // The events ticked in the form are checked first, so nothing is saved if one is not open
      const events = await chosenEvents(req.body?.event_ids);
      // The student and their events are saved together, or not at all if an event is full
      let row;
      await withinCaps(events.map((e) => e.id), async (client) => {
        if (!events.length) return;
        await client.query(
          `INSERT INTO participant_registrations (participant_id, event_id, added_by)
           SELECT $1, eid, $3 FROM unnest($2::int[]) AS eid
           ON CONFLICT (participant_id, event_id) DO NOTHING`,
          [row.id, events.map((e) => e.id), req.account.id]
        );
      }, async (client) => {
        row = (await client.query(
          `INSERT INTO participants
             (college_id, full_name, phone, email, department, year, age, added_by, aadhaar_file, college_id_file)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id`,
          [req.college.id, d.full_name, d.phone, d.email, d.department, d.year, d.age, req.account.id,
            docs.aadhaar, docs.college_id]
        )).rows[0];
      });
      res.status(201).json({ id: row.id, events: events.map((e) => e.name) });
    } catch (err) {
      removeUploaded(req); // never keep files for a student that was not saved
      throw err;
    }
  })
);

router.put(
  '/students/:id',
  docUpload,
  wrap(async (req, res) => {
    try {
      const student = await ownStudent(req);
      const d = cleanParticipant(req.body);
      const docs = uploadedDocs(req);
      await assertPhoneFree(req.college.id, d.phone, student.id);
      const old = await one(
        `SELECT aadhaar_file, college_id_file FROM participants WHERE id = $1 AND college_id = $2`,
        [student.id, req.college.id]
      );
      await exec(
        `UPDATE participants
            SET full_name = $1, phone = $2, email = $3, department = $4, year = $5, age = $6,
                aadhaar_file = COALESCE($9, aadhaar_file),
                college_id_file = COALESCE($10, college_id_file),
                updated_at = now()
          WHERE id = $7 AND college_id = $8`,
        [d.full_name, d.phone, d.email, d.department, d.year, d.age, student.id, req.college.id,
          docs.aadhaar || null, docs.college_id || null]
      );
      // Remove the files that were replaced
      if (docs.aadhaar) removeDoc(old?.aadhaar_file);
      if (docs.college_id) removeDoc(old?.college_id_file);
      res.json({ ok: true });
    } catch (err) {
      removeUploaded(req);
      throw err;
    }
  })
);

router.get(
  '/students/:id/docs/:kind',
  wrap(async (req, res) => {
    const kind = docKind(req.params.kind);
    const student = await ownStudent(req);
    const row = await one(
      `SELECT ${DOC_KINDS[kind].column} AS file FROM participants WHERE id = $1 AND college_id = $2`,
      [student.id, req.college.id]
    );
    write({ req, event: 'doc_view', target: `${kind}: student ${student.id}` });
    sendDoc(res, row?.file, `${student.full_name}-${kind}`);
  })
);

router.delete(
  '/students/:id',
  wrap(async (req, res) => {
    const student = await ownStudent(req);
    const gone = await one(
      `DELETE FROM participants WHERE id = $1 AND college_id = $2 RETURNING aadhaar_file, college_id_file`,
      [student.id, req.college.id]
    );
    removeDoc(gone?.aadhaar_file);
    removeDoc(gone?.college_id_file);
    res.json({ ok: true });
  })
);

router.post(
  '/students/:id/registrations',
  wrap(async (req, res) => {
    const student = await ownStudent(req);
    const event = await openEvent(req.body?.event_id);
    const row = await withinCaps([event.id], async (client) => (await client.query(
      `INSERT INTO participant_registrations (participant_id, event_id, added_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (participant_id, event_id) DO NOTHING
       RETURNING id`,
      [student.id, event.id, req.account.id]
    )).rows[0]);
    if (!row) throw httpError(409, `${student.full_name} is already registered for ${event.name}.`);
    res.status(201).json({ id: row.id });
  })
);

router.delete(
  '/students/:id/registrations/:eventId',
  wrap(async (req, res) => {
    await assertRegsOpen();
    const student = await ownStudent(req);
    const eventId = refId(req.params.eventId, 'event');
    const event = await one(`SELECT name, status FROM events WHERE id = $1`, [eventId]);
    if (event && event.status === 'closed') {
      throw httpError(409, `${event.name} is closed. Contact the organising committee to make changes.`);
    }
    await exec(
      `DELETE FROM participant_registrations WHERE participant_id = $1 AND event_id = $2`,
      [student.id, eventId]
    );
    res.json({ ok: true });
  })
);

// ---------------- teams ----------------
// A team is the students of this college with the same team number in one event. Any size, as many teams as
// they like: the size in the rules is shown in the portal as a guide only.
// Saving a team sets exactly who is in it: new students are registered for the event, and anyone left out is
// taken out of the event. A student is in one team per event, so picking them here moves them.
router.put(
  '/teams',
  wrap(async (req, res) => {
    const raw = Array.isArray(req.body?.student_ids) ? req.body.student_ids : [];
    const ids = [...new Set(raw.map((v) => intId(v, 'student')))];
    if (!ids.length) throw httpError(400, 'Pick at least one student for the team.');
    if (ids.length > 500) throw httpError(400, 'Pick at most 500 students at a time.');
    const wanted = req.body?.team ? intId(req.body.team, 'team') : null; // empty = a new team
    const event = await openEvent(req.body?.event_id);

    const team = await withinCaps([event.id], async (client) => {
      const owned = (await client.query(
        'SELECT count(*)::int AS n FROM participants WHERE college_id = $1 AND id = ANY($2::int[])', [req.college.id, ids]
      )).rows[0].n;
      if (owned !== ids.length) throw httpError(404, 'Some of these students are not in your list any more. Reload the page.');
      const { last, found } = (await client.query(
        `SELECT COALESCE(max(r.team), 0)::int AS last, COALESCE(bool_or(r.team = $3), false) AS found
           FROM participant_registrations r JOIN participants p ON p.id = r.participant_id
          WHERE p.college_id = $1 AND r.event_id = $2`,
        [req.college.id, event.id, wanted]
      )).rows[0];
      if (wanted && !found) throw httpError(404, 'That team is not there any more. Reload the page.');
      const number = wanted || last + 1;
      await client.query(
        `DELETE FROM participant_registrations r USING participants p
          WHERE p.id = r.participant_id AND p.college_id = $1 AND r.event_id = $2 AND r.team = $3
            AND NOT (r.participant_id = ANY($4::int[]))`,
        [req.college.id, event.id, number, ids]
      );
      await client.query(
        `INSERT INTO participant_registrations (participant_id, event_id, added_by, team)
         SELECT pid, $2, $3, $4 FROM unnest($1::int[]) AS pid
         ON CONFLICT (participant_id, event_id) DO UPDATE SET team = EXCLUDED.team`,
        [ids, event.id, req.account.id, number]
      );
      return number;
    }, (client) =>
      // One change at a time per college, so CL and ACL never get the same new team number
      client.query('SELECT id FROM colleges WHERE id = $1 FOR UPDATE', [req.college.id]));
    res.json({ event: event.name, team, students: ids.length });
  })
);

// Takes the whole team out of the event. The students stay in the college's list.
router.delete(
  '/teams/:eventId/:team',
  wrap(async (req, res) => {
    const event = await openEvent(req.params.eventId);
    const team = intId(req.params.team, 'team');
    const r = await exec(
      `DELETE FROM participant_registrations r USING participants p
        WHERE p.id = r.participant_id AND p.college_id = $1 AND r.event_id = $2 AND r.team = $3`,
      [req.college.id, event.id, team]
    );
    if (!r.rowCount) throw httpError(404, 'That team is not there any more. Reload the page.');
    res.json({ ok: true });
  })
);

router.post(
  '/registrations/bulk',
  wrap(async (req, res) => {
    const raw = Array.isArray(req.body?.student_ids) ? req.body.student_ids : [];
    const ids = [...new Set(raw.map((v) => intId(v, 'student')))];
    if (!ids.length) throw httpError(400, 'Select at least one student.');
    if (ids.length > 500) throw httpError(400, 'Register at most 500 students at a time.');

    const event = await openEvent(req.body?.event_id);
    const owned = await one(
      `SELECT count(*)::int AS n FROM participants WHERE college_id = $1 AND id = ANY($2::int[])`,
      [req.college.id, ids]
    );
    if (owned.n !== ids.length) throw httpError(404, 'Some selected students are not in your list.');

    const added = await withinCaps([event.id], async (client) => (await client.query(
      `INSERT INTO participant_registrations (participant_id, event_id, added_by)
       SELECT pid, $2, $3 FROM unnest($1::int[]) AS pid
       ON CONFLICT (participant_id, event_id) DO NOTHING
       RETURNING id`,
      [ids, event.id, req.account.id]
    )).rows);
    res.status(201).json({ event: event.name, added: added.length, already_registered: ids.length - added.length });
  })
);

router.get(
  '/export.xlsx',
  wrap(async (req, res) => {
    await sendRegistrationsExcel(res, { collegeId: req.college.id, label: req.college.cc_code || req.college.name });
  })
);

router.use(exposeErrors);

export default router;