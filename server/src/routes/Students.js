// server/src/routes/students.js
// Students who register themselves on the Events page. Most events are registered by the college's
// CL / ACL (college portal, routes/college.js); only Sports events take individual sign-ups, and only
// while staff have that switched on (PUT /sports-solo). Earlier individual sign-ups stay here too.
//
// Public (mounted at /api/students):
//   GET  /status      { open, sportsSolo, docs }  registrations open? Sports form on? which uploads?
//   POST /register    multipart form: event (a Sports event), full_name, college, age, email, phone,
//                     accepted_terms + files "aadhaar" and "college_id" (as switched on, JPG/PNG/PDF, 2 MB)
//
// Staff, CP and PR HOD only (mounted at /api/staff/students, behind the staff login):
//   GET    /                 the list: ?q= &category= &event= &status= &sort= &dir= &page=
//   PATCH  /:id              change one or more cells: full_name, college, age, email, phone, event, status, notes
//   DELETE /:id              remove a registration (and its two documents)
//   GET    /:id/docs/:kind   view the student's aadhaar / college_id file (every view is logged)
//   GET    /export.xlsx      Excel of the list, with the same filters (no paging)
//   GET    /sports.xlsx      Excel of Sports students who registered on their own (all + one sheet per event)
//   PUT    /open             { open: true | false }  show registrations as open or closed on the Events page
//   PUT    /sports-solo      { on: true | false }  Sports: students can register on their own, or not
//   PUT    /category-open    { category: "Cultural", open }  one category on its own (Events page + college portal)
//   GET    /google-forms     the Google Forms tab: the switch, and each Cultural event with its form link
//   PUT    /google-forms     { on: true | false }  show the forms to CL / ACL in the college portal, or hide them
//   PUT    /google-forms/:id { form_url }  save (or clear, with "") one event's Google Form link
//
// The list of events comes from the database (festEvents.js), the same list the Events page shows.

import express from 'express';
import { one, many, exec } from '../db.js';
import { requireRole } from '../security.js';
import { httpError, wrap, exposeErrors, intId, text, cleanEmail } from '../contingentShared.js';
import { write } from '../tracking.js';
import { sendStudentsExcel, sendSportsSoloExcel } from '../exportStudents.js';
import { CATEGORY_LABELS, CATEGORY_ORDER, labelOf, findFestEvent, listFestEvents } from '../festEvents.js';
import { closedCategories, setCategoryOpen, FORM_CATEGORY, googleFormsOn, setGoogleFormsOn,
  getRequiredDocs, SOLO_CATEGORY, sportsSoloOpen, setSportsSoloOpen } from '../signupMode.js';
import { docUpload, uploadedDocs, removeUploaded, removeDoc, docKind, sendDoc, DOC_KINDS } from '../studentDocs.js';
import { studentRegistered } from '../mailer.js';
import { withinCaps } from '../caps.js';

// ---------- events ----------
// The short version the staff list and the Excel file need
const brief = (e) => ({ id: e.id, slug: e.slug, name: e.name, category: e.category, cat: e.cat, tier: e.tier });
const eventList = async () => (await listFestEvents()).map(brief).map(({ id, ...e }) => e);
export const STATUSES = ['new', 'confirmed', 'cancelled'];

// ---------- open / closed switch (stored in site_settings) ----------
const OPEN_KEY = 'student_signups_open';
async function isOpen() {
  const row = await one('SELECT value FROM site_settings WHERE key = $1', [OPEN_KEY]);
  return row ? row.value !== 'false' : true; // open until someone closes it
}
async function setOpen(open) {
  await exec(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [OPEN_KEY, open ? 'true' : 'false']
  );
}

// ---------- cleaning ----------
const MIN_AGE = 15;
const MAX_AGE =25;
// Indian mobile numbers: 10 digits starting 6-9. "+91", "91" or "0" in front is removed.
function cleanPhone(raw) {
  let d = String(raw ?? '').replace(/[^\d+]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) throw httpError(400, 'Enter a 10-digit mobile number.');
  return d;
}

