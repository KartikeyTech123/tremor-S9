// server/src/mailer.js
// Confirmation emails from Team Tremor.
//
//   studentRegistered      a student signed up for a Sports event on the Events page (routes/Students.js)
//   collegeRegistered      a CL or ACL registered their college (routes/college.js)
//   collegeLoginCreated    the CP made a CL / ACL login in the dashboard (routes/contingentAdmin.js)
//   adminQuery             a copy of every contact query, to the admin (routes/public.js)
//   adminSecurityAlert     every security alert (lockouts, rate limits), to the admin (tracking.js)
//
// The admin address is ALERT_EMAIL in server/.env (Kartikeys2007@gmail.com when it is not set).
// Every email is saved in the email_log table and shown in the dashboard's Emails tab (CP), where
// each kind of email can also be switched off on its own.
//
// Sent through any SMTP account (Hostinger, Gmail with an app password, Zoho, Brevo ...), set in server/.env:
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (optional), MAIL_REPLY_TO (optional)
// Without SMTP_HOST / SMTP_USER / SMTP_PASS no email is sent and the site works exactly as before.
//
// Sending never slows down or breaks a registration: it starts after the reply has gone to the
// browser, and a failure is only written to the activity log ("email_sent" / "email_failed").
// Passwords are never put in an email.
//
// The words of each email are in the "the emails" section at the bottom. Each one is a list of
// blocks (paragraph, heading, list, table, button ...), and the HTML and the plain-text copy are
// both made from that one list, so they always say the same thing.

import nodemailer from 'nodemailer';
import { write, onAlert } from './tracking.js';
import { one, exec } from './db.js';

const env = (k) => String(process.env[k] || '').trim();
const SMTP_HOST = env('SMTP_HOST');
const SMTP_PORT = Number(env('SMTP_PORT')) || 587;
const SMTP_USER = env('SMTP_USER');
const SMTP_PASS = env('SMTP_PASS');
const FROM = env('MAIL_FROM') || (SMTP_USER ? `Team Tremor <${SMTP_USER}>` : '');
const REPLY_TO = env('MAIL_REPLY_TO') || undefined;
// Links in the emails always point at the live site, even when sent from a test server
const SITE = (env('SITE_URL') || 'https://hindujatremor.com').replace(/\/+$/, '');
const SITE_HOST = SITE.replace(/^https?:\/\//, '');
// Contact queries and security alerts are copied to this inbox
export const ALERT_EMAIL = env('ALERT_EMAIL') || 'Kartikeys2007@gmail.com';

export const mailEnabled = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transport = mailEnabled
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465, // 465 = TLS from the start; 587 = STARTTLS
      requireTLS: SMTP_PORT === 587, // never send the password unencrypted on the normal port
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      pool: true,
      maxConnections: 2,
      connectionTimeout: 15000,
      socketTimeout: 20000
    })
  : null;

if (!mailEnabled) console.log('Email: off (set SMTP_HOST, SMTP_USER and SMTP_PASS in server/.env to send confirmations).');

// ---------- fest details used in the emails ----------
const FEST = {
  name: 'TREMOR S9 · Eclipse',
  theme: 'Age of Renaissance',
  college: 'K.P.B. Hinduja College of Commerce',
  area: 'Worli, Mumbai',
  address: 'Sadhana House, Pandurang Budhkar Marg, Behind Mahindra Towers, Worli, Mumbai 400018',
  dates: '3 to 5 January 2027',
  starts: '3 January 2027',
  email: 'tremor@hindujacollege.com',
  phone: '+91 99494 20780'
};
const ROLE_NAME = { cl: 'Contingent Leader (CL)', acl: 'Assistant Contingent Leader (ACL)' };

// ---------- the look: one dark card with a pink top edge, like the site ----------
const C = {
  page: '#03070b', card: '#071421', line: '#1d3346', edge: '#173247',
  text: '#e3edf3', soft: '#b3c5d1', label: '#8fb3c7', foot: '#6f8ea3',
  pink: '#ff4f9a', ice: '#9fe9ff', white: '#ffffff'
};
const FONT = "Helvetica,Arial,'Segoe UI',sans-serif";
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Inline text: a string, or a list of pieces such as { b: 'bold' }, { pink: 'pink bold' }, { a: 'label', href }
const inlineHtml = (t) => (Array.isArray(t) ? t : [t]).map((p) => {
  if (typeof p === 'string') return esc(p);
  if (p.b) return `<b style="color:${C.white}">${esc(p.b)}</b>`;
  if (p.pink) return `<b style="color:${C.pink}">${esc(p.pink)}</b>`;
  if (p.a) return `<a href="${esc(p.href)}" style="color:${C.ice};text-decoration:underline">${esc(p.a)}</a>`;
  return '';
}).join('');
const inlineText = (t) => (Array.isArray(t) ? t : [t]).map((p) => (typeof p === 'string' ? p : p.b || p.pink || p.a || '')).join('');

