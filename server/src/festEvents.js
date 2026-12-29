// server/src/festEvents.js
// The events on the Events page, stored in the "events" table so the team can edit them
// from the dashboard ("Events & rules" tab, CP and the Events department).
//
// A row with a slug is on the Events page. Rows without a slug are older events, kept only
// for the college portal until someone deletes them.
//
// The first time the server starts with this code, the events in client/src/eventsData.js
// are copied in (seedFestEvents). After that the database is the source: eventsData.js still
// holds the four categories, the tiers and the points, and its event list is only a fallback
// the page shows for a moment while it loads. When EVENTS_VERSION in eventsData.js changes,
// the list is copied in once more on the next start (applyEventsVersion), for a new brochure.

import { one, many, exec, pool } from './db.js';
import { CATEGORIES, CATEGORY_ORDER, EVENTS_VERSION, TIERS } from '../../client/src/eventsData.js';

export { CATEGORY_ORDER, TIERS };
export const CATEGORY_LABELS = CATEGORY_ORDER.map((k) => CATEGORIES[k].label);
export const labelOf = (cat) => CATEGORIES[cat]?.label || cat;
export const EVENT_STATUSES = ['open', 'coming_soon', 'closed'];

const parseList = (json) => {
  try {
    const v = JSON.parse(json || '[]');
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};

const COLS = 'id, slug, category, name, kind, tier, hook, facts_json, about, rules_json, podium, status, event_date, venue, sort, updated_at, form_url';

/** One database row -> the shape the Events page and the dashboard use. */
export const toEvent = (r) => ({
  id: r.id,
  slug: r.slug,
  cat: r.category,
  category: labelOf(r.category),
  name: r.name,
  kind: r.kind || '',
  tier: r.tier,
  hook: r.hook || '',
  facts: parseList(r.facts_json),
  about: r.about || '',
  rules: parseList(r.rules_json),
  podium: r.podium === 2 ? 2 : 3,
  status: r.status,
  event_date: r.event_date || '',
  venue: r.venue || '',
  sort: r.sort,
  form_url: r.form_url || '',
  updated_at: r.updated_at
});

// The order used everywhere: category, then tier (Flagship, Tier 1, Tier 2 ...), then the team's order.
// A tier that is not in TIERS comes last. CATEGORY_ORDER and TIERS are fixed lists in eventsData.js.
const sqlList = (list) => `ARRAY[${list.map((x) => `'${x.replace(/'/g, "''")}'`).join(',')}]::text[]`;
export const EVENT_ORDER = `array_position(${sqlList(CATEGORY_ORDER)}, events.category), array_position(${sqlList(TIERS)}, events.tier), events.sort, events.id`;

/** Every event on the Events page. */
export async function listFestEvents() {
  const rows = await many(
    `SELECT ${COLS} FROM events WHERE slug IS NOT NULL AND category = ANY($1::text[]) ORDER BY ${EVENT_ORDER}`,
    [CATEGORY_ORDER]
  );
  return rows.map(toEvent);
}

/** Older events (added before the Events page had its own list). */
export async function listOlderEvents() {
  return many(
    `SELECT e.id, e.name, e.category, e.status, e.event_date,
            (SELECT count(*)::int FROM participant_registrations r WHERE r.event_id = e.id) AS registrations
       FROM events e
      WHERE e.slug IS NULL OR NOT (e.category = ANY($1::text[]))
      ORDER BY e.id`,
    [CATEGORY_ORDER]
  );
}

export async function findFestEvent(slug) {
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const row = await one(`SELECT ${COLS} FROM events WHERE slug = $1 AND category = ANY($2::text[])`, [slug, CATEGORY_ORDER]);
  return row ? toEvent(row) : null;
}

/** "Bluff & Bullet" -> "bluff-bullet", made unique by adding -2, -3 ... */
export async function freeSlug(name) {
  const base = String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'event';
  for (let n = 1; n < 500; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await one('SELECT id FROM events WHERE slug = $1', [slug]))) return slug;
  }
  throw new Error('Could not make a unique event address.');
}

// ---------- first start: copy the 25 events in ----------
const SEEDED_KEY = 'fest_events_seeded';

export async function seedFestEvents() {
  if (await one('SELECT 1 FROM site_settings WHERE key = $1', [SEEDED_KEY])) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let added = 0;
    let adopted = 0;
    for (const cat of CATEGORY_ORDER) {
      for (const [i, e] of CATEGORIES[cat].events.entries()) {
        const values = [
          cat, e.name, e.kind || null, e.tier, e.hook, JSON.stringify(e.facts || []), e.about,
          JSON.stringify(e.rules || []), e.podium === 2 ? 2 : 3, (i + 1) * 10, Date.now(), e.slug
        ];
        // An older event with the same name becomes this one, so its college registrations stay
        const same = (await client.query(
          'SELECT id FROM events WHERE slug IS NULL AND lower(name) = lower($1) ORDER BY id LIMIT 1', [e.name]
        )).rows[0];
        if ((await client.query('SELECT 1 FROM events WHERE slug = $1', [e.slug])).rowCount) continue;
        if (same) {
          await client.query(
            `UPDATE events SET category=$1, name=$2, kind=$3, tier=$4, hook=$5, facts_json=$6, about=$7,
                    rules_json=$8, podium=$9, sort=$10, updated_at=$11, slug=$12 WHERE id=$13`,
            [...values, same.id]
          );
          adopted += 1;
        } else {
          await client.query(
            `INSERT INTO events (category, name, kind, tier, hook, facts_json, about, rules_json, podium, sort, updated_at, slug, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'open')`,
            values
          );
          added += 1;
        }
      }
    }
    await client.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now()) ON CONFLICT (key) DO NOTHING`,
      [SEEDED_KEY, new Date().toISOString()]
    );
    await client.query('COMMIT');
    console.log(`Events page: ${added} events added to the database${adopted ? `, ${adopted} older events matched by name` : ''}.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ---------- the event flow: each event's date and venue, filled in once ----------
