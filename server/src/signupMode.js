// server/src/signupMode.js
// The CL / ACL sign-up switch, flipped by CP / PR HOD in the staff dashboard (Colleges tab).
//
//   classic    the college registers with a CC code that Team Tremor gave it, and then
//              uses the full portal (students, events, documents, Excel).
//   temporary  (default for now) no CC code is asked. Registering gives the college the next CC code in order
//              (CC-01, CC-02, CC-03 ...) and shows it in a "Congratulations" pop-up.
//              The portal (students, events, uploads) is paused. Staff download everything
//              that was registered as an Excel file.
//
// Switching back to "classic" brings the portal back exactly as it was. Nothing is deleted.

import { one } from './db.js';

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

// Everything that hands out a code takes this lock first, so two people registering at the same
// moment can never get the same number. Call inside a transaction: the lock ends with it.
const LOCK_ID = 740210;

export async function nextCcCode(client) {
  await client.query(`SELECT pg_advisory_xact_lock($1)`, [LOCK_ID]);
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(substring(code from '^CC-([0-9]+)$')::int), 0) + 1 AS n FROM cc_codes`
  );
  const n = rows[0].n;
  const code = `CC-${String(n).padStart(2, '0')}`; // CC-01 ... CC-99, CC-100 ...
  await client.query(`INSERT INTO cc_codes (code) VALUES ($1) ON CONFLICT DO NOTHING`, [code]);
  return code;
}