const P = (t, extra = '') => `<p style="margin:0 0 16px;color:${C.text};font-size:15px;line-height:1.6${extra}">${inlineHtml(t)}</p>`;

const blockHtml = {
  p: (b) => P(b.text),
  // A few lines with no gap between them (e.g. the fest details)
  lines: (b) => `<p style="margin:0 0 16px;color:${C.text};font-size:15px;line-height:1.6">${b.lines.map(inlineHtml).join('<br>')}</p>`,
  h: (b) => `<p style="margin:22px 0 8px;color:${C.white};font-size:15px;font-weight:bold">${esc(b.text)}</p>`,
  ul: (b) => `<ul style="margin:0 0 16px;padding-left:22px;color:${C.text};font-size:15px;line-height:1.6">${b.items.map((i) => `<li style="margin:0 0 6px">${inlineHtml(i)}</li>`).join('')}</ul>`,
  ol: (b) => `<ol style="margin:0 0 16px;padding-left:22px;color:${C.text};font-size:15px;line-height:1.6">${b.items.map((i) => `<li style="margin:0 0 8px">${inlineHtml(i)}</li>`).join('')}</ol>`,
  rows: (b) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border:1px solid ${C.line};border-radius:10px;border-collapse:separate;border-spacing:0">
      ${b.rows.map(([k, v], i) => `<tr>
        <td style="padding:12px 16px;${i ? `border-top:1px solid ${C.line};` : ''}color:${C.label};font-size:13px;width:34%;vertical-align:top">${esc(k)}</td>
        <td style="padding:12px 16px;${i ? `border-top:1px solid ${C.line};` : ''}color:${C.white};font-size:14px">${esc(v)}</td>
      </tr>`).join('')}
    </table>`,
  code: (b) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;border:1px solid ${C.pink};border-radius:10px">
      <tr><td style="padding:14px 16px">
        <p style="margin:0;color:${C.label};font-size:12px;letter-spacing:2px;text-transform:uppercase">${esc(b.label)}</p>
        <p style="margin:6px 0 0;color:${C.white};font-size:26px;font-weight:bold;letter-spacing:2px">${esc(b.value)}</p>
      </td></tr>
    </table>`,
  button: (b) => `<p style="margin:6px 0 24px"><a href="${esc(b.href)}" style="display:inline-block;padding:13px 24px;border-radius:999px;background:${C.pink};color:#1a0410;font-weight:bold;font-size:14px;text-decoration:none">${esc(b.label)}</a></p>`,
  sign: (b) => `<p style="margin:22px 0 0;color:${C.text};font-size:15px;line-height:1.6">${esc(b.text)}<br><b style="color:${C.white}">Team Tremor</b></p>`
};
const blockText = {
  p: (b) => inlineText(b.text),
  lines: (b) => b.lines.map(inlineText).join('\n'),
  h: (b) => b.text,
  ul: (b) => b.items.map((i) => `• ${inlineText(i)}`).join('\n'),
  ol: (b) => b.items.map((i, n) => `${n + 1}. ${inlineText(i)}`).join('\n'),
  rows: (b) => b.rows.map(([k, v]) => `${k}: ${v}`).join('\n'),
  code: (b) => `${b.label}: ${b.value}`,
  button: (b) => `${b.label}: ${b.href}`,
  sign: (b) => `${b.text}\nTeam Tremor`
};

/** One email: { title, subtitle, preheader, blocks, footer: [lines] } -> { html, text } */
function render({ title, subtitle, preheader, blocks, footer }) {
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT}">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${esc(preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:${C.card};border:1px solid ${C.edge};border-top:4px solid ${C.pink};border-radius:14px">
        <tr><td style="padding:28px 28px 6px">
          <p style="margin:0;color:${C.ice};font-size:12px;font-weight:bold;letter-spacing:4px;text-transform:uppercase">${esc(FEST.name)}</p>
          <h1 style="margin:14px 0 0;color:${C.white};font-family:${FONT};font-weight:bold;font-size:26px;line-height:1.25">${esc(title)}</h1>
          ${subtitle ? `<p style="margin:6px 0 0;color:${C.soft};font-size:15px">${esc(subtitle)}</p>` : ''}
        </td></tr>
        <tr><td style="padding:20px 28px 26px">
          ${blocks.map((b) => blockHtml[b.type](b)).join('\n          ')}
        </td></tr>
        <tr><td style="padding:16px 28px 20px;border-top:1px solid ${C.edge};color:${C.foot};font-size:12px;line-height:1.6">
          ${footer.map(inlineHtml).join('<br>')}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  const text = [title, subtitle, '', ...blocks.flatMap((b) => [blockText[b.type](b), '']), ...footer.map(inlineText)]
    .filter((l, i, all) => !(l === '' && all[i - 1] === ''))
    .join('\n');
  return { html, text };
}

