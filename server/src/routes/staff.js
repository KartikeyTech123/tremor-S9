import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { one, many, exec } from '../db.js';
import { requireRole } from '../security.js';
import { write } from '../tracking.js';
import { clean, isEmail, strs, mediaMagicOk } from '../validate.js';
import { wrap } from '../http.js';

const router = Router();

// College registrations, CL / ACL logins and the Excel download live in routes/contingentAdmin.js
// (mounted at /api/staff/contingent).

// Roles the CP can create from the Team logins tab (pr = PR HOD)
const STAFF_ROLES = ['event_hod', 'marketing_hod', 'finance_hod', 'media', 'pr'];
// Contact queries each role can see: "event" = CL / ACL queries, "sponsor" = sponsor queries
const QUERY_KINDS = { cp: ['event', 'sponsor'], event_hod: ['event'], marketing_hod: ['sponsor'], finance_hod: ['sponsor'] };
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

// ---------- Events (CP and Event HOD) ----------
const eventFields = (b) => ({
  name: clean(b.name, 120),
  category: clean(b.category, 40),
  event_date: clean(b.event_date, 60),
  status: ['coming_soon', 'open', 'closed'].includes(b.status) ? b.status : 'coming_soon',
  rules: JSON.stringify(strs(b.rules, 20, 200))
});

router.get('/events', requireRole('cp', 'event_hod'), wrap(async (req, res) => {
  const rows = await many('SELECT * FROM events ORDER BY id');
  res.json(rows.map((e) => ({ ...e, rules: JSON.parse(e.rules_json) })));
}));

router.post('/events', requireRole('cp', 'event_hod'), wrap(async (req, res) => {
  const f = eventFields(req.body);
  if (!f.name) return res.status(400).json({ error: 'Event name is required.' });
  await exec(
    'INSERT INTO events (name, category, event_date, rules_json, status, updated_at) VALUES ($1,$2,$3,$4,$5,$6)',
    [f.name, f.category || 'General', f.event_date, f.rules, f.status, Date.now()]
  );
  write({ req, event: 'staff_action', target: `event created: ${f.name}` });
  res.json({ ok: true });
}));

