// server/src/routes/contingentAdmin.js
// Staff side of the college system. Mounted at /api/staff/contingent, behind the
// STAFF login (your existing requireAuth / requireRole). CL / ACL can never reach it.
//
// CP and PR HOD:
//   GET  /overview                       totals, per-event counts, per-college counts
//   GET  /registrations                  every registration with student details
//                                        ?college_id= &event_id= &q= &page=
//   GET  /students                       every student with all their events, CC code order
//                                        ?college_id= &event_id= &category= &none=1 &q= &page=
//   GET  /colleges/:id/students          one college's students and their events
//   GET  /students/:id/docs/:kind        view a student's aadhaar / college_id file
// CP, PR HOD and Events HOD:
//   GET  /export.xlsx                    Excel of every college, or ?college_id= for one
//   GET  /cc-codes                       every CC code: unused / 1 of 2 / full, college, logins
// CP and PR HOD (sign-up switch):
//   GET  /signup-mode                    { mode: "classic" | "temporary" }
//   PUT  /signup-mode                    { mode }   classic = CC code + full portal,
//                                                   temporary = no CC code, next code in order, portal paused
//   GET  /signups.xlsx                   Excel: every college with its CC code, CL and ACL
//                                        ?kind=cc (normal login) or ?kind=temp (temporary login)
// CP only (CC codes):
//   POST   /cc-codes                     { codes: ["CC-01", ...] }  or  { text: "pasted list" }
//   DELETE /cc-codes/:code               only while no college has used it
// CP only (CL / ACL accounts):
//   POST   /colleges                     { cc_code, name, city }
//   PUT    /colleges/:id                 { cc_code, name, city }
//   DELETE /colleges/:id                 deletes its accounts, students and registrations
//   POST   /colleges/:id/accounts        { role: "cl"|"acl", name, email, password }
//   POST   /accounts/:id/reset-password  { password }  (signs them out everywhere)
//   DELETE /accounts/:id

import express from 'express';
import { one, many, exec, ACCOUNT_ROLES } from '../db.js';
import { requireAuth, requireRole } from '../security.js';
import { httpError, wrap, exposeErrors, intId, refId, text, cleanEmail } from '../contingentShared.js';
import { hashPassword, revokeSessions } from '../collegeSession.js';
import { write } from '../tracking.js';
import { collegeLoginCreated } from '../mailer.js';
import { sendRegistrationsExcel } from '../exportRegistrations.js';
import { EVENT_ORDER, CATEGORY_ORDER, labelOf } from '../festEvents.js';
import { getSignupMode, setSignupMode, MODES, collegeRegsOpen, setCollegeRegsOpen, getRequiredDocs, setRequiredDocs } from '../signupMode.js';
import { sendSignupsExcel } from '../exportSignups.js';
import { docKind, sendDoc, removeDoc, DOC_KINDS, DOC_COLUMNS_SQL } from '../studentDocs.js';

const router = express.Router();
const viewers = requireRole('cp', 'pr');
const exporters = requireRole('cp', 'pr', 'events');
const cpOnly = requireRole('cp');

router.use(requireAuth);
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// ---------- helpers ----------

// The CP types the password for every CL / ACL login (nothing is generated).
const MIN_PASSWORD = 8;
function checkPassword(raw) {
  const password = String(raw ?? '');
  if (password.length < MIN_PASSWORD || password.length > 128) {
    throw httpError(400, `Password must be ${MIN_PASSWORD} to 128 characters.`);
  }
  return password;
}

// CC code: letters, numbers and dashes, e.g. CC-07 (stored in capitals).
// codeOptional: a college from temporary login (temporary code only) can be edited without a CC code yet.
function cleanCollege(body = {}, { codeOptional = false } = {}) {
  const ccCode = text(body.cc_code, 12).toUpperCase().replace(/\s+/g, '');
  if (!ccCode && codeOptional) {
    const name = text(body.name, 150);
    if (name.length < 3) throw httpError(400, 'Enter the college name.');
    return { cc_code: null, name, city: text(body.city, 80) || null };
  }
  if (!/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(ccCode)) {
    throw httpError(400, 'Enter a CC code: letters, numbers and dashes only, up to 12 characters (e.g. CC-07).');
  }
  const name = text(body.name, 150);
  if (name.length < 3) throw httpError(400, 'Enter the college name.');
  return { cc_code: ccCode, name, city: text(body.city, 80) || null };
}