function cleanAge(raw) {
  const age = Number(raw);
  if (!Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) {
    throw httpError(400, `Age must be a whole number from ${MIN_AGE} to ${MAX_AGE}.`);
  }
  return age;
}

// Name and college are saved in capitals; email and mobile exactly as typed
function cleanName(raw) {
  const v = text(raw, 80);
  if (v.length < 2) throw httpError(400, 'Enter the full name.');
  return v.toUpperCase();
}

function cleanCollege(raw) {
  const v = text(raw, 150);
  if (v.length < 2) throw httpError(400, 'Enter the college name.');
  return v.toUpperCase();
}

async function eventFrom(raw, { mustBeOpen = false } = {}) {
  const ev = await findFestEvent(String(raw ?? ''));
  if (!ev) throw httpError(400, 'Choose an event from the list.');
  if (mustBeOpen && ev.status !== 'open') {
    throw httpError(409, ev.status === 'closed'
      ? `Registrations for ${ev.name} are closed.`
      : `Registrations for ${ev.name} open soon.`);
  }
  return brief(ev);
}

// ---------- public ----------
export const studentPublicRoutes = express.Router();

studentPublicRoutes.get('/status', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // sportsSolo: Sports pop-ups show the form. docs: which uploads that form asks for.
  res.json({ open: await isOpen(), sportsSolo: await sportsSoloOpen(), docs: await getRequiredDocs() });
}));

// Sports events only, and only while staff have "Sports: register on your own" switched on.
// Every other event is registered by the college's CL / ACL in the college portal (routes/college.js).
// Same spam checks as the contact form: hidden "website" field and a minimum fill time.
const MIN_FILL_MS = 3000;
const MAX_FORM_AGE_MS = 24 * 3600 * 1000;
const NOT_SOLO = 'Registration is through your college. Ask your CL or ACL to sign in and register you.';

studentPublicRoutes.post('/register', docUpload, wrap(async (req, res) => {
  try {
    await register(req, res);
  } catch (err) {
    removeUploaded(req); // never keep documents for a sign-up that was not saved
    throw err;
  }
}));

