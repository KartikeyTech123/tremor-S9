// server/src/signupMode.js
// The CL / ACL sign-up switch, flipped by CP / PR HOD in the staff dashboard (Colleges tab).
//
//   classic    the college registers with a CC code that Team Tremor gave it, and then
//              uses the full portal (students, events, documents, Excel).
//   temporary  (default for now) no CC code is asked. Registering gives the college the next
//              temporary code in order (TC-01, TC-02, TC-03 ...) and shows it in a "Congratulations" pop-up.
//              Temporary codes are a separate series (colleges.temp_code): they never go into the
//              CC code list the CP uploads, and never use up a CC code.
//              The portal (students, events, uploads) is paused. Staff download everything
//              that was registered as an Excel file.
//
// Switching back to "classic" brings the portal back exactly as it was. Nothing is deleted.

import { one, pool } from './db.js';

export const MODES = ['classic', 'temporary'];
const KEY = 'signup_mode';
const DEFAULT_MODE = 'temporary'; // change to 'classic' to go back to the CC-code sign-up by default

export async function getSignupMode() {
  const row = await one(`SELECT value FROM site_settings WHERE key = $1`, [KEY]);
  return MODES.includes(row?.value) ? row.value : DEFAULT_MODE; // until staff press the switch
}

export async function setSignupMode(mode) {
  if (!MODES.includes(mode)) throw new Error('Unknown mode.');
  await one(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING key`,
    [KEY, mode]
  );
  return mode;
}

// ---------- event registrations by colleges: open / closed (CP + PR HOD, Contingent tab) ----------
// Closed = CL / ACL cannot add students to events or take them off. Students, documents and
// everything already registered stay as they are. Open is the default.
const REGS_KEY = 'college_event_regs';

export async function collegeRegsOpen() {
  const row = await one(`SELECT value FROM site_settings WHERE key = $1`, [REGS_KEY]);
  return row?.value !== 'closed';
}

export async function setCollegeRegsOpen(open) {
  await one(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING key`,
    [REGS_KEY, open ? 'open' : 'closed']
  );
  return open;
}

// ---------- one category at a time: open / closed (CP + PR HOD, Student registrations tab) ----------
// Closing a category (for example Cultural) stops new registrations for every event in it:
// CL / ACL can't add students to them in the college portal. The events stay on the Events page and show "closed". Everything already registered is kept. Open by default.
const catKey = (cat) => `category_closed_${cat}`;

/** The category keys ('cultural', 'sports' ...) that are closed right now. */
export async function closedCategories() {
  const { rows } = await pool.query(`SELECT key FROM site_settings WHERE key LIKE 'category_closed_%' AND value = 'yes'`);
  return new Set(rows.map((r) => r.key.slice('category_closed_'.length)));
}

export async function setCategoryOpen(cat, open) {
  await one(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING key`,
    [catKey(cat), open ? 'no' : 'yes']
  );
  return closedCategories();
}

// ---------- Round 1 through Google Forms (CP + PR HOD, Google Forms tab) ----------
// On = the college portal shows CL / ACL a button to each Cultural event's own Google Form
// (events.form_url). Off (the default) = the buttons are hidden. Registering students for these
// events in the portal works like any other event and has its own switch (category-open).
export const FORM_CATEGORY = 'cultural';
const FORMS_KEY = 'google_forms_on';

export async function googleFormsOn() {
  const row = await one(`SELECT value FROM site_settings WHERE key = $1`, [FORMS_KEY]);
  return row?.value === 'yes';
}

export async function setGoogleFormsOn(on) {
  await one(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING key`,
    [FORMS_KEY, on ? 'yes' : 'no']
  );
  return on;
}

// ---------- Sports: students register on their own (CP + PR HOD, Student registrations tab) ----------
// On = each Sports event's pop-up on the Events page also has a form, so a student can register
// themselves without their college's CL / ACL. Off (the default) = only CL / ACL register.
// The entries go to the Student registrations tab. Turning it off keeps everything already sent.
export const SOLO_CATEGORY = 'sports';
const SOLO_KEY = 'sports_solo_open';

export async function sportsSoloOpen() {
  const row = await one(`SELECT value FROM site_settings WHERE key = $1`, [SOLO_KEY]);
  return row?.value === 'yes';
}

export async function setSportsSoloOpen(on) {
  await one(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
     RETURNING key`,
    [SOLO_KEY, on ? 'yes' : 'no']
  );
  return on;
}

// ---------- which documents a registration must include (CP + PR HOD, Contingent tab) ----------
// One switch each for the Aadhaar card and the college ID card. They apply to
// students added in the CL / ACL portal. Off = the upload box is
// hidden and the file is not asked for. Both are on by default.
const DOC_KEYS = { aadhaar: 'require_aadhaar', college_id: 'require_college_id' };

export async function getRequiredDocs() {
  const { rows } = await pool.query(`SELECT key, value FROM site_settings WHERE key = ANY($1::text[])`, [Object.values(DOC_KEYS)]);
  const off = new Set(rows.filter((r) => r.value === 'no').map((r) => r.key));
  return Object.fromEntries(Object.entries(DOC_KEYS).map(([kind, key]) => [kind, !off.has(key)]));
}

/** change: { aadhaar?: boolean, college_id?: boolean } */
export async function setRequiredDocs(change) {
  for (const [kind, key] of Object.entries(DOC_KEYS)) {
    if (typeof change[kind] !== 'boolean') continue;
    await one(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
       RETURNING key`,
      [key, change[kind] ? 'yes' : 'no']
    );
  }
  return getRequiredDocs();
}

// Everything that hands out a temporary code takes this lock first, so two people registering at the
// same moment can never get the same number. Call inside a transaction: the lock ends with it.
const LOCK_ID = 740210;

export async function nextTempCode(client) {
  await client.query(`SELECT pg_advisory_xact_lock($1)`, [LOCK_ID]);
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(substring(upper(temp_code) from '^TC-([0-9]+)$')::int), 0) + 1 AS n FROM colleges`
  );
  return `TC-${String(rows[0].n).padStart(2, '0')}`; // TC-01 ... TC-99, TC-100 ...
}