async function assertCcFree(ccCode, exceptId = null) {
  const dup = await one(
    `SELECT name FROM colleges WHERE upper(cc_code) = $1 AND ($2::int IS NULL OR id <> $2::int)`,
    [ccCode, exceptId]
  );
  if (dup) throw httpError(409, `CC code ${ccCode} is already given to ${dup.name}.`);
}

// ---------- sign-up switch (CP + PR HOD) ----------

router.get(
  '/signup-mode',
  viewers,
  wrap(async (req, res) => {
    res.json({ mode: await getSignupMode() });
  })
);

router.put(
  '/signup-mode',
  viewers,
  wrap(async (req, res) => {
    const mode = String(req.body?.mode ?? '');
    if (!MODES.includes(mode)) throw httpError(400, 'Choose classic or temporary.');
    await setSignupMode(mode);
    write({ req, event: 'staff_action', target: `CL / ACL sign-up mode set to ${mode}` });
    res.json({ mode });
  })
);

// ---------- event registrations by CL / ACL: open or closed (CP + PR HOD) ----------

router.get(
  '/event-registrations',
  viewers,
  wrap(async (req, res) => {
    res.json({ open: await collegeRegsOpen() });
  })
);

router.put(
  '/event-registrations',
  viewers,
  wrap(async (req, res) => {
    if (typeof req.body?.open !== 'boolean') throw httpError(400, 'Send open: true or false.');
    await setCollegeRegsOpen(req.body.open);
    write({ req, event: 'staff_action', target: `College event registrations ${req.body.open ? 'opened' : 'closed'}` });
    res.json({ open: req.body.open });
  })
);

// ---------- required documents: Aadhaar card and college ID card, one switch each (CP + PR HOD) ----------

router.get(
  '/required-docs',
  viewers,
  wrap(async (req, res) => {
    res.json(await getRequiredDocs());
  })
);

router.put(
  '/required-docs',
  viewers,
  wrap(async (req, res) => {
    const change = {};
    for (const kind of ['aadhaar', 'college_id']) {
      if (req.body?.[kind] === undefined) continue;
      if (typeof req.body[kind] !== 'boolean') throw httpError(400, `Send ${kind}: true or false.`);
      change[kind] = req.body[kind];
    }
    if (!Object.keys(change).length) throw httpError(400, 'Send aadhaar and / or college_id: true or false.');
    const docs = await setRequiredDocs(change);
    const said = Object.entries(change).map(([k, v]) => `${k === 'aadhaar' ? 'Aadhaar' : 'College ID'} ${v ? 'required' : 'not required'}`).join(', ');
    write({ req, event: 'staff_action', target: `Documents: ${said}` });
    res.json(docs);
  })
);

router.get(
  '/signups.xlsx',
  viewers,
  wrap(async (req, res) => {
    // ?kind=cc (normal login, CC codes) · ?kind=temp (temporary login) · nothing = every college
    const kind = ['cc', 'temp'].includes(req.query.kind) ? req.query.kind : 'all';
    write({ req, event: 'staff_action', target: `Downloaded CL / ACL sign-ups Excel (${kind})` });
    await sendSignupsExcel(res, { kind });
  })
);

// ---------- overview (CP + PR HOD) ----------

