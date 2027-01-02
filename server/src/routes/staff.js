import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { one, many, exec, DEPARTMENTS, LEVELS } from '../db.js';
import { requireRole, revokeStaffSessions } from '../security.js';
import { listDevices, createDeviceLink, LINK_MINUTES } from '../staffSecurity.js';
import { write } from '../tracking.js';
import { staffSummary, staffDetail, activityDays } from '../staffActivity.js';
import { clean, isEmail, strs, mediaMagicOk } from '../validate.js';
import { wrap } from '../contingentShared.js';
import { EMAIL_TYPES, ALERT_EMAIL, mailEnabled, emailTypesOff, setEmailTypeOn } from '../mailer.js';
import { getVhods, saveVhodOrder } from '../vhods.js';
import { cleanIp, plainIp, loadBlocked } from '../ipBlock.js';
import { locate, geoAvailable } from '../geo.js';
import {
  listFestEvents, listOlderEvents, toEvent, freeSlug, syncSignups, CATEGORY_ORDER, TIERS, EVENT_STATUSES
} from '../festEvents.js';
import { capUsage } from '../caps.js';

const router = Router();

// College registrations, CL / ACL logins and the Excel download live in routes/contingentAdmin.js
// (mounted at /api/staff/contingent).

// Each team login is a department's HOD (role = the department). Departments and the tabs they open:
//   events     Contact queries (CL / ACL), Events & rules
//   marketing  Contact queries (sponsors), Sponsors
//   finance    Contact queries (sponsors)
//   media      Past sessions: photo & video
//   pr         Colleges & contingents, Student registrations
// Contact queries each department can see: "event" = CL / ACL queries, "sponsor" = sponsor queries
const QUERY_KINDS = { cp: ['event', 'sponsor'], events: ['event'], marketing: ['sponsor'], finance: ['sponsor'] };
const QUERY_ROLES = Object.keys(QUERY_KINDS);
const placeholders = (arr, start = 1) => arr.map((_, i) => `$${i + start}`).join(',');

// Every :id in this router must be a plain positive number (bad ids get a 400, not a database error)
router.param('id', (req, res, next, value) => {
  if (!/^[1-9][0-9]{0,9}$/.test(value)) return res.status(400).json({ error: 'Invalid id.' });
  next();
});

const mediaDir = path.resolve('uploads/media');
fs.mkdirSync(mediaDir, { recursive: true });
// The saved file's extension comes from the checked type, NEVER from the uploaded file name,
// so a file called "x.html" can't be served back as a web page from /uploads.
const MEDIA_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/webm': '.webm' };
const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: mediaDir,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + MEDIA_EXT[file.mimetype])
  }),
  limits: { fileSize: 100 * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => cb(null, Boolean(MEDIA_EXT[file.mimetype]))
});

// ---------- Contact queries ----------
router.get('/queries', requireRole(...QUERY_ROLES), wrap(async (req, res) => {
  const kinds = QUERY_KINDS[req.user.role];
  res.json(await many(
    `SELECT id, kind, name, email, phone, org, subject, message, routed_to, status, created_at
     FROM contact_queries WHERE kind IN (${placeholders(kinds)}) ORDER BY created_at DESC LIMIT 200`,
    kinds
  ));
}));