// ---------- the kinds of email, each with its own on / off switch (dashboard, Emails tab) ----------
export const EMAIL_TYPES = {
  student_registered: 'Student registered for a Sports event on the Events page (sent to the student)',
  college_registered: 'CL / ACL registered their college (sent to the CL / ACL)',
  college_login_created: 'CP made a CL / ACL login (sent to the CL / ACL)',
  password_reset: 'Forgot password code (sent to the CL / ACL; switched off = nobody can reset)',
  admin_query: 'New contact query (sent to the admin)',
  admin_security: 'Security alert (sent to the admin)'
};
// "college_registered_cl" -> "college_registered"
export const typeOf = (tag) => Object.keys(EMAIL_TYPES).find((t) => tag === t || tag.startsWith(`${t}_`)) || tag;

const OFF_KEY = 'email_types_off';
/** The email types switched off in the dashboard. */
export async function emailTypesOff() {
  const row = await one('SELECT value FROM site_settings WHERE key = $1', [OFF_KEY]);
  try {
    const list = JSON.parse(row?.value || '[]');
    return new Set(Array.isArray(list) ? list.filter((t) => EMAIL_TYPES[t]) : []);
  } catch {
    return new Set();
  }
}
export async function setEmailTypeOn(type, on) {
  if (!EMAIL_TYPES[type]) throw new Error('Unknown email type.');
  const off = await emailTypesOff();
  if (on) off.delete(type); else off.add(type);
  await exec(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [OFF_KEY, JSON.stringify([...off])]
  );
  return off;
}

function logEmail({ type, tag, to, subject, status, error = null }) {
  exec(
    'INSERT INTO email_log (type, tag, recipient, subject, status, error) VALUES ($1, $2, $3, $4, $5, $6)',
    [type, tag, String(to || '').slice(0, 254), String(subject || '').slice(0, 200), status, error ? String(error).slice(0, 200) : null]
  ).catch((err) => console.error('Email log failed:', err.message));
}

// ---------- sending ----------
/**
 * Sends in the background. Never throws. Every try is saved in email_log (the dashboard's Emails tab),
 * and, when there is a request, in the activity log too. req may be null (security alerts).
 */
export function sendMail(req, { to, subject, html, text, tag }) {
  if (!to) return;
  const type = typeOf(tag);
  setImmediate(async () => {
    try {
      if (!mailEnabled) return logEmail({ type, tag, to, subject, status: 'not_set_up' });
      if ((await emailTypesOff()).has(type)) return logEmail({ type, tag, to, subject, status: 'off' });
      await transport.sendMail({ from: FROM, to, replyTo: REPLY_TO, subject, html, text });
      logEmail({ type, tag, to, subject, status: 'sent' });
      if (req) write({ req, event: 'email_sent', target: `${tag}: ${to}` });
    } catch (err) {
      console.error(`Email "${tag}" to ${to} failed:`, err.message);
      logEmail({ type, tag, to, subject, status: 'failed', error: err.code || err.message });
      if (req) write({ req, status: 500, event: 'email_failed', target: `${tag}: ${String(err.code || err.message).slice(0, 60)}` });
    }
  });
}

// ---------- the emails ----------
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
const siteLink = (p) => ({ a: `${SITE_HOST}${p}`, href: `${SITE}${p}` });