router.get(
  '/overview',
  viewers,
  wrap(async (req, res) => {
    const totals = await one(
      `SELECT
         (SELECT count(*)::int FROM colleges)                  AS colleges,
         (SELECT count(*)::int FROM college_accounts)          AS accounts,
         (SELECT count(*)::int FROM participants)              AS students,
         (SELECT count(DISTINCT participant_id)::int FROM participant_registrations) AS students_in_events,
         (SELECT count(*)::int FROM participant_registrations) AS registrations`
    );
    const events = await many(
      `SELECT events.id, events.name, events.category, events.event_date, events.status,
              count(r.id)::int                   AS registered,
              count(DISTINCT p.college_id)::int  AS colleges,
              count(DISTINCT (p.college_id, r.team)) FILTER (WHERE r.team IS NOT NULL)::int AS teams
         FROM events
         LEFT JOIN participant_registrations r ON r.event_id = events.id
         LEFT JOIN participants p ON p.id = r.participant_id
        GROUP BY events.id
       HAVING events.slug IS NOT NULL OR count(r.id) > 0 -- an event taken off the Events page shows only while students are in it
        ORDER BY ${EVENT_ORDER}`
    );
    const showAccounts = req.user.role === 'cp';
    const colleges = await many(
      `SELECT c.id, c.cc_code, c.temp_code, c.name, c.city,
              (SELECT count(*)::int FROM participants p WHERE p.college_id = c.id) AS students,
              (SELECT count(*)::int
                 FROM participant_registrations r JOIN participants p ON p.id = r.participant_id
                WHERE p.college_id = c.id) AS registrations,
              CASE WHEN $1 THEN COALESCE(
                (SELECT json_agg(json_build_object(
                          'id', a.id, 'role', a.role, 'name', a.name, 'email', a.email, 'phone', a.phone,
                          'last_login_at', a.last_login_at) ORDER BY a.role)
                   FROM college_accounts a WHERE a.college_id = c.id),
                '[]') END AS accounts
         FROM colleges c
        ORDER BY c.cc_code NULLS LAST, c.temp_code NULLS LAST, c.name`,
      [showAccounts]
    );
    res.json({ totals, events, colleges });
  })
);

router.get(
  '/registrations',
  viewers,
  wrap(async (req, res) => {
    const collegeId = req.query.college_id ? intId(req.query.college_id, 'college') : null;
    const eventId = req.query.event_id ? refId(req.query.event_id, 'event') : null;
    const q = text(req.query.q, 80);
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const pageSize = 100;
    const params = [
      collegeId,
      eventId,
      q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null
    ];
    const where = `
       WHERE ($1::int IS NULL OR p.college_id = $1::int)
         AND ($2::text IS NULL OR r.event_id::text = $2::text)
         AND ($3::text IS NULL OR p.full_name ILIKE $3::text OR p.phone ILIKE $3::text
              OR p.email ILIKE $3::text OR c.name ILIKE $3::text OR c.cc_code ILIKE $3::text)`;
    const from = `
        FROM participant_registrations r
        JOIN participants p ON p.id = r.participant_id
        JOIN colleges     c ON c.id = p.college_id
        JOIN events       e ON e.id = r.event_id
        LEFT JOIN college_accounts a ON a.id = r.added_by`;

    const rows = await many(
      `SELECT r.id, c.id AS college_id, c.cc_code, c.name AS college, p.id AS student_id,
              ${DOC_COLUMNS_SQL},
              e.id AS event_id, e.name AS event,
              e.category, r.team, p.full_name, p.phone, p.email, p.department, p.year, p.age,
              a.name AS added_by_name, a.role AS added_by_role, r.created_at
         ${from} ${where}
        ORDER BY c.cc_code NULLS LAST, c.name, e.name, r.team NULLS LAST, p.full_name
        LIMIT ${pageSize} OFFSET $4`,
      [...params, (page - 1) * pageSize]
    );
    const total = await one(`SELECT count(*)::int AS n ${from} ${where}`, params);
    res.json({ page, page_size: pageSize, total: total.n, rows });
  })
);

