// server/src/staffActivity.js
// Dashboard tab "Staff activity" (CP only): every Core login, when they signed in, from which device and
// address, and what they did, in plain words. Built from activity_logs (tracking.js), nothing extra is saved.
// Routes (staff.js):  GET /api/staff/staff-activity?days=   GET /api/staff/staff-activity/:id?days=&views=1

import { one, many } from './db.js';

const DAY = 24 * 3600 * 1000;
export const activityDays = (v) => ([1, 7, 30, 90].includes(Number(v)) ? Number(v) : 7);

const FAILED = ['login_failed', 'login_blocked', 'login_2fa_failed'];
const WRITES = ['POST', 'PUT', 'PATCH', 'DELETE'];
// requests that happen by themselves on every page, not something the person did
const NOISE = /^\/api\/(auth\/me|auth\/beacon-logout|csrf|track)\b/;

// ---------- a server request in plain words ----------
const AREA = {
  accounts: 'Team logins', analytics: 'Activity & security', logs: 'Activity & security', devices: 'Trusted devices',
  emails: 'Emails', events: 'Events & rules', 'ip-blocks': 'Blocked IPs', media: 'Past sessions: photo & video',
  members: 'Team members', 'password-resets': 'Password resets', 'past-chairs': 'Past seasons & chairpersons',
  queries: 'Contact queries', 'security-watch': 'Security watch', sponsors: 'Sponsors', today: 'Today’s visits',
  vhods: 'Vice Heads of Department', 'staff-activity': 'Staff activity'
};
const CONTINGENT = {
  'signup-mode': 'College sign-up mode', 'event-registrations': 'Event registration switch',
  'required-docs': 'Required student documents', overview: 'Colleges overview', registrations: 'College registrations',
  students: 'College students', 'cc-codes': 'CC codes', colleges: 'Colleges & contingents', accounts: 'College logins'
};
const STUDENTS = {
  open: 'Event registrations open / closed', 'category-open': 'Registrations by category',
  'google-forms': 'Google Forms', '': 'Student registrations'
};

function area(path) {
  const p = path.replace(/\?.*$/, '');
  const parts = p.split('/').filter(Boolean); // api, staff, ...
  if (parts[1] === 'auth') return 'Core login';
  if (parts[1] !== 'staff') return p;
  const [, , first = '', second = '', third = ''] = parts;
  if (first === 'contingent') {
    if (second === 'colleges' && third && parts[4] === 'accounts') return 'College logins';
    if (second === 'colleges' && third && parts[4] === 'students') return 'One college’s students';
    return CONTINGENT[second] || 'Colleges & contingents';
  }
  if (first === 'students') return STUDENTS[/^\d+$/.test(second) ? '' : second] || 'Student registrations';
  return AREA[first] || first.replace(/-/g, ' ');
}

/** "Changed Sponsors", "Downloaded the Excel list", ... */
export function describeRequest(method, path) {
  const p = String(path || '');
  if (/\.xlsx$/.test(p)) return 'Downloaded an Excel list';
  if (/\/docs\/(aadhaar|college_id)$/.test(p)) return `Opened a student’s ${p.endsWith('aadhaar') ? 'Aadhaar card' : 'college ID card'}`;
  if (/\/accounts\/\d+\/reset-2fa$/.test(p)) return 'Reset a team login’s two-factor';
  if (/\/accounts\/\d+\/reset-password$/.test(p)) return 'Reset a college login’s password';
  if (/\/devices\/links$/.test(p) && method === 'POST') return 'Made a trusted-device link';
  const a = area(p);
  if (method === 'GET') return `Looked at ${a}`;
  if (method === 'POST') return `Added something in ${a}`;
  if (method === 'DELETE') return `Deleted something in ${a}`;
  return `Changed ${a}`;
}

const EVENT = {
  login_success: 'Signed in', logout: 'Signed out', exit_site: 'Closed the website',
  login_failed: 'Typed a wrong password', login_blocked: 'Sign-in blocked (too many wrong passwords)',
  login_2fa_failed: 'Typed a wrong two-factor code', login_password_ok: 'Password right, asked for the two-factor code',
  login_2fa_setup_started: 'Started setting up two-factor'
};

function describe(r) {
  if (r.event === 'staff_action') return { what: 'Made a change', detail: r.target };
  if (r.event === 'page_view') return { what: 'Opened a page', detail: r.path };
  if (r.event === 'click') return { what: 'Clicked', detail: r.target };
  if (EVENT[r.event]) {
    const how = r.event === 'login_success' && /two-factor turned on/.test(r.target || '') ? 'Turned on two-factor' : null;
    return { what: EVENT[r.event], detail: how };
  }
  if (r.event && r.event !== 'request') return { what: r.event.replace(/_/g, ' '), detail: r.target };
  return { what: describeRequest(r.method, r.path), detail: null };
}

export function device(ua = '') {
  if (!ua) return 'Unknown device';
  const os = /iphone|ipad/i.test(ua) ? 'iPhone / iPad' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows'
    : /mac os/i.test(ua) ? 'Mac' : /linux/i.test(ua) ? 'Linux' : 'Other';
  const br = /edg\//i.test(ua) ? 'Edge' : /opr\//i.test(ua) ? 'Opera' : /chrome|crios/i.test(ua) ? 'Chrome'
    : /firefox|fxios/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Browser';
  const kind = /ipad|tablet/i.test(ua) ? 'Tablet' : /mobile|android|iphone/i.test(ua) ? 'Phone' : 'Computer';
  return `${kind} · ${os} · ${br}`;
}