/** A student signed up for one event from the Events page. */
export function studentRegistered(req, s) {
  const event = s.event_name;
  // category = its name ("Cultural"), category_key = the Events page key ("cultural")
  const kind = [s.category, s.tier].filter(Boolean).join(', ');
  const rulesHref = s.event_slug && s.category_key
    ? `${SITE}/events?c=${encodeURIComponent(s.category_key)}&g=${encodeURIComponent(s.event_slug)}`
    : `${SITE}/events`;
  const mail = render({
    title: `Welcome to Tremor, ${firstName(s.full_name)}!`,
    subtitle: 'We’re really glad you’re joining us.',
    preheader: `Your registration for ${event} is in.`,
    blocks: [
      { type: 'p', text: ['Your registration for ', { pink: event }, ' is in. Here’s what we have:'] },
      { type: 'rows', rows: [
        ['Event', kind ? `${event} (${kind})` : event],
        ['Name', s.full_name],
        ['College', s.college],
        ['Mobile', s.phone],
        ['Email', s.email]
      ].filter(([, v]) => v) },
      { type: 'p', text: ['Tremor runs from ', { b: FEST.dates }, '.'] },
      { type: 'button', label: `Read the rules for ${event}`, href: rulesHref },
      { type: 'h', text: 'Before the day' },
      { type: 'ul', items: [
        'Carry a valid college ID and a government-issued photo ID.',
        'Reach the venue at least 1.5 hours before your event. Registration closes 30 minutes before it starts.',
        'Phones and AI tools aren’t allowed during events unless the organisers say so.'
      ] },
      { type: 'p', text: 'Spotted a mistake in your details, or have a question? Just reply to this email.' },
      { type: 'sign', text: 'See you at Eclipse,' }
    ],
    footer: [
      [`${FEST.college} · `, siteLink('')],
      'You’re getting this because you registered for an event on the Tremor website.'
    ]
  });
  sendMail(req, {
    to: s.email,
    tag: 'student_registered',
    subject: `You're in: ${event} at ${FEST.name}`,
    ...mail
  });
}

/**
 * The CL / ACL welcome. byTeam = the CP made the login in the dashboard (they did not choose a
 * password themselves, and their partner's login is made by the team too).
 */
function contingentWelcome(a, { byTeam = false } = {}) {
  const isCl = a.role === 'cl';
  const role = ROLE_NAME[a.role] || String(a.role).toUpperCase();
  const steps = [];
  if (!byTeam) {
    steps.push(isCl
      ? ['Ask your Assistant Contingent Leader (ACL) to register at ', siteLink('/register'),
        ' as ACL, using exactly the same college name. They will join your contingent under the same code.']
      : ['If your CL has not registered yet, ask them to register at ', siteLink('/register'),
        ' as CL, using exactly the same college name. They will join you under the same code.']);
  }
  steps.push(byTeam
    ? ['Sign in any time at ', siteLink('/signin'), ' with this email address and the password Team Tremor gives you. For your safety, it is never sent by email.']
    : ['Sign in any time at ', siteLink('/signin'), ' with this email address and the password you chose.']);
  steps.push('Keep an eye on your inbox. We will write to you when student and event registrations open in your portal.');

  const blocks = [
    { type: 'p', text: `Hi ${firstName(a.name)},` },
    { type: 'p', text: ['You are now registered as the ', role, ' of ', { pink: a.college_name }, '.'] }
  ];
  if (a.cc_code) {
    blocks.push(
      { type: 'code', label: a.code_label || 'Your CC code', value: a.cc_code },
      { type: 'p', text: isCl
        ? 'This code stands for your college all through the fest: on event registrations, schedules and results. Please keep it handy and share it with your contingent.'
        : 'You and your Contingent Leader (CL) share this code. It stands for your college all through the fest: on event registrations, schedules and results.' }
    );
  }
  blocks.push(
    { type: 'h', text: 'What to do next' },
    { type: 'ol', items: steps },
    { type: 'h', text: 'The fest' },
    { type: 'lines', lines: [`${FEST.name}, ${FEST.theme}`, `${FEST.college}, ${FEST.area}`, `Starts ${FEST.starts}`] }
  );
  if (!isCl || byTeam) {
    blocks.push(
      { type: 'p', text: ['Questions? Reply to this email, write to ', { a: FEST.email, href: `mailto:${FEST.email}` }, ` or call ${FEST.phone}.`] },
      { type: 'p', text: byTeam
        ? ['Team Tremor will never ask for your password. If this login is not meant for you, please let us know at ', { a: FEST.email, href: `mailto:${FEST.email}` }, '.']
        : ['Team Tremor will never ask for your password. If you did not register, please let us know at ', { a: FEST.email, href: `mailto:${FEST.email}` }, '.'] }
    );
  }
  blocks.push({ type: 'sign', text: 'See you under the eclipse,' });

  return render({
    title: `Welcome to ${FEST.name}!`,
    preheader: a.cc_code ? `${a.code_label || 'Your CC code'}: ${a.cc_code}` : `You are now the ${role} of ${a.college_name}.`,
    blocks,
    footer: [FEST.college, FEST.address, siteLink('')]
  });
}

const contingentSubject = (a) =>
  `Welcome to ${FEST.name}: you're the ${String(a.role).toUpperCase()} of ${a.college_name}`;