router.put('/events/:id', requireRole('cp', 'event_hod'), wrap(async (req, res) => {
  const f = eventFields(req.body);
  if (!f.name) return res.status(400).json({ error: 'Event name is required.' });
  const result = await exec(
    'UPDATE events SET name=$1, category=$2, event_date=$3, rules_json=$4, status=$5, updated_at=$6 WHERE id=$7',
    [f.name, f.category, f.event_date, f.rules, f.status, Date.now(), Number(req.params.id)]
  );
  if (!result.rowCount) return res.status(404).json({ error: 'Event not found' });
  write({ req, event: 'staff_action', target: `event updated: ${f.name}` });
  res.json({ ok: true });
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

router.post('/members', requireRole('cp'), wrap(async (req, res) => {
  const team = req.body.team === 'web' ? 'web' : 'core';
  const name = clean(req.body.name, 80);
  const role = clean(req.body.role, 80);
  const email = clean(req.body.email, 254).toLowerCase();
  const parentId = req.body.parent_id ? Number(req.body.parent_id) : null;
  if (!name || !role) return res.status(400).json({ error: 'Name and role are required.' });
  if (email && !isEmail(email)) return res.status(400).json({ error: 'Invalid email' });
  if (parentId !== null && !Number.isSafeInteger(parentId)) return res.status(400).json({ error: 'Invalid parent member.' });
  if (parentId && !(await one('SELECT id FROM members WHERE id = $1', [parentId]))) {
    return res.status(400).json({ error: 'Parent member not found.' });
  }
  await exec('INSERT INTO members (team, name, role, email, parent_id, sort) VALUES ($1,$2,$3,$4,$5,$6)',
    [team, name, role, email || null, parentId, Date.now() % 100000]);
  write({ req, event: 'staff_action', target: `member added: ${role}` });
  res.json({ ok: true });
}));

router.put('/members/:id', requireRole('cp'), wrap(async (req, res) => {
  const email = clean(req.body.email, 254).toLowerCase();
  if (email && !isEmail(email)) return res.status(400).json({ error: 'Invalid email' });
  if (!clean(req.body.name, 80) || !clean(req.body.role, 80)) return res.status(400).json({ error: 'Name and role are required.' });
  await exec('UPDATE members SET name = $1, role = $2, email = $3 WHERE id = $4',
    [clean(req.body.name, 80), clean(req.body.role, 80), email || null, Number(req.params.id)]);
  write({ req, event: 'staff_action', target: `member ${req.params.id} updated` });
  res.json({ ok: true });
}));

router.post('/sponsors', requireRole('cp', 'marketing_hod'), wrap(async (req, res) => {
  const tier = clean(req.body.tier, 60);
  const name = clean(req.body.name, 100);
  if (!tier || !name) return res.status(400).json({ error: 'Tier and name are required.' });
  await exec('INSERT INTO sponsors (tier, name, sort) VALUES ($1,$2,$3)', [tier, name, 99]);
  write({ req, event: 'staff_action', target: `sponsor added: ${name}` });
  res.json({ ok: true });
}));

// ---------- Team logins (CP creates HOD, media and PR HOD accounts) ----------
router.get('/accounts', requireRole('cp'), wrap(async (req, res) => {
  res.json(await many("SELECT id, name, email, role FROM users WHERE role <> 'student' ORDER BY role"));
}));

router.post('/accounts', requireRole('cp'), wrap(async (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 254).toLowerCase();
  const role = req.body.role;
  const password = String(req.body.password || '');
  if (!STAFF_ROLES.includes(role)) return res.status(400).json({ error: 'Choose a valid team role.' });
  if (!isEmail(email) || name.length < 2) return res.status(400).json({ error: 'Name and valid email are required.' });
  if (password.length < 10 || password.length > 128) return res.status(400).json({ error: 'Team passwords must be 10 to 128 characters.' });
  if (await one('SELECT id FROM users WHERE email = $1', [email])) return res.status(409).json({ error: 'Email already used.' });
  if (await one('SELECT id FROM college_accounts WHERE lower(email) = $1', [email])) {
    return res.status(409).json({ error: 'This email is already a CL / ACL login.' });
  }
  await exec(
    'INSERT INTO users (name, email, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5)',
    [name, email, await bcrypt.hash(password, 12), role, Date.now()]
  );
  write({ req, event: 'staff_action', target: `team account created: ${role}` });
  res.json({ ok: true });
}));

// ---------- Full CRUD: read, update, delete (CP) ----------

// Events: delete (college registrations for it are removed automatically)
router.delete('/events/:id', requireRole('cp', 'event_hod'), wrap(async (req, res) => {
  const r = await exec('DELETE FROM events WHERE id = $1', [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Event not found' });
  write({ req, event: 'staff_action', target: `event ${req.params.id} deleted` });
  res.json({ ok: true });
}));

// Sponsors: read, update, delete
router.get('/sponsors', requireRole('cp', 'marketing_hod'), wrap(async (req, res) => {
  res.json(await many('SELECT id, tier, name, sort FROM sponsors ORDER BY sort, id'));
}));

router.put('/sponsors/:id', requireRole('cp', 'marketing_hod'), wrap(async (req, res) => {
  const tier = clean(req.body.tier, 60);
  const name = clean(req.body.name, 100);
  if (!tier || !name) return res.status(400).json({ error: 'Tier and name are required.' });
  const r = await exec('UPDATE sponsors SET tier = $1, name = $2 WHERE id = $3', [tier, name, Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Sponsor not found' });
  write({ req, event: 'staff_action', target: `sponsor ${req.params.id} updated` });
  res.json({ ok: true });
}));

router.delete('/sponsors/:id', requireRole('cp', 'marketing_hod'), wrap(async (req, res) => {
  const r = await exec('DELETE FROM sponsors WHERE id = $1', [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Sponsor not found' });
  write({ req, event: 'staff_action', target: `sponsor ${req.params.id} deleted` });
  res.json({ ok: true });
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
  const password = String(req.body.password || '');
  if (!STAFF_ROLES.includes(role)) return res.status(400).json({ error: 'Choose a valid team role.' });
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
    `UPDATE users SET name = $1, email = $2, role = $3, password_hash = COALESCE($4, password_hash),
            token_version = token_version + CASE WHEN $4::text IS NULL THEN 0 ELSE 1 END
     WHERE id = $5 AND role <> 'cp' AND role <> 'student'`,
    [name, email, role, hash, Number(req.params.id)]
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Team login not found' });
  write({ req, event: 'staff_action', target: `team login ${req.params.id} updated` });
  res.json({ ok: true });
}));

router.delete('/accounts/:id', requireRole('cp'), wrap(async (req, res) => {
  const r = await exec("DELETE FROM users WHERE id = $1 AND role <> 'cp' AND role <> 'student'", [Number(req.params.id)]);
  if (!r.rowCount) return res.status(404).json({ error: 'Team login not found' });
  write({ req, event: 'staff_action', target: `team login ${req.params.id} deleted` });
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

export default router;