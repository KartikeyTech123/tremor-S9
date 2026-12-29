import pg from 'pg';
import bcrypt from 'bcryptjs';

// PostgreSQL connection pool. Connection details come from DATABASE_URL in server/.env
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. Add it to server/.env (see .env.example).');
}

// Read BIGINT columns (timestamps, counts) as JavaScript numbers
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined
});

// Helpers: $1, $2... placeholders keep user input separate from SQL (prevents SQL injection)
export const many = async (text, params = []) => (await pool.query(text, params)).rows;
export const one = async (text, params = []) => (await pool.query(text, params)).rows[0] ?? null;
export const exec = (text, params = []) => pool.query(text, params);

// Staff logins (secret staff login page, stored in "users").
// "role" is the department, which decides the dashboard tabs; "level" is HOD, Manager or Member.
// HOD and Manager can view and change their department's tabs; a Member can only view them.
// The CP (Chairperson) has no level and can do everything.
export const DEPARTMENTS = ['events', 'marketing', 'finance', 'media', 'pr'];
// Team logins are the CP plus one HOD level per department (Manager and Member logins were retired).
export const LEVELS = ['hod'];
export const STAFF_ROLES = ['cp', ...DEPARTMENTS];
// College roles (login at /signin, stored in "college_accounts", never in "users")
export const ACCOUNT_ROLES = ['cl', 'acl'];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  event_date TEXT,
  rules_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'coming_soon',
  updated_at BIGINT
);
CREATE TABLE IF NOT EXISTS contact_queries (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  org TEXT,
  subject TEXT,
  message TEXT NOT NULL,
  routed_to TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  year TEXT,
  file_url TEXT NOT NULL,
  uploaded_by INTEGER,
  season INTEGER,
  featured BOOLEAN NOT NULL DEFAULT false,
  created_at BIGINT NOT NULL
);
-- Past Sessions page: which season (1, 2, 3...) a photo or video belongs to, and Highlights
ALTER TABLE media ADD COLUMN IF NOT EXISTS season INTEGER;
ALTER TABLE media ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS media_season_idx ON media (season);
CREATE TABLE IF NOT EXISTS sponsors (
  id SERIAL PRIMARY KEY,
  tier TEXT NOT NULL,
  name TEXT NOT NULL,
  sort INTEGER DEFAULT 0
);
-- Sponsor logo: /uploads/sponsors/<random>.png|jpg|webp, added in the dashboard (Sponsors tab)
ALTER TABLE sponsors ADD COLUMN IF NOT EXISTS logo_url TEXT;
-- Sponsor's partner title shown under its name, e.g. "Study Abroad Partner" (optional)
ALTER TABLE sponsors ADD COLUMN IF NOT EXISTS role TEXT;
-- Archive page: each season's theme, typed in the dashboard (Past chairpersons tab)
CREATE TABLE IF NOT EXISTS season_themes (
  season INTEGER PRIMARY KEY,
  theme TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id SERIAL PRIMARY KEY,
  team TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT,
  parent_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  sort INTEGER DEFAULT 0
);
-- Names of the Vice HODs on /members, typed in the dashboard. photo = the id in client/src/vhods.js
CREATE TABLE IF NOT EXISTS vhods (
  photo TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
-- Names of past chairpersons (CP and co-CP) on /archive, typed in the dashboard. photo = the id in
-- client/src/pastChairs.js. A photo with no row here shows the name written in that file.
CREATE TABLE IF NOT EXISTS past_chairs (
  photo TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGSERIAL PRIMARY KEY,
  ts BIGINT NOT NULL,
  visitor_id TEXT,
  user_id INTEGER,
  role TEXT,
  ip TEXT,
  method TEXT,
  path TEXT,
  status INTEGER,
  event TEXT,
  target TEXT,
  user_agent TEXT,
  referrer TEXT
);
CREATE INDEX IF NOT EXISTS idx_logs_ts ON activity_logs (ts);
-- Security watch looks up one IP address at a time
CREATE INDEX IF NOT EXISTS idx_logs_ip_ts ON activity_logs (ip, ts);
-- Staff activity (dashboard) looks up one staff member at a time
CREATE INDEX IF NOT EXISTS idx_logs_user_ts ON activity_logs (user_id, ts) WHERE user_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS security_alerts (
  id SERIAL PRIMARY KEY,
  ts BIGINT NOT NULL,
  ip TEXT,
  kind TEXT NOT NULL,
  detail TEXT
);

-- ---------- College (contingent) registration ----------
-- One row per participating college
CREATE TABLE IF NOT EXISTS colleges (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS colleges_name_unique ON colleges (lower(name));

-- CL / ACL logins. Separate from "users" so a college login can never reach the staff side.
CREATE TABLE IF NOT EXISTS college_accounts (
  id SERIAL PRIMARY KEY,
  college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('cl', 'acl')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 0,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS college_accounts_email_unique ON college_accounts (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS college_accounts_one_per_role ON college_accounts (college_id, role);

-- Students added by a CL / ACL
CREATE TABLE IF NOT EXISTS participants (
  id SERIAL PRIMARY KEY,
  college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  department TEXT,
  year TEXT,
  age INTEGER,
  added_by INTEGER REFERENCES college_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS participants_college_idx ON participants (college_id);

-- Which student is registered for which event (removed automatically with the student or event)
CREATE TABLE IF NOT EXISTS participant_registrations (
  id SERIAL PRIMARY KEY,
  participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  added_by INTEGER REFERENCES college_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (participant_id, event_id)
);
CREATE INDEX IF NOT EXISTS preg_event_idx ON participant_registrations (event_id);
-- Team number inside the college's entries for that event (1, 2, 3 ...). Empty = not put in a team.
ALTER TABLE participant_registrations ADD COLUMN IF NOT EXISTS team INTEGER;

-- Passes were removed: drop the old pass columns if this database still has them
ALTER TABLE events DROP COLUMN IF EXISTS passes_json;
ALTER TABLE participant_registrations DROP COLUMN IF EXISTS pass_name;

-- CC code (contingent code) for each college, e.g. CC-07. Shown instead of the college name.
ALTER TABLE colleges ADD COLUMN IF NOT EXISTS cc_code TEXT;
ALTER TABLE college_accounts ADD COLUMN IF NOT EXISTS phone TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS colleges_cc_code_unique ON colleges (upper(cc_code));

-- Each student's Aadhaar card and college ID card. Only the stored file name is kept here;
-- the files live in server/private/student-docs, which is NOT served publicly.
ALTER TABLE participants ADD COLUMN IF NOT EXISTS aadhaar_file TEXT;
ALTER TABLE participants ADD COLUMN IF NOT EXISTS college_id_file TEXT;

-- CC codes uploaded by the CP. A CL / ACL registers with one of these codes.
-- Each code allows at most two logins (one CL + one ACL): see college_accounts_one_per_role.
CREATE TABLE IF NOT EXISTS cc_codes (
  code TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Colleges that already have a CC code keep working: their codes join the list.
INSERT INTO cc_codes (code) SELECT DISTINCT upper(cc_code) FROM colleges WHERE cc_code IS NOT NULL ON CONFLICT DO NOTHING;
-- Temporary login codes (TC-01, TC-02 ...): a series of their own, kept apart from the CC codes above.
-- Temporary sign-ups never add to cc_codes or colleges.cc_code, so the CP's CC code list stays as uploaded.
ALTER TABLE colleges ADD COLUMN IF NOT EXISTS temp_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS colleges_temp_code_unique ON colleges (upper(temp_code));
-- Small switches the staff can flip from the dashboard (for example the CL / ACL sign-up mode).
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Staff sessions can be ended everywhere (logout, password change). Older databases may lack it.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

-- Students who registered themselves on the Events page, before that moved to the CL / ACL.
-- One row per student per event. The same email can't register twice for the same event.
-- CP and PR HOD see and edit these in the dashboard (Student registrations tab).
CREATE TABLE IF NOT EXISTS student_signups (
  id SERIAL PRIMARY KEY,
  event_slug TEXT NOT NULL,
  event_name TEXT NOT NULL,
  category TEXT NOT NULL,
  full_name TEXT NOT NULL,
  college TEXT NOT NULL,
  age INTEGER NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'cancelled')),
  notes TEXT,
  terms_accepted_at TIMESTAMPTZ NOT NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS student_signups_email_event ON student_signups (lower(email), event_slug);
CREATE INDEX IF NOT EXISTS student_signups_created_idx ON student_signups (created_at DESC);
-- Each student uploads their Aadhaar card and college ID card with the sign-up (studentDocs.js).
-- Only the random file name is kept; the files live in server/private/student-docs (never public).
ALTER TABLE student_signups ADD COLUMN IF NOT EXISTS aadhaar_file TEXT;
ALTER TABLE student_signups ADD COLUMN IF NOT EXISTS college_id_file TEXT;

-- Staff logins: department (role) + level. Older logins are moved over once:
-- event_hod -> events / hod, marketing_hod -> marketing / hod, finance_hod -> finance / hod,
-- pr -> pr / hod, media -> media / manager (the media team could already upload and edit).
ALTER TABLE users ADD COLUMN IF NOT EXISTS level TEXT;
UPDATE users SET role = 'events',    level = COALESCE(level, 'hod') WHERE role = 'event_hod';
UPDATE users SET role = 'marketing', level = COALESCE(level, 'hod') WHERE role = 'marketing_hod';
UPDATE users SET role = 'finance',   level = COALESCE(level, 'hod') WHERE role = 'finance_hod';
UPDATE users SET level = 'hod'     WHERE role = 'pr'    AND level IS NULL;
UPDATE users SET level = 'manager' WHERE role = 'media' AND level IS NULL;
-- Only HOD logins now: older Manager and Member logins become their department's HOD
UPDATE users SET level = 'hod' WHERE role IN ('events','marketing','finance','media','pr') AND level IS DISTINCT FROM 'hod';

-- Team chart: department + level (HOD, Manager, Member). "role" keeps the full title,
-- e.g. "Events HOD", which the contact form uses to route messages.
ALTER TABLE members ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE members ADD COLUMN IF NOT EXISTS level TEXT;

-- The events on the Events page. Rows with a slug are on the page; older rows (no slug)
-- are only kept for the college portal until the team deletes them.
ALTER TABLE events ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS kind TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS tier TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS hook TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS facts_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE events ADD COLUMN IF NOT EXISTS about TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS podium INTEGER NOT NULL DEFAULT 3;
ALTER TABLE events ADD COLUMN IF NOT EXISTS sort INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS events_slug_unique ON events (slug);
-- The event's Google Form for the online round (Google Forms tab). Used only while that switch is on.
ALTER TABLE events ADD COLUMN IF NOT EXISTS form_url TEXT;
-- Where the event happens, shown on the Events page with its date (festEvents.js fills them once from the event flow)
ALTER TABLE events ADD COLUMN IF NOT EXISTS venue TEXT;

-- Every email the site tries to send (mailer.js), for the dashboard's Emails tab.
-- type: student_registered, college_registered, college_login_created, admin_query, admin_security
-- status: sent | failed | off (that type is switched off in the dashboard) | not_set_up (no SMTP settings)
CREATE TABLE IF NOT EXISTS email_log (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  type TEXT NOT NULL,
  tag TEXT NOT NULL,
  recipient TEXT,
  subject TEXT,
  status TEXT NOT NULL,
  error TEXT
);
CREATE INDEX IF NOT EXISTS email_log_created_idx ON email_log (created_at DESC);

-- CL / ACL "Forgot password": one row per request (routes/college.js), shown in the dashboard's Password resets tab.
-- Only a hash of the 6-digit code is kept. account_id is NULL when nobody is registered with that email.
-- status: pending | done | no_account | locked (5 wrong codes) | replaced (a newer code was sent)
-- A pending row past expires_at counts as expired.
CREATE TABLE IF NOT EXISTS password_resets (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  account_id INTEGER REFERENCES college_accounts(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  code_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  ip TEXT,
  used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS password_resets_email_idx ON password_resets (lower(email), created_at DESC);
CREATE INDEX IF NOT EXISTS password_resets_created_idx ON password_resets (created_at DESC);

-- Staff two-factor (Google Authenticator, staffSecurity.js). Secrets are stored encrypted.
-- totp_pending = a secret being set up, not confirmed yet. totp_last_step stops a code being used twice.
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT NOT NULL DEFAULT 0;

-- Browsers allowed to open the Core login and the dashboard (staffSecurity.js). Only a hash of each
-- browser's cookie is kept. While at least one device is active, every other browser gets 404.
CREATE TABLE IF NOT EXISTS trusted_devices (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  last_seen TIMESTAMPTZ,
  last_ip TEXT,
  user_agent TEXT,
  revoked_at TIMESTAMPTZ
);
-- One-time links that make a browser trusted: 15 minutes, used once. Made in the dashboard (Trusted
-- devices tab) or on the server (src/scripts/newDeviceLink.js). Only a hash of the link is kept.
CREATE TABLE IF NOT EXISTS device_links (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  device_id INTEGER REFERENCES trusted_devices(id) ON DELETE SET NULL
);

-- IP addresses the CP blocked in the dashboard (Blocked IPs tab). See ipBlock.js.
CREATE TABLE IF NOT EXISTS blocked_ips (
  ip TEXT PRIMARY KEY,
  reason TEXT,
  blocked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  hits INTEGER NOT NULL DEFAULT 0,
  last_seen TIMESTAMPTZ
);
`;

// Creates the tables if they do not exist
export async function migrate() {
  await pool.query(SCHEMA);
  await splitMemberTitles();
}

// "Events HOD" -> department "Events", level "HOD". Titles like "Chairperson (CP)" are left as they are.
const MEMBER_LEVELS = { hod: 'HOD', manager: 'Manager', member: 'Member' };
async function splitMemberTitles() {
  const rows = await many('SELECT id, role FROM members WHERE level IS NULL');
  for (const r of rows) {
    const m = /^(.+?)\s+(hod|manager|member)$/i.exec(String(r.role).trim());
    if (m) await exec('UPDATE members SET department = $1, level = $2 WHERE id = $3', [m[1], MEMBER_LEVELS[m[2].toLowerCase()], r.id]);
  }
}

// Creates only what is required to start: the Chairperson login (from CP_EMAIL / CP_PASSWORD).
// Events, sponsors, members and colleges are added by the team from the dashboard.
export async function seed() {
  if (!(await one("SELECT id FROM users WHERE role = 'cp'"))) {
    if (process.env.CP_EMAIL && process.env.CP_PASSWORD) {
      const hash = await bcrypt.hash(process.env.CP_PASSWORD, 12);
      await exec(
        "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ('Chairperson', $1, $2, 'cp', $3)",
        [process.env.CP_EMAIL.toLowerCase(), hash, Date.now()]
      );
      console.log('Chairperson login created from CP_EMAIL / CP_PASSWORD');
    } else {
      console.warn('No Chairperson login yet. Set CP_EMAIL and CP_PASSWORD in server/.env and restart.');
    }
  }
}