async function register(req, res) {
  const body = req.body || {};
  const openedAt = Number(body.opened_at);
  const age = Date.now() - openedAt;
  if (text(body.website, 200) !== '' || !Number.isFinite(openedAt) || age < MIN_FILL_MS || age > MAX_FORM_AGE_MS) {
    write({ req, status: 202, event: 'student_register_spam', target: 'blocked' });
    removeUploaded(req);
    return res.json({ ok: true }); // looks like success, so bots learn nothing
  }

  if (!(await sportsSoloOpen())) throw httpError(403, NOT_SOLO);
  if (!(await isOpen())) throw httpError(403, 'Registrations are closed right now.');
  const ev = await eventFrom(body.event, { mustBeOpen: true });
  if (ev.cat !== SOLO_CATEGORY) throw httpError(403, NOT_SOLO);
  if ((await closedCategories()).has(ev.cat)) throw httpError(409, `Registrations for ${ev.category} events are closed right now.`);

  const row = {
    full_name: cleanName(body.full_name),
    college: cleanCollege(body.college),
    age: cleanAge(body.age),
    email: cleanEmail(body.email, { required: true }),
    phone: cleanPhone(body.phone)
  };
  // The form is sent as multipart (it carries files), so the tick arrives as the text "true"
  if (body.accepted_terms !== true && body.accepted_terms !== 'true') {
    throw httpError(400, 'Please accept the terms and conditions to register.');
  }
  const docs = uploadedDocs(req, { required: await getRequiredDocs() }); // Aadhaar / college ID, as switched on

  // Refused when the event's cap is reached (caps.js)
  const saved = await withinCaps([ev.id], async (client) => (await client.query(
    `INSERT INTO student_signups
       (event_slug, event_name, category, full_name, college, age, email, phone, terms_accepted_at, aadhaar_file, college_id_file)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), $9, $10)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [ev.slug, ev.name, ev.category, row.full_name, row.college, row.age, row.email, row.phone, docs.aadhaar || null, docs.college_id || null]
  )).rows[0]);
  if (!saved) throw httpError(409, `This email is already registered for ${ev.name}.`);

  write({ req, event: 'student_register', target: ev.name });
  res.json({ ok: true, event: ev.name });
  // Confirmation email to the student (sent in the background; see mailer.js)
  studentRegistered(req, { ...row, event_name: ev.name, event_slug: ev.slug, category: ev.category, category_key: ev.cat, tier: ev.tier });
}

studentPublicRoutes.use(exposeErrors);

// ---------- staff (CP + PR HOD) ----------
export const studentStaffRoutes = express.Router();
studentStaffRoutes.use(requireRole('cp', 'pr'));
studentStaffRoutes.use((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

const PAGE_SIZE = 50;
const SORTS = {
  created: 'created_at', name: 'full_name', college: 'college', age: 'age', email: 'email',
  phone: 'phone', event: 'event_name', category: 'category', status: 'status'
};
// aadhaar_type / college_id_type: "jpg" | "png" | "pdf" when uploaded, null when not (file names are never sent)
const COLUMNS = `id, event_slug, event_name, category, full_name, college, age, email, phone, status, notes, created_at, updated_at,
  substring(aadhaar_file from '\\.([a-z]+)$') AS aadhaar_type,
  substring(college_id_file from '\\.([a-z]+)$') AS college_id_type`;

// Builds the WHERE part from the filters. Values always go in as $1, $2... (never pasted into SQL).
function filters(query) {
  const where = [];
  const params = [];
  const add = (column, value) => { params.push(value); where.push(`${column} = $${params.length}`); };

  const q = text(query.q, 100);
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`); // a typed % or _ is searched for, not a wildcard
    const n = `$${params.length}`;
    where.push(`(full_name ILIKE ${n} OR college ILIKE ${n} OR email ILIKE ${n} OR phone ILIKE ${n})`);
  }
  const category = text(query.category, 40);
  if (CATEGORY_LABELS.includes(category)) add('category', category);
  const event = text(query.event, 80);
  if (/^[a-z0-9-]{1,80}$/.test(event)) add('event_slug', event);
  const status = text(query.status, 20);
  if (STATUSES.includes(status)) add('status', status);

  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

function order(query) {
  const col = SORTS[String(query.sort || '')] || 'created_at';
  const dir = String(query.dir || '').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `ORDER BY ${col} ${dir}, id ${dir}`;
}

studentStaffRoutes.get('/', wrap(async (req, res) => {
  const f = filters(req.query);
  const total = (await one(`SELECT count(*)::int AS n FROM student_signups ${f.sql}`, f.params)).n;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
  const rows = await many(
    `SELECT ${COLUMNS} FROM student_signups ${f.sql} ${order(req.query)}
     LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    f.params
  );
  const byCategory = await many('SELECT category, count(*)::int AS n FROM student_signups GROUP BY category');
  const byStatus = await many('SELECT status, count(*)::int AS n FROM student_signups GROUP BY status');
  const all = (await one('SELECT count(*)::int AS n FROM student_signups')).n;
  res.json({
    rows, total, page, pages, pageSize: PAGE_SIZE, all,
    byCategory: Object.fromEntries(byCategory.map((r) => [r.category, r.n])),
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    open: await isOpen(),
    sportsSolo: await sportsSoloOpen(),
    categoryOpen: await categoryOpenMap(),
    events: await eventList(),
    categories: CATEGORY_LABELS
  });
}));

studentStaffRoutes.patch('/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const b = req.body || {};
  const has = (k) => Object.hasOwn(b, k);
  const set = [];
  const params = [];
  const put = (col, value) => { params.push(value); set.push(`${col} = $${params.length}`); };

  if (has('full_name')) put('full_name', cleanName(b.full_name));
  if (has('college')) put('college', cleanCollege(b.college));
  if (has('age')) put('age', cleanAge(b.age));
  if (has('email')) put('email', cleanEmail(b.email, { required: true }));
  if (has('phone')) put('phone', cleanPhone(b.phone));
  if (has('status')) {
    if (!STATUSES.includes(b.status)) throw httpError(400, 'Status must be new, confirmed or cancelled.');
    put('status', b.status);
  }
  if (has('notes')) put('notes', text(b.notes, 500) || null);
  if (has('event')) {
    const ev = await eventFrom(b.event);
    put('event_slug', ev.slug);
    put('event_name', ev.name);
    put('category', ev.category);
  }
  if (!set.length) throw httpError(400, 'Nothing to change.');

  put('updated_by', req.user.sub);
  params.push(id);
  let row;
  try {
    row = await one(
      `UPDATE student_signups SET ${set.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING ${COLUMNS}`,
      params
    );
  } catch (err) {
    if (err.code === '23505') throw httpError(409, 'This email is already registered for that event.');
    throw err;
  }
  if (!row) throw httpError(404, 'That registration no longer exists.');
  write({ req, event: 'staff_action', target: `Edited student registration #${id} (${Object.keys(b).filter(has).slice(0, 8).join(', ')})` });
  res.json(row);
}));

studentStaffRoutes.delete('/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const row = await one('DELETE FROM student_signups WHERE id = $1 RETURNING full_name, event_name, aadhaar_file, college_id_file', [id]);
  if (!row) throw httpError(404, 'That registration no longer exists.');
  removeDoc(row.aadhaar_file);
  removeDoc(row.college_id_file);
  write({ req, event: 'staff_action', target: `Deleted student registration #${id} (${row.full_name}, ${row.event_name})` });
  res.json({ ok: true });
}));

studentStaffRoutes.get('/:id/docs/:kind', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const kind = docKind(req.params.kind);
  const row = await one(`SELECT full_name, ${DOC_KINDS[kind].column} AS file FROM student_signups WHERE id = $1`, [id]);
  if (!row) throw httpError(404, 'That registration no longer exists.');
  write({ req, event: 'doc_view', target: `${kind}: student sign-up ${id}` });
  sendDoc(res, row.file, `${row.full_name}-${kind}`);
}));