// From the Season 9 event flow (client/public/videos/Tremor-Season-9-Event-Flow.pdf). Runs once per
// SCHEDULE_VERSION and only fills a date or venue that is still empty, so changes made in the
// dashboard (Events tab) are kept.
const SCHEDULE_KEY = 'fest_schedule_version';
const SCHEDULE_VERSION = 's9-event-flow-1';
const DAY1 = ['Sunday, 3 January 2027', 'Hinduja College, Worli Campus'];
const DAY2 = ['Monday, 4 January 2027', 'Ravindra Natya Mandir, Auditorium'];
const TURF = ['Tuesday, 5 January 2027', 'Jain Gymkhana Turf, Marine Lines'];
const CAFE = ['Tuesday, 5 January 2027', 'Void Gaming, Charni Road'];
const LAWN = ['Tuesday, 5 January 2027', 'Pancharatna Lawns, Charni Road'];
const SCHEDULE = {
  'beyond-the-canvas': DAY1, 'merchant-s-gambit': DAY1, 'the-lost-city-of-code': DAY1, 'the-survivors': DAY1,
  'eclipse-the-final-night': DAY1, 'point-break': DAY1, 'the-renaissance-of-betrayal': DAY1, 'bluff-bullet': DAY1,
  sackstorm: DAY1, 'shadow-hunters': DAY1, supernova: DAY1,
  'voices-unplugged': DAY2, 'the-rebirth-reveal': DAY2, 'summer-renaissance': DAY2,
  'six-mania': TURF, 'bend-it-like-bekham': TURF, 'catch-me-if-you-can': TURF, 'speed-demons': TURF,
  'dodge-the-odds': TURF, 'battle-of-titans': TURF,
  'battlegrounds-mobile': CAFE, 'asphalt-racing-tournament': CAFE, 'valorant-championship': CAFE, 'mortal-kombat': CAFE,
  'wrath-of-wav': LAWN
};

export async function applySchedule() {
  if ((await one('SELECT value FROM site_settings WHERE key = $1', [SCHEDULE_KEY]))?.value === SCHEDULE_VERSION) return;
  let filled = 0;
  for (const [slug, [date, venue]] of Object.entries(SCHEDULE)) {
    const res = await pool.query(
      `UPDATE events SET event_date = COALESCE(NULLIF(event_date, ''), $2), venue = COALESCE(NULLIF(venue, ''), $3)
        WHERE slug = $1 AND (COALESCE(event_date, '') = '' OR COALESCE(venue, '') = '')`,
      [slug, date, venue]
    );
    filled += res.rowCount;
  }
  await pool.query(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [SCHEDULE_KEY, SCHEDULE_VERSION]
  );
  console.log(`Events page: date and venue filled in for ${filled} events (event flow ${SCHEDULE_VERSION}).`);
}

// ---------- a new brochure: copy eventsData.js in once per EVENTS_VERSION ----------
// Each event in eventsData.js is updated in place (matched by slug, so registrations stay linked)
// or added. Its status and date, which the team sets in the dashboard, are kept.
// Events on the page that are not in eventsData.js are taken off the page: the row loses its
// slug and becomes an "older event", so nothing is deleted and its sign-ups keep their name.
const VERSION_KEY = 'fest_events_version';

export async function applyEventsVersion() {
  const current = await one('SELECT value FROM site_settings WHERE key = $1', [VERSION_KEY]);
  if (current?.value === EVENTS_VERSION) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const listed = [];
    let updated = 0;
    let added = 0;
    for (const cat of CATEGORY_ORDER) {
      for (const [i, e] of CATEGORIES[cat].events.entries()) {
        listed.push(e.slug);
        const values = [
          cat, e.name, e.kind || null, e.tier, e.hook, JSON.stringify(e.facts || []), e.about,
          JSON.stringify(e.rules || []), e.podium === 2 ? 2 : 3, (i + 1) * 10, Date.now(), e.slug
        ];
        const res = await client.query(
          `UPDATE events SET category=$1, name=$2, kind=$3, tier=$4, hook=$5, facts_json=$6, about=$7,
                  rules_json=$8, podium=$9, sort=$10, updated_at=$11 WHERE slug=$12`,
          values
        );
        if (res.rowCount) {
          updated += 1;
          await client.query('UPDATE student_signups SET event_name = $1, category = $2 WHERE event_slug = $3',
            [e.name, labelOf(cat), e.slug]);
        } else {
          await client.query(
            `INSERT INTO events (category, name, kind, tier, hook, facts_json, about, rules_json, podium, sort, updated_at, slug, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'open')`,
            values
          );
          added += 1;
        }
      }
    }
    const removed = (await client.query(
      `UPDATE events SET slug = NULL, updated_at = $2
        WHERE slug IS NOT NULL AND NOT (slug = ANY($1::text[])) RETURNING name`,
      [listed, Date.now()]
    )).rows.map((r) => r.name);
    await client.query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [VERSION_KEY, EVENTS_VERSION]
    );
    await client.query('COMMIT');
    console.log(`Events page brought up to ${EVENTS_VERSION}: ${updated} updated, ${added} added` +
      `${removed.length ? `, taken off the page: ${removed.join(', ')}` : ''}.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Keeps the student sign-ups in step when an event is renamed or moved to another category. */
export function syncSignups(ev) {
  return exec('UPDATE student_signups SET event_name = $1, category = $2 WHERE event_slug = $3',
    [ev.name, labelOf(ev.cat), ev.slug]);
}