// ---------- everyone at once ----------
export async function staffSummary(days) {
  const since = Date.now() - days * DAY;
  const people = await many(
    `SELECT u.id, u.name, u.email, u.role, u.level, u.totp_enabled,
            count(*) FILTER (WHERE l.event = 'login_success')::int AS logins,
            count(*) FILTER (WHERE l.event = 'request' AND l.method = ANY($2) AND l.status < 400
                              AND l.path NOT LIKE '/api/auth/%')::int AS changes,
            count(*) FILTER (WHERE l.event = 'request' AND l.method = 'GET' AND l.status < 400
                              AND l.path LIKE '/api/staff/%')::int AS views,
            max(l.ts) AS last_seen
       FROM users u
       LEFT JOIN activity_logs l ON l.user_id = u.id AND l.ts > $1
      WHERE u.role <> 'student'
      GROUP BY u.id
      ORDER BY max(l.ts) DESC NULLS LAST, u.name`,
    [since, WRITES]
  );
  const [lastLogins, failed] = await Promise.all([
    many(
      `SELECT DISTINCT ON (user_id) user_id, ts, ip, user_agent FROM activity_logs
        WHERE event = 'login_success' AND user_id IS NOT NULL ORDER BY user_id, ts DESC`
    ),
    many(
      `SELECT lower(target) AS email, count(*)::int AS n, max(ts) AS last FROM activity_logs
        WHERE event = ANY($1) AND ts > $2 AND target IS NOT NULL GROUP BY lower(target)`,
      [FAILED, since]
    )
  ]);
  const loginOf = new Map(lastLogins.map((r) => [r.user_id, r]));
  const failOf = new Map(failed.map((r) => [r.email, r]));
  const now = Date.now();
  return {
    days,
    people: people.map((p) => {
      const l = loginOf.get(p.id);
      const f = failOf.get(String(p.email).toLowerCase());
      return {
        id: p.id, name: p.name, email: p.email, role: p.role, level: p.level, two_factor: p.totp_enabled,
        logins: p.logins, changes: p.changes, views: p.views,
        failed: f ? f.n : 0, failed_last: f ? Number(f.last) : null,
        last_seen: p.last_seen ? Number(p.last_seen) : null,
        online: Boolean(p.last_seen && now - Number(p.last_seen) < 30 * 60 * 1000),
        last_login: l ? { ts: Number(l.ts), ip: l.ip, device: device(l.user_agent) } : null
      };
    })
  };
}

// ---------- one person ----------
export async function staffDetail(id, days, withViews) {
  const person = await one(`SELECT id, name, email, role, level, totp_enabled FROM users WHERE id = $1 AND role <> 'student'`, [id]);
  if (!person) return null;
  const since = Date.now() - days * DAY;
  const raw = await many(
    `SELECT id, ts, method, path, status, event, target, ip, user_agent FROM activity_logs
      WHERE ts > $2 AND (user_id = $1 OR (event = ANY($3) AND lower(target) = lower($4)))
      ORDER BY ts DESC LIMIT 3000`,
    [id, since, FAILED, person.email]
  );

  // A change is logged twice (the request and its "staff_action" line): keep the clearer one
  const actionTimes = raw.filter((r) => r.event === 'staff_action').map((r) => Number(r.ts));
  const twin = (r) => r.event === 'request' && WRITES.includes(r.method) && actionTimes.some((t) => Math.abs(t - Number(r.ts)) < 3000);
  const writes = raw.filter((r) => r.event === 'request' && WRITES.includes(r.method) && String(r.path).startsWith('/api/staff/'));
  // the change line takes its words ("Changed Sponsors") from the request it belongs to
  const twinOf = (r) => {
    let best = null;
    for (const w of writes) {
      const gap = Math.abs(Number(w.ts) - Number(r.ts));
      if (gap < 3000 && (!best || gap < best.gap)) best = { w, gap };
    }
    return best?.w || null;
  };

  const rows = [];
  const areas = new Map();
  const devices = new Map();
  const ips = new Map();
  for (const r of raw) {
    if (NOISE.test(r.path || '')) continue;
    if (r.event === 'request' && r.path && !r.path.startsWith('/api/staff/') && !r.path.startsWith('/api/auth/')) continue; // public pages' data
    const isView = (r.event === 'request' && r.method === 'GET') || r.event === 'page_view' || r.event === 'click';
    const failedReq = r.event === 'request' && r.status >= 400;
    if (r.event === 'request' && WRITES.includes(r.method) && !failedReq && r.path.startsWith('/api/staff/')) {
      const a = area(r.path);
      areas.set(a, (areas.get(a) || 0) + 1);
    }
    if (r.user_agent) devices.set(device(r.user_agent), (devices.get(device(r.user_agent)) || 0) + 1);
    if (r.ip) ips.set(r.ip, Math.max(ips.get(r.ip) || 0, Number(r.ts)));
    if (twin(r)) continue;
    if (isView && !withViews) continue;
    const d = describe(r);
    if (r.event === 'staff_action') {
      const w = twinOf(r);
      if (w) d.what = describeRequest(w.method, w.path);
    }
    rows.push({
      id: r.id, ts: Number(r.ts), what: d.what, detail: d.detail, ip: r.ip,
      kind: FAILED.includes(r.event) || failedReq ? 'bad' : r.event === 'staff_action' || (r.event === 'request' && !isView) ? 'change'
        : String(r.event).startsWith('login') || r.event === 'logout' ? 'login' : 'view',
      refused: failedReq ? r.status : null
    });
    if (rows.length >= 400) break;
  }

  return {
    person: { id: person.id, name: person.name, email: person.email, role: person.role, level: person.level, two_factor: person.totp_enabled },
    days,
    rows,
    total: raw.length,
    areas: [...areas].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    devices: [...devices].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    ips: [...ips].map(([ip, last]) => ({ ip, last })).sort((a, b) => b.last - a.last).slice(0, 10)
  };
}