// Student registrations tab: every student a CL / ACL added, one row per student with all their events,
// in CC code order (the page groups them by college).
//   ?college_id= &event_id= &category=management|cultural|sports|esports &none=1 (in no event yet) &q= &page=
const STUDENTS_PAGE = 200;
router.get(
  '/students',
  viewers,
  wrap(async (req, res) => {
    const collegeId = req.query.college_id ? intId(req.query.college_id, 'college') : null;
    const eventId = req.query.event_id ? refId(req.query.event_id, 'event') : null;
    const category = CATEGORY_ORDER.includes(req.query.category) ? req.query.category : null;
    const none = req.query.none === '1';
    const q = text(req.query.q, 80);
    const params = [collegeId, eventId, category, none, q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null];
    const where = `
       WHERE ($1::int IS NULL OR p.college_id = $1::int)
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM participant_registrations r2
               WHERE r2.participant_id = p.id AND r2.event_id::text = $2::text))
         AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM participant_registrations r3 JOIN events e3 ON e3.id = r3.event_id
               WHERE r3.participant_id = p.id AND e3.category = $3::text))
         AND (NOT $4::boolean OR NOT EXISTS (SELECT 1 FROM participant_registrations r4 WHERE r4.participant_id = p.id))
         AND ($5::text IS NULL OR p.full_name ILIKE $5::text OR p.phone ILIKE $5::text OR p.email ILIKE $5::text
              OR c.name ILIKE $5::text OR c.cc_code ILIKE $5::text OR c.temp_code ILIKE $5::text)`;
    const from = `FROM participants p JOIN colleges c ON c.id = p.college_id`;

    const total = (await one(`SELECT count(*)::int AS n ${from} ${where}`, params)).n;
    const pages = Math.max(1, Math.ceil(total / STUDENTS_PAGE));
    const page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const rows = await many(
      `SELECT p.id, p.full_name, p.phone, p.email, p.department, p.year, p.age, p.created_at,
              ${DOC_COLUMNS_SQL},
              c.id AS college_id, c.cc_code, c.temp_code, c.name AS college, c.city,
              a.name AS added_by_name, a.role AS added_by_role,
              COALESCE((SELECT json_agg(json_build_object('event_id', events.id, 'name', events.name,
                                 'category', events.category, 'team', r.team) ORDER BY ${EVENT_ORDER})
                          FROM participant_registrations r JOIN events ON events.id = r.event_id
                         WHERE r.participant_id = p.id), '[]') AS events
         ${from}
         LEFT JOIN college_accounts a ON a.id = p.added_by
         ${where}
        ORDER BY c.cc_code NULLS LAST, c.temp_code NULLS LAST, c.name, p.full_name, p.id
        LIMIT ${STUDENTS_PAGE} OFFSET $6`,
      [...params, (page - 1) * STUDENTS_PAGE]
    );

    // The numbers at the top count everyone, whatever the filters
    const totals = await one(
      `SELECT (SELECT count(*)::int FROM participants) AS students,
              (SELECT count(*)::int FROM participant_registrations) AS entries,
              (SELECT count(DISTINCT college_id)::int FROM participants) AS colleges,
              (SELECT count(*)::int FROM participants p
                WHERE NOT EXISTS (SELECT 1 FROM participant_registrations r WHERE r.participant_id = p.id)) AS no_event`
    );
    const byCat = await many(
      `SELECT e.category, count(DISTINCT r.participant_id)::int AS students
         FROM participant_registrations r JOIN events e ON e.id = r.event_id GROUP BY e.category`
    );
    const colleges = await many(
      `SELECT c.id, c.cc_code, c.temp_code, c.name, count(p.id)::int AS students
         FROM colleges c LEFT JOIN participants p ON p.college_id = c.id
        GROUP BY c.id ORDER BY c.cc_code NULLS LAST, c.temp_code NULLS LAST, c.name`
    );
    const events = await many(
      `SELECT events.id, events.name, events.category, count(r.id)::int AS students
         FROM events LEFT JOIN participant_registrations r ON r.event_id = events.id
        GROUP BY events.id
       HAVING events.slug IS NOT NULL OR count(r.id) > 0
        ORDER BY ${EVENT_ORDER}`
    );
    res.json({
      page, pages, page_size: STUDENTS_PAGE, total, rows, colleges, events,
      totals: { ...totals, by_category: Object.fromEntries(byCat.map((r) => [r.category, r.students])) },
      categories: CATEGORY_ORDER.map((k) => ({ key: k, label: labelOf(k) }))
    });
  })
);