studentStaffRoutes.get('/export.xlsx', wrap(async (req, res) => {
  const f = filters(req.query);
  const rows = await many(`SELECT ${COLUMNS} FROM student_signups ${f.sql} ${order(req.query)}`, f.params);
  write({ req, event: 'staff_action', target: `Downloaded student registrations Excel (${rows.length} rows)` });
  await sendStudentsExcel(res, rows, await eventList());
}));

// Sports only: the students who registered on their own, a sheet for everyone and one per Sports event
studentStaffRoutes.get('/sports.xlsx', wrap(async (req, res) => {
  const label = labelOf(SOLO_CATEGORY);
  const rows = await many(`SELECT ${COLUMNS} FROM student_signups WHERE category = $1 ORDER BY event_name, created_at, id`, [label]);
  write({ req, event: 'staff_action', target: `Downloaded Sports individual registrations Excel (${rows.length} rows)` });
  await sendSportsSoloExcel(res, rows, (await eventList()).filter((e) => e.cat === SOLO_CATEGORY));
}));

studentStaffRoutes.put('/open', wrap(async (req, res) => {
  if (typeof req.body?.open !== 'boolean') throw httpError(400, 'Send open: true or false.');
  await setOpen(req.body.open);
  write({ req, event: 'staff_action', target: `Events page registrations ${req.body.open ? 'opened' : 'closed'}` });
  res.json({ open: req.body.open });
}));

