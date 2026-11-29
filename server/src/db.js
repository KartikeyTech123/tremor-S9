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

// Staff roles (secret staff login page, stored in "users")
export const STAFF_ROLES = ['cp', 'event_hod', 'marketing_hod', 'finance_hod', 'media', 'pr'];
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
CREATE TABLE IF NOT EXISTS members (
  id SERIAL PRIMARY KEY,
  team TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT,
  parent_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
  sort INTEGER DEFAULT 0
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
-- Small switches the staff can flip from the dashboard (for example the CL / ACL sign-up mode).
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

// Creates the tables if they do not exist
export async function migrate() {
  await pool.query(SCHEMA);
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