router.get(
  '/colleges/:id/students',
  viewers,
  wrap(async (req, res) => {
    const id = intId(req.params.id, 'college');
    const college = await one(`SELECT id, cc_code, name, city FROM colleges WHERE id = $1`, [id]);
    if (!college) throw httpError(404, 'College not found.');
    const students = await many(
      `SELECT p.id, p.full_name, p.phone, p.email, p.department, p.year, p.age, p.created_at,
              ${DOC_COLUMNS_SQL},
              COALESCE(
                json_agg(json_build_object('event_id', r.event_id, 'event_name', e.name)
                         ORDER BY e.name) FILTER (WHERE r.id IS NOT NULL),
                '[]') AS registrations
         FROM participants p
         LEFT JOIN participant_registrations r ON r.participant_id = p.id
         LEFT JOIN events e ON e.id = r.event_id
        WHERE p.college_id = $1
        GROUP BY p.id
        ORDER BY p.full_name`,
      [id]
    );
    res.json({ college, students });
  })
);

router.get(
  '/students/:id/docs/:kind',
  viewers,
  wrap(async (req, res) => {
    const kind = docKind(req.params.kind);
    const id = intId(req.params.id, 'student');
    const row = await one(
      `SELECT p.full_name, c.cc_code, p.${DOC_KINDS[kind].column} AS file
         FROM participants p JOIN colleges c ON c.id = p.college_id WHERE p.id = $1`,
      [id]
    );
    if (!row) throw httpError(404, 'Student not found.');
    write({ req, event: 'doc_view', target: `${kind}: student ${id}` });
    sendDoc(res, row.file, `${row.cc_code || 'student'}-${row.full_name}-${kind}`);
  })
);

router.get(
  '/export.xlsx',
  exporters,
  wrap(async (req, res) => {
    if (req.query.college_id) {
      const id = intId(req.query.college_id, 'college');
      const college = await one(`SELECT id, cc_code, name FROM colleges WHERE id = $1`, [id]);
      if (!college) throw httpError(404, 'College not found.');
      return sendRegistrationsExcel(res, { marks: true, collegeId: college.id, label: college.cc_code || college.name });
    }
    return sendRegistrationsExcel(res, { marks: true, collegeId: null, label: 'all-colleges' });
  })
);

// ---------- CC codes ----------

const CC_RE = /^[A-Z0-9][A-Z0-9-]{1,11}$/; // letters, numbers and dashes, 2 to 12 characters (CC-07, ENZO, ...)
const MAX_CODES = 2000;

/** Splits pasted text / CSV into clean codes; reports what it skipped. */
function parseCodes(items) {
  const good = new Set();
  const bad = [];
  for (const raw of items) {
    const c = String(raw ?? '').toUpperCase().replace(/\s+/g, '');
    if (!c || ['CC', 'CCCODE', 'CC-CODE', 'CODE', 'CODES', 'CCCODES'].includes(c)) continue; // header cell
    if (CC_RE.test(c)) good.add(c);
    else bad.push(String(raw).slice(0, 20));
  }
  return { codes: [...good], bad };
}

async function saveCodes(req, items) {
  const { codes, bad } = parseCodes(items);
  if (codes.length === 0) throw httpError(400, 'No valid CC codes found. Use letters, numbers and dashes, 2 to 12 characters (e.g. CC-07).');
  if (codes.length > MAX_CODES) throw httpError(400, `Upload at most ${MAX_CODES} codes at a time.`);
  const added = await many(
    `INSERT INTO cc_codes (code) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING RETURNING code`,
    [codes]
  );
  write({ req, event: 'staff_action', target: `CC codes uploaded: ${added.length} new` });
  return { added: added.length, already_there: codes.length - added.length, skipped: bad.slice(0, 10), skipped_count: bad.length };
}

