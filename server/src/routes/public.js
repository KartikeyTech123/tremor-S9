import { Router } from 'express';
import { many, one, exec } from '../db.js';
import { write } from '../tracking.js';
import { clean, isEmail } from '../validate.js';
import { wrap } from '../contingentShared.js';
import { listFestEvents } from '../festEvents.js';
import { closedCategories, googleFormsOn, FORM_CATEGORY } from '../signupMode.js';
import { capUsage } from '../caps.js';
import { getVhods } from '../vhods.js';
import { adminQuery } from '../mailer.js';

const router = Router();

const parseRules = (json) => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

// The Events page: every event with its tier, hook, facts, rules and podium, as edited in the
// dashboard ("Events & rules"). Internal fields (id, sort, timestamps) are left out.
router.get('/fest-events', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // A category staff have closed (Student registrations tab) shows all its events as closed
  const closed = await closedCategories();
  // google_form: CL / ACL have a Google Form for this event in the college portal. The link itself is never sent here.
  const formsOn = await googleFormsOn();
  const caps = await capUsage(); // an open event whose cap is reached shows as "full"
  const events = (await listFestEvents()).map(({ id, slug, cat, name, kind, tier, hook, facts, about, rules, podium, status, form_url, event_date, venue }) =>
    ({
      slug, cat, name, kind, tier, hook, facts, about, rules, podium, event_date, venue, status: closed.has(cat) ? 'closed' : status === 'open' && caps.get(String(id))?.full ? 'full' : status,
      google_form: Boolean(formsOn && cat === FORM_CATEGORY && form_url)
    }));
  res.json({ events });
}));

// Older list used by the college portal. Registering there is done only by a college's CL / ACL (routes/college.js).
router.get('/events', wrap(async (req, res) => {
  const rows = await many('SELECT id, name, category, event_date, status, rules_json, updated_at FROM events WHERE slug IS NOT NULL ORDER BY id');
  res.json(rows.map(({ rules_json, ...e }) => ({ ...e, rules: parseRules(rules_json) })));
}));

router.get('/sponsors', wrap(async (req, res) => {
  res.json(await many('SELECT tier, name, role, logo_url FROM sponsors ORDER BY sort, id'));
}));

router.get('/members', wrap(async (req, res) => {
  res.json(await many('SELECT id, team, name, role, email, parent_id FROM members ORDER BY sort, id'));
}));

// Past chairpersons and season themes on /archive: { names: { "s2-a": "Full name" }, themes: { "3": "Theme" } }
router.get('/past-chairs', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const [rows, themes] = await Promise.all([
    many('SELECT photo, name FROM past_chairs'),
    many('SELECT season, theme FROM season_themes')
  ]);
  res.json({
    names: Object.fromEntries(rows.map((r) => [r.photo, r.name])),
    themes: Object.fromEntries(themes.map((r) => [r.season, r.theme]))
  });
}));

// Vice Heads of Department: names by photo, and the order of the photos (see vhods.js)
router.get('/vhods', wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await getVhods());
}));

router.get('/media', wrap(async (req, res) => {
  // Past Sessions page: grouped by season on the page; featured = shown in Highlights
  res.json(await many(
    'SELECT id, title, kind, year, season, featured, file_url FROM media ORDER BY season NULLS LAST, created_at DESC'
  ));
}));

// Contact routing: CL / ACL queries ("event") go to CP, CO-CP and Events HOD.
// Sponsor queries go to the Marketing and Finance HODs.
const ROUTES = {
  event: ['Chairperson (CP)', 'Co-Chairperson (CO-CP)', 'Events HOD'],
  sponsor: ['Marketing HOD', 'Finance HOD']
};

// ---- spam protection ----
// 1. Honeypot: a hidden "website" field people never see. Bots fill it in.
// 2. Fill time: the page sends when the form was opened; under 3 seconds is a bot.
// 3. Links: real queries rarely have more than 3 links.
// 4. Duplicates: the same email + message within 10 minutes is dropped.
// (The rate limit in index.js also caps each IP at 5 messages per 15 minutes.)
const MIN_FILL_MS = 3000;
const MAX_FORM_AGE_MS = 24 * 3600 * 1000;
const countLinks = (s) => (s.match(/https?:\/\/|www\./gi) || []).length;

router.post('/contact', wrap(async (req, res) => {
  const body = req.body || {};
  const kind = body.kind === 'sponsor' ? 'sponsor' : 'event';
  const roles = ROUTES[kind];

  const openedAt = Number(body.opened_at);
  const age = Date.now() - openedAt;
  const isBot =
    clean(body.website, 200) !== '' ||
    !Number.isFinite(openedAt) || age < MIN_FILL_MS || age > MAX_FORM_AGE_MS;
  if (isBot) {
    write({ req, status: 202, event: 'contact_spam', target: kind });
    // Looks like success, so bots don't learn what tripped them
    return res.json({ ok: true, routedTo: roles });
  }

  const name = clean(body.name, 80);
  const email = clean(body.email, 254).toLowerCase();
  const message = clean(body.message, 2000);
  const phone = clean(body.phone, 20).replace(/[\s-]/g, '');
  if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
  if (!isEmail(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
  if (phone && !/^\+?[0-9]{7,15}$/.test(phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
  if (message.length < 5) return res.status(400).json({ error: 'Please write a message.' });
  if (countLinks(`${name} ${message}`) > 3) {
    write({ req, status: 400, event: 'contact_spam', target: 'too many links' });
    return res.status(400).json({ error: 'Please remove some links from your message.' });
  }

  const dup = await one(
    'SELECT id FROM contact_queries WHERE email = $1 AND message = $2 AND created_at > $3',
    [email, message, Date.now() - 10 * 60 * 1000]
  );
  if (dup) return res.json({ ok: true, routedTo: roles });

  const placeholders = roles.map((_, i) => `$${i + 1}`).join(',');
  const recipients = await many(`SELECT role FROM members WHERE role IN (${placeholders})`, roles);

  await exec(
    `INSERT INTO contact_queries (kind, name, email, phone, org, subject, message, routed_to, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [kind, name, email, phone, clean(body.org, 120), clean(body.subject, 120),
      message, JSON.stringify(recipients.map((r) => r.role)), Date.now()]
  );
  write({ req, event: 'contact_submit', target: kind });
  res.json({ ok: true, routedTo: roles });
  // A copy to the admin inbox (ALERT_EMAIL), sent in the background
  adminQuery(req, { kind, name, email, phone, org: clean(body.org, 120), subject: clean(body.subject, 120), message });
}));

// Front-end page views and clicks, sent by the browser
const EVENTS = new Set(['page_view', 'click']);
router.post('/track', (req, res) => {
  const event = String(req.body?.event || '');
  if (!EVENTS.has(event)) return res.status(400).json({ error: 'Unknown event' });
  write({ req, method: 'CLIENT', path: clean(req.body.path, 300) || '/', event, target: clean(req.body.target, 200) });
  res.json({ ok: true });
});

export default router;