/** A CL or ACL registered their college on the sign-in page. */
export function collegeRegistered(req, a) {
  sendMail(req, {
    to: a.email,
    tag: `college_registered_${a.role}`,
    subject: contingentSubject(a),
    ...contingentWelcome(a)
  });
}

/** The CP created a CL / ACL login for a college in the dashboard. The password is shared separately. */
export function collegeLoginCreated(req, a) {
  sendMail(req, {
    to: a.email,
    tag: `college_login_created_${a.role}`,
    subject: contingentSubject(a),
    ...contingentWelcome(a, { byTeam: true })
  });
}

/** The 6-digit code for "Forgot password" on the sign-in page. minutes = how long it works. */
export function passwordResetCode(req, { email, name, code, minutes }) {
  const mail = render({
    title: 'Your password reset code',
    preheader: `Your code is ${code}. It works for ${minutes} minutes.`,
    blocks: [
      { type: 'p', text: `Hi ${firstName(name)},` },
      { type: 'p', text: 'Someone asked to reset the password of your CL / ACL login. Enter this code on the sign-in page:' },
      { type: 'code', label: 'Your code', value: code },
      { type: 'p', text: `It works for ${minutes} minutes, and only once.` },
      { type: 'p', text: ['If you did not ask for this, ignore this email: your password stays the same. Team Tremor will never ask you for this code. Questions? Write to ', { a: FEST.email, href: `mailto:${FEST.email}` }, '.'] },
      { type: 'sign', text: 'See you under the eclipse,' }
    ],
    footer: [FEST.college, FEST.address, siteLink('')]
  });
  sendMail(req, { to: email, tag: 'password_reset', subject: `${code} is your Tremor password reset code`, ...mail });
}

// ---------- to the admin (ALERT_EMAIL) ----------
const adminFooter = ['Sent by the Tremor website to the admin inbox. Change the address with ALERT_EMAIL in server/.env.'];
const stamp = () => new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

/** A new contact query (CL / ACL or sponsor), copied to the admin. */
export function adminQuery(req, q) {
  const kind = q.kind === 'sponsor' ? 'Sponsor query' : 'CL / ACL query';
  const mail = render({
    title: `New ${kind.toLowerCase()}`,
    subtitle: q.subject || 'No subject',
    preheader: `${q.name}: ${String(q.message).slice(0, 80)}`,
    blocks: [
      { type: 'rows', rows: [
        ['Type', kind], ['From', q.name], ['Email', q.email], ['Phone', q.phone], ['Organisation', q.org],
        ['Subject', q.subject], ['Received', `${stamp()} IST`]
      ].filter(([, v]) => v) },
      { type: 'h', text: 'Message' },
      { type: 'p', text: q.message },
      { type: 'button', label: 'Open the dashboard', href: `${SITE}/dashboard` }
    ],
    footer: adminFooter
  });
  sendMail(req, { to: ALERT_EMAIL, tag: `admin_query_${q.kind === 'sponsor' ? 'sponsor' : 'event'}`, subject: `[Tremor] ${kind} from ${q.name}`, ...mail });
}

// Security alerts can come in bursts (an attack): the same alert from the same address is emailed
// at most once every 30 minutes, and no more than 20 alert emails go out in an hour.
const ALERT_GAP_MS = 30 * 60 * 1000;
const alertSent = new Map();
let hourStart = 0;
let hourCount = 0;

/** A security alert (login lockout, rate limit ...), emailed to the admin. */
export function adminSecurityAlert(kind, ip, detail) {
  const now = Date.now();
  const key = `${kind}|${ip}`;
  if (now - (alertSent.get(key) || 0) < ALERT_GAP_MS) return;
  if (now - hourStart > 3600 * 1000) { hourStart = now; hourCount = 0; }
  if (hourCount >= 20) return;
  hourCount += 1;
  alertSent.set(key, now);
  for (const [k, t] of alertSent) if (now - t > ALERT_GAP_MS) alertSent.delete(k);

  const mail = render({
    title: 'Security alert',
    subtitle: kind,
    preheader: `${kind} · ${ip}`,
    blocks: [
      { type: 'rows', rows: [['What happened', kind], ['IP address', ip || 'unknown'], ['Details', detail], ['When', `${stamp()} IST`]].filter(([, v]) => v) },
      { type: 'p', text: 'Every alert is also listed in the dashboard under Activity & security.' },
      { type: 'button', label: 'Open the dashboard', href: `${SITE}/dashboard` }
    ],
    footer: adminFooter
  });
  sendMail(null, { to: ALERT_EMAIL, tag: 'admin_security', subject: `[Tremor] Security alert: ${kind}`, ...mail });
}

// Every alert saved by tracking.js is also emailed
onAlert(adminSecurityAlert);