router.get(
  '/cc-codes',
  viewers,
  wrap(async (req, res) => {
    const showEmails = req.user.role === 'cp';
    const accountsSql = `
              (SELECT count(*)::int FROM participants p WHERE p.college_id = c.id) AS students,
              COALESCE((SELECT json_agg(json_build_object(
                          'id', a.id, 'role', a.role, 'name', a.name,
                          'email', CASE WHEN $1 THEN a.email END,
                          'phone', CASE WHEN $1 THEN a.phone END,
                          'last_login_at', a.last_login_at) ORDER BY a.role)
                 FROM college_accounts a WHERE a.college_id = c.id), '[]') AS accounts`;
    // Temporary login: the temporary codes given out (TC-01 ...). Normal login: the CC codes the CP uploaded.
    // The two lists are kept apart, so temporary sign-ups never show up as (or use up) CC codes.
    if ((await getSignupMode()) === 'temporary') {
      const rows = await many(
        `SELECT c.temp_code AS code, c.created_at, c.id AS college_id, c.name AS college, ${accountsSql}
           FROM colleges c
          WHERE c.temp_code IS NOT NULL
          ORDER BY substring(upper(c.temp_code) from '^TC-([0-9]+)$')::int NULLS LAST, c.temp_code`,
        [showEmails]
      );
      return res.json({ codes: rows, kind: 'temporary' });
    }
    const rows = await many(
      `SELECT k.code, k.created_at, c.id AS college_id, c.name AS college, ${accountsSql}
         FROM cc_codes k
         LEFT JOIN colleges c ON upper(c.cc_code) = k.code
        ORDER BY k.code`,
      [showEmails]
    );
    res.json({ codes: rows, kind: 'cc' });
  })
);

router.post(
  '/cc-codes',
  cpOnly,
  wrap(async (req, res) => {
    const items = Array.isArray(req.body?.codes)
      ? req.body.codes
      : String(req.body?.text ?? '').split(/[\s,;]+/);
    if (items.length > 20000) throw httpError(400, 'That is too much text.');
    res.status(201).json(await saveCodes(req, items));
  })
);

router.delete(
  '/cc-codes/:code',
  cpOnly,
  wrap(async (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    if (!CC_RE.test(code)) throw httpError(400, 'Invalid CC code.');
    if (await one(`SELECT id FROM colleges WHERE upper(cc_code) = $1`, [code])) {
      throw httpError(409, 'A college is using this code. Delete the college first to free the code.');
    }
    const row = await one(`DELETE FROM cc_codes WHERE code = $1 RETURNING code`, [code]);
    if (!row) throw httpError(404, 'CC code not found.');
    write({ req, event: 'staff_action', target: `CC code deleted: ${code}` });
    res.json({ ok: true });
  })
);

// ---------- colleges and CL / ACL accounts (CP only) ----------

router.post(
  '/colleges',
  cpOnly,
  wrap(async (req, res) => {
    const d = cleanCollege(req.body);
    await assertCcFree(d.cc_code);
    await exec(`INSERT INTO cc_codes (code) VALUES ($1) ON CONFLICT DO NOTHING`, [d.cc_code]);
    const row = await one(
      `INSERT INTO colleges (cc_code, name, city) VALUES ($1, $2, $3) RETURNING id`,
      [d.cc_code, d.name, d.city]
    );
    write({ req, event: 'staff_action', target: `college added: ${d.cc_code} ${d.name}` });
    res.status(201).json({ id: row.id });
  })
);

router.put(
  '/colleges/:id',
  cpOnly,
  wrap(async (req, res) => {
    const id = intId(req.params.id, 'college');
    const cur = await one(`SELECT cc_code FROM colleges WHERE id = $1`, [id]);
    if (!cur) throw httpError(404, 'College not found.');
    const d = cleanCollege(req.body, { codeOptional: !cur.cc_code });
    if (cur.cc_code && cur.cc_code.toUpperCase() !== d.cc_code) {
      throw httpError(400, 'A CC code cannot be changed here. Upload the new code, and delete this college to free the old one.');
    }
    if (d.cc_code) {
      await assertCcFree(d.cc_code, id);
      await exec(`INSERT INTO cc_codes (code) VALUES ($1) ON CONFLICT DO NOTHING`, [d.cc_code]);
    }
    const row = await one(
      `UPDATE colleges SET cc_code = $1, name = $2, city = $3 WHERE id = $4 RETURNING id`,
      [d.cc_code, d.name, d.city, id]
    );
    if (!row) throw httpError(404, 'College not found.');
    write({ req, event: 'staff_action', target: `college ${id} updated: ${d.cc_code || '(no CC code)'} ${d.name}` });
    res.json({ ok: true });
  })
);

