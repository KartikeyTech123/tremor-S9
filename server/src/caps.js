// server/src/caps.js
// Entry caps. The cap is read from the event's quick facts ("Cap: 20 Teams", "Cap: 16 Colleges", "12 Teams"),
// which the team edits in the dashboard ("Events & rules"). Change the number there and the limit changes too.
// "Cap: Open", or no cap written, means no limit.
//
// How entries are counted:
//   solo events       every student is one entry
//   team events       every saved team is one entry. Students not put in a team yet count as the fewest teams
//                     they could fill for their college (5 students in a 2-a-side event = 3 teams)
//   "... Colleges"    every college is one entry, however many teams it has
// Students who registered on their own (student_signups, not cancelled) count too, with their college.
// A spot is free again as soon as an entry is removed.

import { many, pool } from './db.js';
import { httpError } from './contingentShared.js';
import { teamSize } from './teamSize.js';

const WORDS = '(teams?|players?|participants?|colleges?|ccs?|contingents?)';
const CAP = new RegExp(`\\bcap\\s*:?\\s*(\\d+)(?:\\s*${WORDS})?`, 'i');
const PLAIN = /^(\d+)\s+teams?\b(?!\s+per\b)/i;

/** facts: the event's list of facts -> { max, unit: 'teams' | 'players' | 'colleges' }, or null for no limit. */
export function entryCap(facts = []) {
  for (const re of [CAP, PLAIN]) {
    for (const fact of facts) {
      const m = re.exec(String(fact).trim());
      if (!m || Number(m[1]) < 1) continue;
      const word = (m[2] || 'teams').toLowerCase();
      const unit = /^(college|cc|contingent)/.test(word) ? 'colleges' : /^(player|participant)/.test(word) ? 'players' : 'teams';
      return { max: Number(m[1]), unit };
    }
  }
  return null;
}

function factsOf(json) {
  try {
    const v = JSON.parse(json || '[]');
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

/** rows: [{ college, team, n }], n students of one college with the same team number (null = no team). */
export function countEntries(rows, unit, size) {
  if (unit === 'colleges') return new Set(rows.map((r) => r.college)).size;
  if (unit === 'players' || size.solo) return rows.reduce((sum, r) => sum + r.n, 0);
  let teams = 0;
  const loose = new Map();
  for (const r of rows) {
    if (r.team !== null) teams += 1;
    else loose.set(r.college, (loose.get(r.college) || 0) + r.n);
  }
  for (const n of loose.values()) teams += size.max ? Math.ceil(n / size.max) : 1;
  return teams;
}

/** Entries so far in every event with a cap: Map of event id (text) -> { name, max, unit, taken, left, full }. */
export async function capUsage(ids = null, query = many) {
  const wanted = ids && ids.map(String);
  const events = await query(
    'SELECT id::text AS id, name, facts_json FROM events WHERE slug IS NOT NULL AND ($1::text[] IS NULL OR id::text = ANY($1::text[]))',
    [wanted]
  );
  const rows = await query(
    `SELECT r.event_id::text AS id, lower(trim(c.name)) AS college, r.team, count(*)::int AS n
       FROM participant_registrations r
       JOIN participants p ON p.id = r.participant_id
       JOIN colleges c ON c.id = p.college_id
      WHERE $1::text[] IS NULL OR r.event_id::text = ANY($1::text[])
      GROUP BY r.event_id, c.id, r.team
      UNION ALL
     SELECT e.id::text, lower(trim(s.college)), NULL::int, count(*)::int
       FROM student_signups s JOIN events e ON e.slug = s.event_slug
      WHERE s.status <> 'cancelled' AND ($1::text[] IS NULL OR e.id::text = ANY($1::text[]))
      GROUP BY e.id, lower(trim(s.college))`,
    [wanted]
  );
  const byEvent = new Map();
  for (const r of rows) byEvent.set(r.id, [...(byEvent.get(r.id) || []), r]);
  const usage = new Map();
  for (const e of events) {
    const facts = factsOf(e.facts_json);
    const cap = entryCap(facts);
    if (!cap) continue;
    const taken = countEntries(byEvent.get(e.id) || [], cap.unit, teamSize(facts));
    usage.set(e.id, { name: e.name, ...cap, taken, left: Math.max(0, cap.max - taken), full: taken >= cap.max });
  }
  return usage;
}

/**
 * Runs work(client) in a transaction and undoes all of it if it would take an event past its cap.
 * The events are locked first, so two people can never both get the last spot. Changes that add no new
 * entry (filling up a team that already has its spot, swapping players) still work when an event is full.
 * prepare(client), if given, runs before the events are locked: a lock on the college has to come first.
 */
export async function withinCaps(eventIds, work, prepare) {
  const client = await pool.connect();
  const query = async (sql, params) => (await client.query(sql, params)).rows;
  try {
    await client.query('BEGIN');
    if (prepare) await prepare(client);
    let before = new Map();
    if (eventIds.length) {
      await client.query('SELECT id FROM events WHERE id::text = ANY($1::text[]) ORDER BY id FOR NO KEY UPDATE', [eventIds.map(String)]);
      before = await capUsage(eventIds, query);
    }
    const result = await work(client);
    if (before.size) {
      for (const [id, now] of await capUsage(eventIds, query)) {
        const was = before.get(id);
        if (now.taken <= now.max || now.taken <= was.taken) continue;
        throw httpError(409, was.full
          ? `${now.name} is full: all ${now.max} ${now.unit} are in. Registrations for it have stopped.`
          : `${now.name} has only ${was.left} of its ${now.max} spots left, so this can’t be added.`);
      }
    }
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