router.patch('/queries/:id', requireRole(...QUERY_ROLES), wrap(async (req, res) => {
  const status = clean(req.body.status, 20);
  if (!['new', 'in_progress', 'resolved'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const row = await one('SELECT kind FROM contact_queries WHERE id = $1', [Number(req.params.id)]);
  if (!row) return res.status(404).json({ error: 'Not found' });
  if (!QUERY_KINDS[req.user.role].includes(row.kind)) return res.status(403).json({ error: 'Not your query' });
  await exec('UPDATE contact_queries SET status = $1 WHERE id = $2', [status, Number(req.params.id)]);
  write({ req, event: 'staff_action', target: `query ${req.params.id} → ${status}` });
  res.json({ ok: true });
}));

// ---------- Events & rules (CP and the Events department) ----------
// The events on the public Events page (see festEvents.js). Changes show on the page straight away.
const EVENT_EDITORS = ['cp', 'events'];

function eventFields(b) {
  const f = {
    name: clean(b.name, 120),
    cat: CATEGORY_ORDER.includes(b.cat) ? b.cat : '',
    tier: TIERS.includes(b.tier) ? b.tier : '',
    kind: clean(b.kind, 60),
    hook: clean(b.hook, 240),
    facts: strs(b.facts, 8, 120),
    about: clean(b.about, 2000),
    rules: strs(b.rules, 30, 600),
    podium: Number(b.podium) === 2 ? 2 : 3,
    status: EVENT_STATUSES.includes(b.status) ? b.status : 'open',
    event_date: clean(b.event_date, 60),
    venue: clean(b.venue, 120),
    sort: Number.isSafeInteger(Number(b.sort)) ? Math.max(0, Math.min(100000, Number(b.sort))) : 0
  };
  if (f.name.length < 2) return { error: 'Give the event a name.' };
  if (!f.cat) return { error: 'Choose a category.' };
  if (!f.tier) return { error: 'Choose a tier (Flagship, Tier 1 or Tier 2).' };
  if (f.hook.length < 5) return { error: 'Write the one-line hook shown on the event card.' };
  if (!f.rules.length) return { error: 'Add at least one rule (one per line).' };
  return { f };
}

const eventValues = (f) => [
  f.cat, f.name, f.kind || null, f.tier, f.hook, JSON.stringify(f.facts), f.about,
  JSON.stringify(f.rules), f.podium, f.status, f.event_date || null, f.sort, Date.now(), f.venue || null
];

router.get('/events', requireRole(...EVENT_EDITORS), wrap(async (req, res) => {
  res.json({ events: await listFestEvents(), older: await listOlderEvents() });
}));

// How full every event with a cap is (caps.js). PR sees it too, in "Student registrations".
router.get('/caps', requireRole('cp', 'events', 'pr'), wrap(async (req, res) => {
  const [events, caps] = await Promise.all([listFestEvents(), capUsage()]);
  res.json(events.filter((e) => caps.has(String(e.id)))
    .map((e) => ({ id: e.id, category: e.category, ...caps.get(String(e.id)) })));
}));

router.post('/events', requireRole(...EVENT_EDITORS), wrap(async (req, res) => {
  const { f, error } = eventFields(req.body || {});
  if (error) return res.status(400).json({ error });
  if (!req.body.sort) {
    // New events go to the end of their category
    f.sort = ((await one('SELECT max(sort)::int AS s FROM events WHERE category = $1 AND slug IS NOT NULL', [f.cat]))?.s || 0) + 10;
  }
  const slug = await freeSlug(f.name);
  const row = await one(
    `INSERT INTO events (category, name, kind, tier, hook, facts_json, about, rules_json, podium, status, event_date, sort, updated_at, venue, slug)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [...eventValues(f), slug]
  );
  write({ req, event: 'staff_action', target: `event created: ${f.name}` });
  res.json(toEvent(row));
}));

router.put('/events/:id', requireRole(...EVENT_EDITORS), wrap(async (req, res) => {
  const { f, error } = eventFields(req.body || {});
  if (error) return res.status(400).json({ error });
  const row = await one(
    `UPDATE events SET category=$1, name=$2, kind=$3, tier=$4, hook=$5, facts_json=$6, about=$7, rules_json=$8,
            podium=$9, status=$10, event_date=$11, sort=$12, updated_at=$13, venue=$14
      WHERE id=$15 AND slug IS NOT NULL RETURNING *`,
    [...eventValues(f), Number(req.params.id)]
  );
  if (!row) return res.status(404).json({ error: 'Event not found. Refresh the page.' });
  const ev = toEvent(row);
  await syncSignups(ev); // student sign-ups show the new name and category
  write({ req, event: 'staff_action', target: `event updated: ${f.name}` });
  res.json(ev);
}));

// ---------- Media upload (CP and media team) ----------
// season: which past season the photo / video belongs to (1, 2, 3...). featured: show in Highlights.
const MAX_SEASON = 20;
const seasonOf = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isInteger(n) && n >= 1 && n <= MAX_SEASON ? n : null;
};
const isOn = (v) => v === true || v === 'true' || v === '1' || v === 'on';

router.post('/media', requireRole('cp', 'media'), (req, res, next) => {
  mediaUpload.single('file')(req, res, (err) => {
    if (err) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Files must be 100 MB or smaller.' : 'Upload failed.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose a photo or video (JPG, PNG, WEBP, MP4 or WEBM).' });
    // Check the real file contents, not just the type the browser claimed
    if (!mediaMagicOk(req.file.path, req.file.mimetype)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'That file is not a real JPG, PNG, WEBP, MP4 or WEBM.' });
    }
    const title = clean(req.body.title, 120) || 'Untitled';
    const kind = ['video', 'photo', 'winner'].includes(req.body.kind) ? req.body.kind : 'photo';
    const season = seasonOf(req.body.season);
    exec(
      `INSERT INTO media (title, kind, year, season, featured, file_url, uploaded_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [title, kind, clean(req.body.year, 4), season, isOn(req.body.featured),
        `/uploads/media/${req.file.filename}`, req.user.sub, Date.now()]
    ).then(() => {
      write({ req, event: 'staff_action', target: `media uploaded: ${title}${season ? ` (season ${season})` : ''}` });
      res.json({ ok: true });
    }).catch(next);
  });
});

// ---------- Members and sponsors ----------
router.get('/members', requireRole('cp'), wrap(async (req, res) => {
  res.json(await many('SELECT * FROM members ORDER BY sort, id'));
}));

// Team chart: every new member is a HOD, Manager or Member of a department, e.g. "Events HOD".
// The full title goes in "role", which the contact form matches ("Events HOD", "Marketing HOD"...).
const MEMBER_LEVELS = ['HOD', 'Manager', 'Member'];
function memberTitle(b) {
  const department = clean(b.department, 40).replace(/\s+/g, ' ');
  const level = MEMBER_LEVELS.find((l) => l.toLowerCase() === String(b.level || '').toLowerCase());
  if (department.length < 2) return { error: 'Enter the department, for example Events or Marketing.' };
  if (!level) return { error: 'Choose HOD, Manager or Member.' };
  return { department, level, role: `${department} ${level}` };
}

router.post('/members', requireRole('cp'), wrap(async (req, res) => {
  const team = req.body.team === 'web' ? 'web' : 'core';
  const name = clean(req.body.name, 80);
  const t = memberTitle(req.body);
  const email = clean(req.body.email, 254).toLowerCase();
  const parentId = req.body.parent_id ? Number(req.body.parent_id) : null;
  if (t.error) return res.status(400).json({ error: t.error });
  if (!name) return res.status(400).json({ error: 'Name is required.' });
  if (email && !isEmail(email)) return res.status(400).json({ error: 'Invalid email' });
  if (parentId !== null && !Number.isSafeInteger(parentId)) return res.status(400).json({ error: 'Invalid parent member.' });
  if (parentId && !(await one('SELECT id FROM members WHERE id = $1', [parentId]))) {
    return res.status(400).json({ error: 'Parent member not found.' });
  }
  await exec('INSERT INTO members (team, name, role, department, level, email, parent_id, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [team, name, t.role, t.department, t.level, email || null, parentId, Date.now() % 100000]);
  write({ req, event: 'staff_action', target: `member added: ${t.role}` });
  res.json({ ok: true });
}));

// Name and email can always change. Department and level are changed only when both are sent,
// so a leadership title such as "Chairperson (CP)" stays as it is.
router.put('/members/:id', requireRole('cp'), wrap(async (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 254).toLowerCase();
  if (!name) return res.status(400).json({ error: 'Name is required.' });
  if (email && !isEmail(email)) return res.status(400).json({ error: 'Invalid email' });
  const retitle = 'department' in req.body || 'level' in req.body;
  const t = retitle ? memberTitle(req.body) : {};
  if (t.error) return res.status(400).json({ error: t.error });
  const r = await exec(
    `UPDATE members SET name = $1, email = $2,
            role = COALESCE($3, role), department = COALESCE($4, department), level = COALESCE($5, level)
      WHERE id = $6`,
    [name, email || null, t.role || null, t.department || null, t.level || null, Number(req.params.id)]
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Member not found' });
  write({ req, event: 'staff_action', target: `member ${req.params.id} updated` });
  res.json({ ok: true });
}));


// ---------- Team logins (CP creates an HOD login for a department) ----------
router.get('/accounts', requireRole('cp'), wrap(async (req, res) => {
  res.json(await many(
    `SELECT id, name, email, role, level, totp_enabled FROM users WHERE role <> 'student'
      ORDER BY role = 'cp' DESC, role, array_position($1::text[], level), name`,
    [LEVELS]
  ));
}));

const loginErr = (role) => (DEPARTMENTS.includes(role) ? '' : 'Choose a department.');
const LOGIN_LEVEL = 'hod'; // every team login is an HOD

router.post('/accounts', requireRole('cp'), wrap(async (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 254).toLowerCase();
  const role = req.body.role;
  const level = LOGIN_LEVEL;
  const password = String(req.body.password || '');
  const bad = loginErr(role);
  if (bad) return res.status(400).json({ error: bad });
  if (!isEmail(email) || name.length < 2) return res.status(400).json({ error: 'Name and valid email are required.' });
  if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Team passwords must be 10 to 128 characters.' });
  if (await one('SELECT id FROM users WHERE email = $1', [email])) return res.status(409).json({ error: 'Email already used.' });
  if (await one('SELECT id FROM college_accounts WHERE lower(email) = $1', [email])) {
    return res.status(409).json({ error: 'This email is already a CL / ACL login.' });
  }
  await exec(
    'INSERT INTO users (name, email, password_hash, role, level, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
    [name, email, await bcrypt.hash(password, 12), role, level, Date.now()]
  );
  write({ req, event: 'staff_action', target: `team login created: ${role} ${level}` });
  res.json({ ok: true });
}));

// ---------- Full CRUD: read, update, delete (CP) ----------

// Events: delete (college registrations for it are removed automatically;
// student sign-ups from the Events page stay in the Student registrations tab)
router.delete('/events/:id', requireRole(...EVENT_EDITORS), wrap(async (req, res) => {
  const row = await one('DELETE FROM events WHERE id = $1 RETURNING name', [Number(req.params.id)]);
  if (!row) return res.status(404).json({ error: 'Event not found' });
  write({ req, event: 'staff_action', target: `event deleted: ${row.name}` });
  res.json({ ok: true });
}));

// ---------- Sponsors: add, read, change, delete (CP and Marketing) ----------
// Each sponsor: tier, name, an optional logo and a position (smaller first on the Sponsors page).
// Logos: JPG, PNG or WEBP up to 2 MB, checked by their real contents and saved under a random name in
// uploads/sponsors. No SVG: an SVG file can carry script.
const sponsorDir = path.resolve('uploads/sponsors');
fs.mkdirSync(sponsorDir, { recursive: true });
const LOGO_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const LOGO_MB = 2;
const logoUpload = multer({
  storage: multer.diskStorage({
    destination: sponsorDir,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + LOGO_EXT[file.mimetype])
  }),
  limits: { fileSize: LOGO_MB * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => cb(null, Boolean(LOGO_EXT[file.mimetype]))
});
// Runs the upload, then the handler with req.logoUrl set when a good logo came with the request
const withLogo = (handler) => (req, res, next) => {
  logoUpload.single('logo')(req, res, (err) => {
    if (err) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `Logos must be ${LOGO_MB} MB or smaller.` : 'Upload failed.' });
    }
    if (req.file && !mediaMagicOk(req.file.path, req.file.mimetype)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'That logo is not a real JPG, PNG or WEBP.' });
    }
    req.logoUrl = req.file ? `/uploads/sponsors/${req.file.filename}` : null;
    Promise.resolve(handler(req, res)).catch((e) => {
      if (req.file) fs.unlink(req.file.path, () => {});
      next(e);
    });
  });
};
const dropLogo = (url) => {
  if (!url) return;
  const file = path.resolve('uploads', String(url).replace(/^\/uploads\//, ''));
  if (file.startsWith(sponsorDir + path.sep)) fs.unlink(file, () => {});
};
const sponsorFields = (body) => ({
  tier: clean(body.tier, 60),
  name: clean(body.name, 100),
  role: clean(body.role, 60) || null, // partner title, e.g. "Study Abroad Partner"
  sort: Number.isSafeInteger(Number(body.sort)) && body.sort !== '' && body.sort != null ? Math.max(0, Math.min(999, Number(body.sort))) : null
});

router.get('/sponsors', requireRole('cp', 'marketing'), wrap(async (req, res) => {
  res.json(await many('SELECT id, tier, name, role, sort, logo_url FROM sponsors ORDER BY sort, id'));
}));

router.post('/sponsors', requireRole('cp', 'marketing'), withLogo(async (req, res) => {
  const { tier, name, role, sort } = sponsorFields(req.body);
  if (!tier || !name) {
    dropLogo(req.logoUrl);
    return res.status(400).json({ error: 'Tier and name are required.' });
  }
  await exec('INSERT INTO sponsors (tier, name, role, sort, logo_url) VALUES ($1,$2,$3,$4,$5)', [tier, name, role, sort ?? 99, req.logoUrl]);
  write({ req, event: 'staff_action', target: `sponsor added: ${name}${req.logoUrl ? ' (with logo)' : ''}` });
  res.json({ ok: true });
}));

// Change tier, name, partner title, position; a new logo replaces the old one; remove_logo=1 takes the logo away
router.put('/sponsors/:id', requireRole('cp', 'marketing'), withLogo(async (req, res) => {
  const { tier, name, role, sort } = sponsorFields(req.body);
  const row = await one('SELECT logo_url FROM sponsors WHERE id = $1', [Number(req.params.id)]);
  if (!row) {
    dropLogo(req.logoUrl);
    return res.status(404).json({ error: 'Sponsor not found' });
  }
  if (!tier || !name) {
    dropLogo(req.logoUrl);
    return res.status(400).json({ error: 'Tier and name are required.' });
  }
  const removing = req.body.remove_logo === '1' || req.body.remove_logo === true;
  const logo = req.logoUrl || (removing ? null : row.logo_url);
  await exec('UPDATE sponsors SET tier = $1, name = $2, role = $3, sort = COALESCE($4, sort), logo_url = $5 WHERE id = $6',
    [tier, name, role, sort, logo, Number(req.params.id)]);
  if (row.logo_url && row.logo_url !== logo) dropLogo(row.logo_url);
  write({ req, event: 'staff_action', target: `sponsor ${req.params.id} updated: ${name}${req.logoUrl ? ', new logo' : removing ? ', logo removed' : ''}` });
  res.json({ ok: true });
}));

router.delete('/sponsors/:id', requireRole('cp', 'marketing'), wrap(async (req, res) => {
  const row = await one('DELETE FROM sponsors WHERE id = $1 RETURNING name, logo_url', [Number(req.params.id)]);
  if (!row) return res.status(404).json({ error: 'Sponsor not found' });
  dropLogo(row.logo_url);
  write({ req, event: 'staff_action', target: `sponsor deleted: ${row.name}` });
  res.json({ ok: true });
}));

// Past chairpersons on /archive: { names: { "s2-a": "Full name" } }. An empty name goes back to the name
// written in client/src/pastChairs.js. The photos themselves are listed in that file.
const CHAIR_ID = /^s[1-9]-[a-z]$/;
router.put('/past-chairs', requireRole('cp'), wrap(async (req, res) => {
  const names = req.body?.names || {};
  const themes = req.body?.themes || {};
  if ([names, themes].some((x) => typeof x !== 'object' || Array.isArray(x))) return res.status(400).json({ error: 'Nothing to save.' });
  const list = Object.entries(names).map(([photo, name]) => [photo, clean(name, 60).replace(/\s+/g, ' ')]);
  const themeList = Object.entries(themes).map(([season, theme]) => [Number(season), clean(theme, 80).replace(/\s+/g, ' ')]);
  if ((!list.length && !themeList.length) || list.length > 40 || themeList.length > 20) return res.status(400).json({ error: 'Nothing to save.' });
  if (themeList.some(([n]) => !Number.isInteger(n) || n < 1 || n > 20)) return res.status(400).json({ error: 'Unknown season.' });
  for (const [season, theme] of themeList) {
    if (theme) await exec('INSERT INTO season_themes (season, theme) VALUES ($1, $2) ON CONFLICT (season) DO UPDATE SET theme = EXCLUDED.theme', [season, theme]);
    else await exec('DELETE FROM season_themes WHERE season = $1', [season]);
  }
  if (list.some(([photo]) => !CHAIR_ID.test(photo))) return res.status(400).json({ error: 'Unknown photo.' });
  for (const [photo, name] of list) {
    if (name) await exec('INSERT INTO past_chairs (photo, name) VALUES ($1, $2) ON CONFLICT (photo) DO UPDATE SET name = EXCLUDED.name', [photo, name]);
    else await exec('DELETE FROM past_chairs WHERE photo = $1', [photo]);
  }
  const did = [...list.map(([p, n]) => `${p} = ${n || 'reset'}`), ...themeList.map(([n, t]) => `season ${n} theme = ${t || 'removed'}`)];
  write({ req, event: 'staff_action', target: `Past chairpersons: ${did.join(', ')}`.slice(0, 300) });
  const [rows, saved] = await Promise.all([many('SELECT photo, name FROM past_chairs'), many('SELECT season, theme FROM season_themes')]);
  res.json({
    names: Object.fromEntries(rows.map((r) => [r.photo, r.name])),
    themes: Object.fromEntries(saved.map((r) => [r.season, r.theme]))
  });
}));

// Vice HODs on /members: { names: { "events-09312": "Full name" }, order: ["events-09363", "events-09312", ...] }.
// Send either or both. An empty name removes it. The photos themselves are listed in client/src/vhods.js.
const PHOTO_ID = /^[a-z]{2,20}-[0-9]{1,6}$/;
router.put('/vhods', requireRole('cp'), wrap(async (req, res) => {
  const { names = {}, order } = req.body || {};
  if (!names || typeof names !== 'object' || Array.isArray(names)) return res.status(400).json({ error: 'Nothing to save.' });
  const list = Object.entries(names).map(([photo, name]) => [photo, clean(name, 60).replace(/\s+/g, ' ')]);
  if (order !== undefined && !Array.isArray(order)) return res.status(400).json({ error: 'Nothing to save.' });
  const ids = order ? [...new Set(order)] : [];
  if ((!list.length && !ids.length) || list.length > 100 || ids.length > 100) return res.status(400).json({ error: 'Nothing to save.' });
  if ([...list.map(([photo]) => photo), ...ids].some((photo) => typeof photo !== 'string' || !PHOTO_ID.test(photo))) {
    return res.status(400).json({ error: 'Unknown photo.' });
  }
  for (const [photo, name] of list) {
    if (name) await exec('INSERT INTO vhods (photo, name) VALUES ($1, $2) ON CONFLICT (photo) DO UPDATE SET name = EXCLUDED.name', [photo, name]);
    else await exec('DELETE FROM vhods WHERE photo = $1', [photo]);
  }
  if (ids.length) await saveVhodOrder(ids);
  const did = [list.map(([photo, name]) => `${photo} = ${name || 'removed'}`).join(', '), ids.length ? 'order changed' : ''].filter(Boolean).join('; ');
  write({ req, event: 'staff_action', target: `Vice Heads of Department: ${did}`.slice(0, 300) });
  res.json(await getVhods());
}));

// Members: delete (members who reported to this person move to the top of the chart)
router.delete('/members/:id', requireRole('cp'), wrap(async (req, res) => {
  const r = await exec('DELETE FROM members WHERE id = $1', [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Member not found' });
  write({ req, event: 'staff_action', target: `member ${req.params.id} deleted` });
  res.json({ ok: true });
}));

// Contact queries: delete (CP only)
router.delete('/queries/:id', requireRole('cp'), wrap(async (req, res) => {
  const r = await exec('DELETE FROM contact_queries WHERE id = $1', [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Query not found' });
  write({ req, event: 'staff_action', target: `query ${req.params.id} deleted` });
  res.json({ ok: true });
}));

// Media: read, update (title, type, year), delete (also removes the file)
router.get('/media', requireRole('cp', 'media'), wrap(async (req, res) => {
  res.json(await many(
    'SELECT id, title, kind, year, season, featured, file_url FROM media ORDER BY season NULLS LAST, created_at DESC'
  ));
}));

router.put('/media/:id', requireRole('cp', 'media'), wrap(async (req, res) => {
  const title = clean(req.body.title, 120);
  const kind = ['video', 'photo', 'winner'].includes(req.body.kind) ? req.body.kind : 'photo';
  if (!title) return res.status(400).json({ error: 'Title is required.' });
  // season / featured are changed only when sent, so older forms can't wipe them
  const hasSeason = 'season' in req.body;
  const hasFeatured = 'featured' in req.body;
  const r = await exec(
    `UPDATE media SET title = $1, kind = $2, year = $3,
            season   = CASE WHEN $4::boolean THEN $5::int ELSE season END,
            featured = CASE WHEN $6::boolean THEN $7::boolean ELSE featured END
      WHERE id = $8`,
    [title, kind, clean(req.body.year, 4), hasSeason, seasonOf(req.body.season), hasFeatured,
      isOn(req.body.featured), Number(req.params.id)]
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Media not found' });
  write({ req, event: 'staff_action', target: `media ${req.params.id} updated` });
  res.json({ ok: true });
}));

router.delete('/media/:id', requireRole('cp', 'media'), wrap(async (req, res) => {
  const row = await one('SELECT file_url FROM media WHERE id = $1', [Number(req.params.id)]);
  if (!row) return res.status(404).json({ error: 'Media not found' });
  await exec('DELETE FROM media WHERE id = $1', [Number(req.params.id)]);
  const file = path.resolve('uploads', row.file_url.replace(/^\/uploads\//, ''));
  if (file.startsWith(mediaDir + path.sep)) fs.unlink(file, () => {});
  write({ req, event: 'staff_action', target: `media ${req.params.id} deleted` });
  res.json({ ok: true });
}));

// Team logins: update (name, email, role, optional new password) and delete. The CP login cannot be changed here.
router.put('/accounts/:id', requireRole('cp'), wrap(async (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 254).toLowerCase();
  const role = req.body.role;
  const level = LOGIN_LEVEL;
  const password = String(req.body.password || '');
  const bad = loginErr(role);
  if (bad) return res.status(400).json({ error: bad });
  if (name.length < 2 || !isEmail(email)) return res.status(400).json({ error: 'Name and valid email are required.' });
  if (password && password.length < 10) return res.status(400).json({ error: 'New password must be at least 10 characters.' });
  if (password.length > 128) return res.status(400).json({ error: 'Password must be 128 characters or fewer.' });
  const taken = await one('SELECT id FROM users WHERE email = $1 AND id <> $2', [email, Number(req.params.id)]);
  if (taken) return res.status(409).json({ error: 'Email already used.' });
  if (await one('SELECT id FROM college_accounts WHERE lower(email) = $1', [email])) {
    return res.status(409).json({ error: 'This email is already a CL / ACL login.' });
  }
  const hash = password ? await bcrypt.hash(password, 12) : null;
  // A new password also signs that person out everywhere (token_version + 1)
  const r = await exec(
    `UPDATE users SET name = $1, email = $2, role = $3, level = $6, password_hash = COALESCE($4, password_hash),
            token_version = token_version + CASE WHEN $4::text IS NULL THEN 0 ELSE 1 END
     WHERE id = $5 AND role <> 'cp' AND role <> 'student'`,
    [name, email, role, hash, Number(req.params.id), level]
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Team login not found' });
  write({ req, event: 'staff_action', target: `team login ${req.params.id} updated` });
  res.json({ ok: true });
}));

// Lost phone: turn two-factor off for a team login. They set it up again at their next sign-in, and
// every open session of theirs ends. The CP's own is reset on the server: src/scripts/resetStaff2fa.js
router.post('/accounts/:id/reset-2fa', requireRole('cp'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const r = await exec(
    `UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled = false, totp_last_step = 0
      WHERE id = $1 AND role <> 'cp' AND role <> 'student'`,
    [id]
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Team login not found' });
  await revokeStaffSessions(id);
  write({ req, event: 'staff_action', target: `team login ${id}: two-factor reset` });
  res.json({ ok: true });
}));

// ---------- Trusted devices (CP only): browsers that may open the Core login and the dashboard ----------
router.get('/devices', requireRole('cp'), wrap(async (req, res) => {
  res.json({ ...(await listDevices()), current: req.deviceId || null, linkMinutes: LINK_MINUTES });
}));

router.post('/devices/links', requireRole('cp'), wrap(async (req, res) => {
  const label = clean(req.body?.label, 80);
  if (label.length < 2) return res.status(400).json({ error: 'Give the device a name, for example "Riya\'s phone".' });
  const link = await createDeviceLink(label, req.user.sub);
  const site = (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  write({ req, event: 'staff_action', target: `device link made: ${label}` });
  res.json({ url: `${site}/device/${link.token}`, expiresAt: link.expiresAt });
}));

router.delete('/devices/links/:id', requireRole('cp'), wrap(async (req, res) => {
  const r = await exec('UPDATE device_links SET cancelled_at = now() WHERE id = $1 AND used_at IS NULL AND cancelled_at IS NULL', [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'That link is already used, cancelled or gone.' });
  write({ req, event: 'staff_action', target: `device link ${req.params.id} cancelled` });
  res.json({ ok: true });
}));

// Never the last one: with no device left the lock would switch itself off
router.delete('/devices/:id', requireRole('cp'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const left = await one('SELECT count(*)::int AS n FROM trusted_devices WHERE revoked_at IS NULL AND id <> $1', [id]);
  if (!left.n) return res.status(409).json({ error: 'This is the last trusted device. Add another device first, then remove this one.' });
  const r = await one('UPDATE trusted_devices SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING label', [id]);
  if (!r) return res.status(404).json({ error: 'Device not found.' });
  write({ req, event: 'staff_action', target: `trusted device removed: ${r.label}` });
  res.json({ ok: true });
}));

router.delete('/accounts/:id', requireRole('cp'), wrap(async (req, res) => {
  const r = await exec("DELETE FROM users WHERE id = $1 AND role <> 'cp' AND role <> 'student'", [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Team login not found' });
  write({ req, event: 'staff_action', target: `team login ${req.params.id} deleted` });
  res.json({ ok: true });
}));

// ---------- Emails (CP only): how many were sent, of which kind, and an on / off switch per kind ----------
router.get('/emails', requireRole('cp'), wrap(async (req, res) => {
  const off = await emailTypesOff();
  const [byType, byDay, recent] = await Promise.all([
    many(`SELECT type, status, count(*)::int AS n FROM email_log GROUP BY type, status`),
    many(
      `SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, count(*)::int AS n
         FROM email_log WHERE status = 'sent' AND created_at > now() - interval '14 days'
        GROUP BY day ORDER BY day`
    ),
    many(`SELECT id, created_at, type, tag, recipient, subject, status, error FROM email_log ORDER BY created_at DESC LIMIT 200`)
  ]);
  const counts = {};
  for (const r of byType) {
    counts[r.type] ||= { sent: 0, failed: 0, off: 0, not_set_up: 0 };
    counts[r.type][r.status] = r.n;
  }
  res.json({
    enabled: mailEnabled,
    alertEmail: ALERT_EMAIL,
    types: Object.entries(EMAIL_TYPES).map(([type, label]) => ({
      type, label, on: !off.has(type), ...(counts[type] || { sent: 0, failed: 0, off: 0, not_set_up: 0 })
    })),
    byDay,
    recent
  });
}));

// ---------- Password resets (CP only): CL / ACL "Forgot password" requests (routes/college.js) ----------
// Each row's result: done, pending (code sent, still working), expired, locked (5 wrong codes),
// replaced (a newer code was asked for), no_account (nobody is registered with that email).
const RESET_RESULT_SQL = `CASE WHEN r.status = 'pending' AND r.expires_at < now() THEN 'expired' ELSE r.status END`;
router.get('/password-resets', requireRole('cp'), wrap(async (req, res) => {
  const [totals, byDay, recent] = await Promise.all([
    many(`SELECT ${RESET_RESULT_SQL} AS result, count(*)::int AS n FROM password_resets r GROUP BY result`),
    many(
      `SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
              count(*)::int AS asked, count(*) FILTER (WHERE status = 'done')::int AS done
         FROM password_resets WHERE created_at > now() - interval '14 days'
        GROUP BY day ORDER BY day`
    ),
    many(
      `SELECT r.id, r.created_at, r.email, r.attempts, r.used_at, r.ip, ${RESET_RESULT_SQL} AS result,
              a.role, a.name, c.name AS college, c.cc_code
         FROM password_resets r
         LEFT JOIN college_accounts a ON a.id = r.account_id
         LEFT JOIN colleges c ON c.id = a.college_id
        ORDER BY r.created_at DESC LIMIT 200`
    )
  ]);
  const off = await emailTypesOff();
  res.json({
    emailOn: mailEnabled && !off.has('password_reset'),
    totals: Object.fromEntries(totals.map((t) => [t.result, t.n])),
    byDay,
    recent
  });
}));

router.put('/emails/types', requireRole('cp'), wrap(async (req, res) => {
  const type = String(req.body?.type || '');
  if (!EMAIL_TYPES[type]) return res.status(400).json({ error: 'Unknown email type.' });
  if (typeof req.body?.on !== 'boolean') return res.status(400).json({ error: 'Send on: true or false.' });
  await setEmailTypeOn(type, req.body.on);
  write({ req, event: 'staff_action', target: `Emails "${type}" switched ${req.body.on ? 'on' : 'off'}` });
  res.json({ ok: true });
}));

// ---------- Today's visits (CP only): from 12 am to 12 am India time, starts again at zero every midnight ----------
const IST_MS = 5.5 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;
/** Start of today in India (12:00 am IST), as a timestamp in ms. */
function istMidnight(now = Date.now()) {
  const ist = new Date(now + IST_MS);
  return Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_MS;
}

router.get('/today', requireRole('cp'), wrap(async (req, res) => {
  const now = Date.now();
  const start = istMidnight(now);
  const end = start + 24 * HOUR_MS;
  const yStart = start - 24 * HOUR_MS;
  const sameTimeYesterday = now - 24 * HOUR_MS;
  const [today, yesterday, yesterdaySoFar, hours, pages, signups] = await Promise.all([
    one(`SELECT count(*)::int AS views, count(DISTINCT visitor_id)::int AS visitors
           FROM activity_logs WHERE event = 'page_view' AND ts >= $1 AND ts < $2`, [start, end]),
    one(`SELECT count(*)::int AS views, count(DISTINCT visitor_id)::int AS visitors
           FROM activity_logs WHERE event = 'page_view' AND ts >= $1 AND ts < $2`, [yStart, start]),
    one(`SELECT count(*)::int AS views, count(DISTINCT visitor_id)::int AS visitors
           FROM activity_logs WHERE event = 'page_view' AND ts >= $1 AND ts < $2`, [yStart, sameTimeYesterday]),
    many(`SELECT floor((ts - $1) / ${HOUR_MS})::int AS hour, count(*)::int AS views, count(DISTINCT visitor_id)::int AS visitors
            FROM activity_logs WHERE event = 'page_view' AND ts >= $1 AND ts < $2 GROUP BY hour ORDER BY hour`, [start, end]),
    many(`SELECT path, count(*)::int AS views FROM activity_logs
           WHERE event = 'page_view' AND ts >= $1 AND ts < $2 GROUP BY path ORDER BY views DESC LIMIT 10`, [start, end]),
    one(`SELECT
           (SELECT count(*)::int FROM activity_logs WHERE event = 'student_register' AND ts >= $1 AND ts < $2) AS students,
           (SELECT count(*)::int FROM activity_logs WHERE event = 'register_success' AND ts >= $1 AND ts < $2) AS colleges,
           (SELECT count(*)::int FROM activity_logs WHERE event = 'contact_submit' AND ts >= $1 AND ts < $2) AS queries`, [start, end])
  ]);
  const byHour = Array.from({ length: 24 }, (_, h) => hours.find((x) => x.hour === h) || { hour: h, views: 0, visitors: 0 });
  res.json({ start, end, now, today, yesterday, yesterdaySoFar, byHour, pages, signups });
}));

// ---------- Blocked IPs (CP only): suspicious addresses, block and unblock ----------
// Suspicious = failed sign-ins, security alerts (lockouts, rate limits) or a very high number of
// requests in the last 7 days. Blocking takes effect at once (ipBlock.js).
router.get('/ip-blocks', requireRole('cp'), wrap(async (req, res) => {
  const week = Date.now() - 7 * 24 * 3600 * 1000;
  const day = Date.now() - 24 * 3600 * 1000;
  const [list, failed, alerts, busy] = await Promise.all([
    many(
      `SELECT b.ip, b.reason, b.created_at, b.hits, b.last_seen, u.name AS blocked_by
         FROM blocked_ips b LEFT JOIN users u ON u.id = b.blocked_by ORDER BY b.created_at DESC`
    ),
    many(
      `SELECT ip, count(*)::int AS n, max(ts) AS last FROM activity_logs
        WHERE event IN ('login_failed','login_blocked','register_failed') AND ts > $1 GROUP BY ip`,
      [week]
    ),
    many(`SELECT ip, count(*)::int AS n, max(ts) AS last, (array_agg(kind ORDER BY ts DESC))[1] AS kind
            FROM security_alerts WHERE ts > $1 GROUP BY ip`, [week]),
    many(
      `SELECT ip, count(*)::int AS n, max(ts) AS last FROM activity_logs
        WHERE ts > $1 GROUP BY ip HAVING count(*) > 500 ORDER BY count(*) DESC LIMIT 20`,
      [day]
    )
  ]);
  const blockedSet = new Set(list.map((b) => b.ip));
  const byIp = new Map();
  const entry = (raw) => {
    const ip = plainIp(raw);
    if (!ip || ip === 'unknown') return null;
    if (!byIp.has(ip)) byIp.set(ip, { ip, failed_logins: 0, alerts: 0, requests_24h: 0, last_alert: '', last: 0 });
    return byIp.get(ip);
  };
  for (const r of failed) { const e = entry(r.ip); if (e) { e.failed_logins += r.n; e.last = Math.max(e.last, r.last); } }
  for (const r of alerts) { const e = entry(r.ip); if (e) { e.alerts += r.n; e.last_alert = r.kind; e.last = Math.max(e.last, r.last); } }
  for (const r of busy) { const e = entry(r.ip); if (e) { e.requests_24h += r.n; e.last = Math.max(e.last, r.last); } }
  const suspicious = [...byIp.values()]
    .map((e) => ({ ...e, blocked: blockedSet.has(e.ip) }))
    .sort((a, b) => (b.alerts * 10 + b.failed_logins) - (a.alerts * 10 + a.failed_logins) || b.requests_24h - a.requests_24h)
    .slice(0, 50);
  res.json({ blocked: list, suspicious, yourIp: plainIp(req.ip) });
}));

router.post('/ip-blocks', requireRole('cp'), wrap(async (req, res) => {
  const ip = cleanIp(req.body?.ip);
  if (!ip) return res.status(400).json({ error: 'Enter a valid IP address, for example 203.0.113.7.' });
  if (ip === plainIp(req.ip)) return res.status(400).json({ error: 'That is your own IP address. Blocking it would lock you out of the site.' });
  const reason = clean(req.body?.reason, 200) || null;
  await exec(
    `INSERT INTO blocked_ips (ip, reason, blocked_by) VALUES ($1, $2, $3)
     ON CONFLICT (ip) DO UPDATE SET reason = COALESCE(EXCLUDED.reason, blocked_ips.reason)`,
    [ip, reason, req.user.sub]
  );
  await loadBlocked();
  write({ req, event: 'staff_action', target: `IP blocked: ${ip}${reason ? ` (${reason})` : ''}` });
  res.json({ ok: true, ip });
}));

router.delete('/ip-blocks/:ip', requireRole('cp'), wrap(async (req, res) => {
  const ip = cleanIp(req.params.ip);
  if (!ip) return res.status(400).json({ error: 'Invalid IP address.' });
  const r = await exec('DELETE FROM blocked_ips WHERE ip = $1', [ip]);
  if (!r.rowCount) return res.status(404).json({ error: 'That IP address is not blocked.' });
  await loadBlocked();
  write({ req, event: 'staff_action', target: `IP unblocked: ${ip}` });
  res.json({ ok: true });
}));

// ---------- Logs and analytics (CP only) ----------
router.get('/logs', requireRole('cp'), wrap(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 200, 500);
  const q = clean(req.query.q, 80);
  const where = q ? 'WHERE l.path ILIKE $1 OR l.ip ILIKE $1 OR l.event ILIKE $1 OR l.role ILIKE $1 OR u.email ILIKE $1' : '';
  const params = q ? [`%${q}%`, limit] : [limit];
  const limitRef = q ? '$2' : '$1';
  res.json(await many(
    `SELECT l.id, l.ts, l.role, l.ip, l.method, l.path, l.status, l.event, l.target, l.user_agent, l.visitor_id,
            u.name AS user_name, u.email AS user_email
     FROM activity_logs l LEFT JOIN users u ON u.id = l.user_id
     ${where} ORDER BY l.ts DESC LIMIT ${limitRef}`,
    params
  ));
}));

// ---------- Staff activity (CP only): who signed in, from where, and what they did (staffActivity.js) ----------
router.get('/staff-activity', requireRole('cp'), wrap(async (req, res) => {
  res.json(await staffSummary(activityDays(req.query.days)));
}));

router.get('/staff-activity/:id', requireRole('cp'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  const d = Number.isSafeInteger(id) && id > 0 ? await staffDetail(id, activityDays(req.query.days), req.query.views === '1') : null;
  if (!d) return res.status(404).json({ error: 'That team login is not there any more.' });
  res.json(d);
}));

router.get('/analytics', requireRole('cp'), wrap(async (req, res) => {
  const day = 24 * 3600 * 1000;
  const now = Date.now();
  const [visitorsToday, pageViews14d, topPages, activeNow, failedLogins24h, suspiciousIps, alerts] = await Promise.all([
    one("SELECT COUNT(DISTINCT visitor_id)::int AS c FROM activity_logs WHERE event = 'page_view' AND ts > $1", [now - day]),
    many(
      `SELECT to_char(to_timestamp(ts / 1000.0) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS views, COUNT(DISTINCT visitor_id)::int AS visitors
       FROM activity_logs WHERE event = 'page_view' AND ts > $1 GROUP BY day ORDER BY day`,
      [now - 14 * day]
    ),
    many("SELECT path, COUNT(*)::int AS views FROM activity_logs WHERE event = 'page_view' GROUP BY path ORDER BY views DESC LIMIT 8"),
    one('SELECT COUNT(DISTINCT user_id)::int AS c FROM activity_logs WHERE user_id IS NOT NULL AND ts > $1', [now - 30 * 60 * 1000]),
    one("SELECT COUNT(*)::int AS c FROM activity_logs WHERE event IN ('login_failed','login_blocked') AND ts > $1", [now - day]),
    many(
      `SELECT ip, COUNT(*)::int AS attempts FROM activity_logs
       WHERE event IN ('login_failed','login_blocked') AND ts > $1 GROUP BY ip ORDER BY attempts DESC LIMIT 5`,
      [now - day]
    ),
    many('SELECT ts, ip, kind, detail FROM security_alerts ORDER BY ts DESC LIMIT 20')
  ]);
  res.json({
    visitorsToday: visitorsToday.c,
    pageViews14d,
    topPages,
    activeNow: activeNow.c,
    failedLogins24h: failedLogins24h.c,
    suspiciousIps,
    alerts
  });
}));

// ---------- Security watch (CP only) ----------
// IP addresses that set off a security alert (or failed sign-ins, refused or blocked requests, or a lot
// of "not found" probing), what each one opened and clicked, roughly where it is (city / state / country,
// looked up on this server: geo.js) and what the server answered. No names or emails are shown:
// a typed email stays out (only clicks keep their label) and emails inside alerts are masked.
const WATCH_DAYS = [1, 7, 30];
const watchSince = (q) => {
  const days = WATCH_DAYS.includes(Number(q)) ? Number(q) : 7;
  return { days, since: Date.now() - days * 24 * 3600 * 1000 };
};
const IP_SQL = (col) => `lower(regexp_replace(${col}, '^::ffff:', '', 'i'))`;
const maskEmails = (s) => String(s || '').replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+)/g, '$1***@$2');
const BOT_RE = /bot|crawl|spider|slurp|curl|wget|python|go-http|node-fetch|axios|java\/|libwww|httpclient|scan|headless/i;

function device(ua) {
  const s = String(ua || '');
  if (!s) return 'Unknown device';
  if (BOT_RE.test(s)) return `Bot or script (${s.split(/[\s/;(]/)[0].slice(0, 30) || 'unknown'})`;
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung Internet'
    : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : 'Other browser';
  const os = /Android/.test(s) ? 'Android phone' : /iPhone|iPad|iPod/.test(s) ? 'iPhone / iPad' : /Windows/.test(s) ? 'Windows'
    : /Mac OS X|Macintosh/.test(s) ? 'Mac' : /CrOS/.test(s) ? 'Chromebook' : /Linux/.test(s) ? 'Linux' : 'Other system';
  return `${browser} on ${os}`;
}

router.get('/security-watch', requireRole('cp'), wrap(async (req, res) => {
  const { days, since } = watchSince(req.query.days);
  const [ips, server, lastError] = await Promise.all([
    many(
      `WITH a AS (
         SELECT ${IP_SQL('ip')} AS ip, count(*)::int AS alerts, max(ts) AS last_alert,
                array_agg(DISTINCT kind) AS kinds
           FROM security_alerts WHERE ts > $1 GROUP BY 1),
       l AS (
         SELECT ${IP_SQL('ip')} AS ip, count(*)::int AS requests,
                count(*) FILTER (WHERE event IN ('login_failed','login_blocked','register_failed'))::int AS failed,
                count(*) FILTER (WHERE status IN (403, 429))::int AS refused,
                count(*) FILTER (WHERE status = 404)::int AS not_found,
                count(*) FILTER (WHERE status >= 500)::int AS errors,
                count(*) FILTER (WHERE event = 'page_view')::int AS page_views,
                count(*) FILTER (WHERE event = 'click')::int AS clicks,
                min(ts) AS first, max(ts) AS last
           FROM activity_logs WHERE ts > $1 GROUP BY 1)
       SELECT COALESCE(l.ip, a.ip) AS ip, COALESCE(a.alerts, 0) AS alerts, COALESCE(a.kinds, '{}') AS kinds,
              COALESCE(l.requests, 0) AS requests, COALESCE(l.failed, 0) AS failed, COALESCE(l.refused, 0) AS refused,
              COALESCE(l.not_found, 0) AS not_found, COALESCE(l.errors, 0) AS errors,
              COALESCE(l.page_views, 0) AS page_views, COALESCE(l.clicks, 0) AS clicks,
              COALESCE(l.first, a.last_alert) AS first, GREATEST(COALESCE(l.last, 0), COALESCE(a.last_alert, 0)) AS last,
              (b.ip IS NOT NULL) AS blocked
         FROM l FULL JOIN a ON a.ip = l.ip
         LEFT JOIN blocked_ips b ON b.ip = COALESCE(l.ip, a.ip)
        WHERE COALESCE(a.alerts, 0) > 0 OR COALESCE(l.failed, 0) > 0 OR COALESCE(l.refused, 0) > 0
              OR COALESCE(l.not_found, 0) >= 20 OR b.ip IS NOT NULL
        ORDER BY 12 DESC
        LIMIT 100`,
      [since]
    ),
    one(
      `SELECT count(*)::int AS requests,
              count(*) FILTER (WHERE status >= 500)::int AS errors,
              count(*) FILTER (WHERE status IN (403, 429))::int AS refused,
              count(*) FILTER (WHERE status = 404)::int AS not_found,
              (SELECT count(*)::int FROM security_alerts WHERE ts > $1) AS alerts
         FROM activity_logs WHERE ts > $1`,
      [since]
    ),
    one(`SELECT ts, method, path, status FROM activity_logs WHERE status >= 500 ORDER BY ts DESC LIMIT 1`)
  ]);
  const geo = await geoAvailable();
  for (const r of ips) {
    r.kinds = r.kinds.map(maskEmails);
    r.location = (await locate(r.ip))?.text || '';
  }
  const mem = process.memoryUsage();
  res.json({
    days,
    geo,
    ips,
    yourIp: plainIp(req.ip),
    server: {
      ...server,
      up_since: Date.now() - Math.round(process.uptime() * 1000),
      memory_mb: Math.round(mem.rss / 1048576),
      last_error: lastError ? { ...lastError, path: maskEmails(lastError.path) } : null
    }
  });
}));

router.get('/security-watch/ip/:ip', requireRole('cp'), wrap(async (req, res) => {
  const ip = cleanIp(req.params.ip);
  if (!ip) return res.status(400).json({ error: 'Invalid IP address.' });
  const { days, since } = watchSince(req.query.days);
  const forms = [ip, `::ffff:${ip}`];
  const [alerts, rows, total, pages, uas, blocked] = await Promise.all([
    many('SELECT ts, kind, detail FROM security_alerts WHERE ip = ANY($1) AND ts > $2 ORDER BY ts DESC LIMIT 100', [forms, since]),
    many(
      `SELECT id, ts, method, path, status, event, role,
              CASE WHEN event = 'click' THEN target END AS clicked
         FROM activity_logs WHERE ip = ANY($1) AND ts > $2 ORDER BY ts DESC LIMIT 400`,
      [forms, since]
    ),
    one('SELECT count(*)::int AS n FROM activity_logs WHERE ip = ANY($1) AND ts > $2', [forms, since]),
    many(
      `SELECT path, count(*)::int AS views, max(ts) AS last FROM activity_logs
        WHERE ip = ANY($1) AND ts > $2 AND event = 'page_view' GROUP BY path ORDER BY views DESC, last DESC LIMIT 50`,
      [forms, since]
    ),
    many(
      `SELECT user_agent, count(*)::int AS n FROM activity_logs
        WHERE ip = ANY($1) AND ts > $2 GROUP BY user_agent ORDER BY n DESC LIMIT 20`,
      [forms, since]
    ),
    one('SELECT reason, created_at, hits, last_seen FROM blocked_ips WHERE ip = $1', [ip])
  ]);
  const devices = new Map();
  for (const u of uas) devices.set(device(u.user_agent), (devices.get(device(u.user_agent)) || 0) + u.n);
  res.json({
    ip,
    days,
    location: await locate(ip),
    geo: await geoAvailable(),
    blocked,
    alerts: alerts.map((a) => ({ ...a, kind: maskEmails(a.kind), detail: maskEmails(a.detail) })),
    pages,
    devices: [...devices].map(([name, n]) => ({ name, n })),
    total: total.n,
    rows: rows.map((r) => ({ ...r, path: maskEmails(r.path), clicked: r.clicked ? maskEmails(r.clicked) : null }))
  });
}));

export default router;