router.delete(
  '/colleges/:id',
  cpOnly,
  wrap(async (req, res) => {
    const id = intId(req.params.id, 'college');
    const files = await many(
      `SELECT aadhaar_file, college_id_file FROM participants WHERE college_id = $1`,
      [id]
    );
    const row = await one(`DELETE FROM colleges WHERE id = $1 RETURNING id, name`, [id]);
    if (!row) throw httpError(404, 'College not found.');
    // Its students were removed with it: remove their Aadhaar / ID files too
    for (const f of files) { removeDoc(f.aadhaar_file); removeDoc(f.college_id_file); }
    write({ req, event: 'staff_action', target: `college deleted: ${row.name}` });
    res.json({ ok: true });
  })
);

router.post(
  '/colleges/:id/accounts',
  cpOnly,
  wrap(async (req, res) => {
    const collegeId = intId(req.params.id, 'college');
    const role = String(req.body?.role || '').toLowerCase();
    if (!ACCOUNT_ROLES.includes(role)) throw httpError(400, 'Role must be CL or ACL.');
    const name = text(req.body?.name, 100);
    if (name.length < 2) throw httpError(400, 'Enter the name of the CL / ACL.');
    const email = cleanEmail(req.body?.email, { required: true });
    const password = checkPassword(req.body?.password);

    const college = await one(`SELECT id, name, cc_code FROM colleges WHERE id = $1`, [collegeId]);
    if (!college) throw httpError(404, 'College not found.');
    const sameRole = await one(`SELECT id FROM college_accounts WHERE college_id = $1 AND role = $2`, [collegeId, role]);
    if (sameRole) throw httpError(409, `${college.name} already has ${role === 'acl' ? 'an ACL' : 'a CL'} login.`);
    const usedByCollege = await one(`SELECT id FROM college_accounts WHERE lower(email) = $1`, [email]);
    const usedByStaff = await one(`SELECT id FROM users WHERE lower(email) = $1`, [email]);
    if (usedByCollege || usedByStaff) throw httpError(409, 'This email is already used by another login.');

    const row = await one(
      `INSERT INTO college_accounts (college_id, role, name, email, password_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [collegeId, role, name, email, await hashPassword(password)]
    );
    write({ req, event: 'staff_action', target: `${role} login created: ${college.name}` });
    // Only the hash is stored; the password is never sent back.
    res.status(201).json({ id: row.id, college: college.name, role, email });
    // "Your login is ready" email (no password in it; the CP shares that separately)
    collegeLoginCreated(req, { role, name, email, college_name: college.name, cc_code: college.cc_code });
  })
);

router.post(
  '/accounts/:id/reset-password',
  cpOnly,
  wrap(async (req, res) => {
    const id = intId(req.params.id, 'account');
    const acc = await one(`SELECT id, email FROM college_accounts WHERE id = $1`, [id]);
    if (!acc) throw httpError(404, 'Account not found.');
    const password = checkPassword(req.body?.password);
    await exec(`UPDATE college_accounts SET password_hash = $1 WHERE id = $2`, [await hashPassword(password), id]);
    await revokeSessions(id);
    write({ req, event: 'staff_action', target: `college login ${id} password reset` });
    res.json({ ok: true, email: acc.email });
  })
);

router.delete(
  '/accounts/:id',
  cpOnly,
  wrap(async (req, res) => {
    const id = intId(req.params.id, 'account');
    const row = await one(`DELETE FROM college_accounts WHERE id = $1 RETURNING id`, [id]);
    if (!row) throw httpError(404, 'Account not found.');
    // Students they added stay with the college.
    write({ req, event: 'staff_action', target: `college login ${id} deleted` });
    res.json({ ok: true });
  })
);

router.use(exposeErrors);

export default router;