// Sports: students register on their own from the Events page (on) or only through CL / ACL (off)
studentStaffRoutes.put('/sports-solo', wrap(async (req, res) => {
  if (typeof req.body?.on !== 'boolean') throw httpError(400, 'Send on: true or false.');
  await setSportsSoloOpen(req.body.on);
  write({ req, event: 'staff_action', target: `Sports: individual registration on the Events page switched ${req.body.on ? 'on' : 'off'}` });
  res.json({ sportsSolo: req.body.on });
}));

// One category on its own (e.g. only Cultural): { category: "Cultural", open: true | false }.
// Applies to CL / ACL registering students in the college portal.
async function categoryOpenMap() {
  const closed = await closedCategories();
  return Object.fromEntries(CATEGORY_ORDER.map((k) => [labelOf(k), !closed.has(k)]));
}

studentStaffRoutes.put('/category-open', wrap(async (req, res) => {
  const label = text(req.body?.category, 40);
  const cat = CATEGORY_ORDER.find((k) => labelOf(k) === label || k === label);
  if (!cat) throw httpError(400, 'Choose a category.');
  if (typeof req.body?.open !== 'boolean') throw httpError(400, 'Send open: true or false.');
  await setCategoryOpen(cat, req.body.open);
  write({ req, event: 'staff_action', target: `${labelOf(cat)} registrations ${req.body.open ? 'opened' : 'closed'}` });
  res.json({ categoryOpen: await categoryOpenMap() });
}));

// ---------- Google Forms for the online round (Google Forms tab) ----------
const formsView = async () => ({
  on: await googleFormsOn(),
  category: labelOf(FORM_CATEGORY),
  events: (await listFestEvents()).filter((e) => e.cat === FORM_CATEGORY)
    .map(({ id, slug, name, kind, status, form_url }) => ({ id, slug, name, kind, status, form_url }))
});

// Only links that open a form for the people filling it in. The address of the editing page is the
// usual mistake (students would see "You need permission"), so it gets its own message.
function cleanFormUrl(raw) {
  let v = text(raw, 1000);
  if (!v) return null;
  if (!/^[a-z]+:/i.test(v)) v = `https://${v}`;
  let u;
  try { u = new URL(v); } catch { throw httpError(400, 'That is not a web address. Paste the link from Google Forms.'); }
  u.protocol = u.protocol === 'http:' ? 'https:' : u.protocol;
  const plain = u.protocol === 'https:' && !u.username && !u.password && !u.port;
  if (plain && u.hostname === 'forms.gle' && /^\/[\w-]+\/?$/.test(u.pathname)) return u.href;
  if (plain && u.hostname === 'docs.google.com' && u.pathname.startsWith('/forms/')) {
    if (/\/viewform\/?$/.test(u.pathname)) return u.href;
    throw httpError(400, 'That link is for editing the form, so students could not open it. In Google Forms, copy the responder link from the Send or Share button.');
  }
  throw httpError(400, 'Use a Google Forms link. It starts with https://forms.gle/ or https://docs.google.com/forms/');
}

studentStaffRoutes.get('/google-forms', wrap(async (req, res) => {
  res.json(await formsView());
}));

studentStaffRoutes.put('/google-forms', wrap(async (req, res) => {
  if (typeof req.body?.on !== 'boolean') throw httpError(400, 'Send on: true or false.');
  await setGoogleFormsOn(req.body.on);
  write({ req, event: 'staff_action', target: `Google Forms for ${labelOf(FORM_CATEGORY)} events switched ${req.body.on ? 'on' : 'off'}` });
  res.json(await formsView());
}));

studentStaffRoutes.put('/google-forms/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const url = cleanFormUrl(req.body?.form_url);
  const row = await one(
    'UPDATE events SET form_url = $1 WHERE id = $2 AND slug IS NOT NULL AND category = $3 RETURNING name',
    [url, id, FORM_CATEGORY]
  );
  if (!row) throw httpError(404, 'Event not found. Refresh the page.');
  write({ req, event: 'staff_action', target: url ? `Google Form link saved: ${row.name}` : `Google Form link removed: ${row.name}` });
  res.json(await formsView());
}));

studentStaffRoutes.use(exposeErrors);
