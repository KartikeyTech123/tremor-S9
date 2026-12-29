import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { migrate, seed, pool } from './db.js';
import { applyEventsVersion, applySchedule, seedFestEvents } from './festEvents.js';
import { siteFiles } from './siteFiles.js';
import { visitorMiddleware, requestLogger, alert, write } from './tracking.js';
import { csrfCheck, CSRF_COOKIE, isProd, STAFF_LOGIN_PATH, staffIpAllowed } from './security.js';
import { staffGate, staffAreaAllowed, redeemDeviceLink, peekDeviceLink } from './staffSecurity.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import staffRoutes from './routes/staff.js';
import collegeRoutes from './routes/college.js';
import contingentAdminRoutes from './routes/contingentAdmin.js';
import { studentPublicRoutes, studentStaffRoutes } from './routes/Students.js';
import { ipBlocker, loadBlocked } from './ipBlock.js';
import { photoGuard } from './photoGuard.js';

const app = express();
app.disable('x-powered-by');
// Needed behind a proxy (Render, Railway, Nginx, Cloudflare) so req.ip and req.secure are real
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

// IP addresses blocked by the CP in the dashboard (Blocked IPs tab) get a 403 for everything
app.use(ipBlocker);

// ---------- Pages (shared by the sitemap, robots and the 404 handling) ----------
// Public pages: listed in sitemap.xml
const PUBLIC_PAGES = ['/', '/about', '/events', '/members', '/contact', '/privacy', '/terms'];
// Pages that show "Coming soon" for now (client/src/lib/launch.jsx): real pages, but not in the sitemap
// and not indexed. When one opens, move it up to PUBLIC_PAGES.
const COMING_SOON_PAGES = ['/archive', '/sponsors'];
// Staff pages: never listed anywhere; hidden from unlisted IPs when STAFF_ALLOWED_IPS is set
const STAFF_PAGES = [STAFF_LOGIN_PATH, '/dashboard'];
// Real pages that search engines must NOT index (login areas, thank-you)
const PRIVATE_PAGES = ['/signin', '/register', '/college', '/thank-you', ...COMING_SOON_PAGES, ...STAFF_PAGES];
const KNOWN_PAGES = new Set([...PUBLIC_PAGES, ...PRIVATE_PAGES]);
const siteUrl = (req) =>
  (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

// ---------- HTTPS ----------
// FORCE_HTTPS=1 sends every http:// visit to https:// (behind a proxy, also set TRUST_PROXY=1,
// otherwise every request looks like http and the redirect would loop).
if (process.env.FORCE_HTTPS === '1') {
  app.use((req, res, next) => {
    if (req.secure || req.path === '/api/health') return next();
    if (!['GET', 'HEAD'].includes(req.method)) return res.status(403).json({ error: 'Use https.' });
    return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
  });
}

// ---------- Security headers ----------
// Scripts: this site + Google Analytics only. No inline scripts are allowed.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://www.googletagmanager.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.google-analytics.com', 'https://*.googletagmanager.com'],
        mediaSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
        objectSrc: ["'none'"],
        frameSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'self'"],
        upgradeInsecureRequests: isProd ? [] : null
      }
    },
    // Browsers remember "always use https" for a year
    strictTransportSecurity: isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false
  })
);
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
});

// ---------- Body parsing ----------
app.use(express.json({ limit: '50kb', strict: true }));
app.use(cookieParser());
app.use(visitorMiddleware);

// ---------- Rate limits (flood / brute-force protection) ----------
// Each limit is per IP. When one IP hits a limit, it is saved as a security alert (once per window).
const alerted = new Set();
const limiter = (name, windowMin, limit, error, extra = {}) =>
  rateLimit({
    ...extra,
    windowMs: windowMin * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, _next, options) => {
      const key = `${name}|${req.ip}`;
      if (!alerted.has(key)) {
        alerted.add(key);
        setTimeout(() => alerted.delete(key), options.windowMs).unref();
        alert(`Rate limit hit: ${name}`, req.ip, req.originalUrl);
      }
      res.status(options.statusCode).json({ error });
    }
  });

// ---------- Photos and videos: hard to copy (photoGuard.js) ----------
// Copiers, scripts, a photo opened on its own and other websites get "not found". The limit stops anyone
// pulling the whole site: far above what a visitor needs (every page with all its photos, many times over).
app.use(photoGuard);
app.use(['/images', '/uploads', '/videos', '/tremor-bg'], limiter('files', 10, 3000, 'Too many requests.'));

// ---------- Health check (load balancers, uptime monitors) ----------
// Own generous limit and not logged, so monitors don't fill the activity log.
app.get('/api/health', limiter('health', 1, 120, 'Too many requests.'), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const started = Date.now();
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'ok', dbLatencyMs: Date.now() - started, uptimeSeconds: Math.round(process.uptime()) });
  } catch {
    res.status(503).json({ status: 'error', database: 'unreachable' });
  }
});

app.use('/api', limiter('api', 15, 600, 'Too many requests. Please slow down.'));
app.use('/api/auth/login', limiter('staff-login', 15, 25, 'Too many sign-in attempts. Try again in 15 minutes.'));
// CL / ACL sign-in (on top of the per-email lockout in collegeSession.js)
app.use('/api/college/auth/login', limiter('college-login', 15, 25, 'Too many sign-in attempts. Try again in 15 minutes.'));
// CL / ACL registration: also limited, so CC codes can't be guessed
app.use('/api/college/auth/register', limiter('college-register', 15, 15, 'Too many registration attempts. Try again in 15 minutes.'));
// Forgot password: codes asked for, and codes / new passwords tried (on top of the per-email limits in routes/college.js)
app.use('/api/college/auth/forgot', limiter('college-forgot', 15, 30, 'Too many password reset attempts. Try again in 15 minutes.'));
// Contact form: stops one person (or bot) flooding the team's inbox
app.use('/api/contact', limiter('contact', 15, 5, 'You have sent several messages already. Please wait 15 minutes.',
  { skipFailedRequests: true })); // typos (400 errors) don't use up the 5
// Sports sign-up on the Events page: stops one person (or bot) filling the list
app.use('/api/students/register', limiter('student-register', 15, 10,
  'You have sent several registrations already. Please wait 15 minutes and try again.',
  { skipFailedRequests: true })); // typos (400 errors) don't use up the 10
// Page-view tracking: stops the activity log being flooded
app.use('/api/track', limiter('track', 15, 300, 'Too many requests.'));

app.use('/api', requestLogger);

app.get('/api/csrf', (req, res) => {
  let token = req.cookies?.[CSRF_COOKIE];
  if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) {
    token = crypto.randomBytes(24).toString('hex');
    res.cookie(CSRF_COOKIE, token, { sameSite: 'strict', secure: isProd, path: '/' });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ token });
});

app.use('/api', csrfCheck);

// Staff sign-in and every staff API: invisible (404) outside STAFF_ALLOWED_IPS and, once a device is
// trusted, to every browser that is not a trusted device (staffSecurity.js)
app.use(['/api/auth', '/api/staff'], staffGate);

app.use('/api/auth', authRoutes);                          // staff sign-in
app.use('/api/college', collegeRoutes);                    // CL / ACL sign-in and portal (separate login)
app.use('/api/staff/contingent', contingentAdminRoutes);   // CP / PR HOD view of colleges
app.use('/api/staff/students', studentStaffRoutes);         // CP / PR HOD: students who registered on the Events page
app.use('/api/staff', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, staffRoutes);
app.use('/api/students', studentPublicRoutes);              // Events page: are registrations open?
app.use('/api', publicRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---------- SEO files ----------
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(
    [
      'User-agent: *', 'Disallow: /api/',
      // photos are not for search engines; the share picture and the icon stay open for link previews
      'Disallow: /images/', 'Disallow: /uploads/', 'Disallow: /videos/', 'Disallow: /tremor-bg/',
      'Allow: /images/og-image.jpg', 'Allow: /images/favicon.png',
      '', `Sitemap: ${siteUrl(req)}/sitemap.xml`, ''
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const base = siteUrl(req);
  const today = new Date().toISOString().slice(0, 10);
  const urls = PUBLIC_PAGES.map((p) =>
    `  <url><loc>${base}${p === '/' ? '/' : p}</loc><lastmod>${today}</lastmod>` +
    `<changefreq>${p === '/' || p === '/events' ? 'weekly' : 'monthly'}</changefreq>` +
    `<priority>${p === '/' ? '1.0' : p === '/privacy' || p === '/terms' ? '0.3' : '0.7'}</priority></url>`
  ).join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  );
});

// Only public media is served (ID documents live in server/private and are never served here)
app.use('/uploads', express.static(path.resolve('uploads'), { dotfiles: 'deny', index: false, maxAge: '7d' }));

// ---------- One-time link that makes this browser a trusted staff device (staffSecurity.js) ----------
// Works once, for 15 minutes. A wrong or used link looks like any address that doesn't exist.
// Opening the link only shows a "Trust this device" button; the link is used when the button is pressed.
// WhatsApp, Gmail, Telegram and others open a link by themselves to make a preview: that must not use it up.
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const deviceHeaders = (res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
};
const devicePage = (label, token) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Trust this device</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05070c;color:#e8f4fb;font:16px/1.5 system-ui,sans-serif;padding:24px;box-sizing:border-box}
main{max-width:420px;text-align:center}h1{font-size:1.6rem;margin:0 0 8px}p{color:#9fb3c2;margin:0 0 24px}
button{font:inherit;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:14px 28px;border:0;border-radius:999px;background:linear-gradient(90deg,#e6f6ff,#1c9be6);color:#05070c;cursor:pointer}
</style></head><body><main><h1>Trust this device</h1>
<p>This browser will be saved as <b>${escapeHtml(label)}</b> and can open the Core login. Press the button within 15 minutes of the link being made.</p>
<form method="post" action="/device/${escapeHtml(token)}"><button type="submit">Trust this device</button></form>
</main></body></html>`;

const deviceLimit = limiter('device-link', 15, 20, 'Too many requests.');
app.get('/device/:token', deviceLimit, async (req, res, next) => {
  try {
    deviceHeaders(res);
    const label = staffIpAllowed(req) ? await peekDeviceLink(req.params.token) : null;
    if (!label) {
      write({ req, status: 404, event: 'device_link_refused' });
      return res.redirect(302, '/404');
    }
    return res.status(200).type('html').send(devicePage(label, req.params.token));
  } catch (err) {
    return next(err);
  }
});

app.post('/device/:token', deviceLimit, async (req, res, next) => {
  try {
    deviceHeaders(res);
    // only the button on our own page (a browser says where a form came from)
    const site = req.get('sec-fetch-site');
    const origin = req.get('origin');
    const host = req.get('host');
    const fromUs = (!site || site === 'same-origin') && (!origin || origin === 'null' || new URL(origin).host === host);
    const label = fromUs && staffIpAllowed(req) ? await redeemDeviceLink(req, res, req.params.token) : null;
    if (!label) {
      write({ req, status: 404, event: 'device_link_refused' });
      return res.redirect(303, '/404');
    }
    write({ req, event: 'device_trusted', target: label });
    alert('New trusted staff device added', req.ip, label);
    return res.redirect(303, STAFF_LOGIN_PATH);
  } catch (err) {
    return next(err);
  }
});

// ---------- The website ----------
const dist = path.resolve('../client/dist');
if (fs.existsSync(dist)) {
  const indexHtml = path.join(dist, 'index.html');
  // Pictures, videos and built files: compressed and cached (siteFiles.js). index.html is never cached.
  app.use(siteFiles(dist));
  app.get('*', async (req, res, next) => {
    const page = req.path.replace(/\/+$/, '') || '/';
    res.setHeader('Cache-Control', 'no-cache');
    // Staff page from an unlisted IP or an untrusted browser: send them to an address that doesn't exist
    try {
      if (STAFF_PAGES.includes(page) && !(await staffAreaAllowed(req))) return res.redirect(302, '/404');
    } catch (err) {
      return next(err);
    }
    if (PRIVATE_PAGES.includes(page)) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    // Login page and dashboard on a trusted device: tell the page the Core Login address. It is in no other
    // page and not in the website's code, so the address can't be read off the public site.
    if (STAFF_PAGES.includes(page)) {
      try {
        const html = await fs.promises.readFile(indexHtml, 'utf8');
        return res.status(200).type('html').send(html.replace('</head>', `<meta name="tremor-staff-path" content="${STAFF_LOGIN_PATH}"></head>`));
      } catch (err) {
        return next(err);
      }
    }
    // Unknown address: real 404 status (so search engines don't index it); React shows the 404 page
    res.status(KNOWN_PAGES.has(page) ? 200 : 404).sendFile(indexHtml);
  });
}

// ---------- Errors ----------
// Never show stack traces or database details to visitors
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'That request is too large.' });
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('Server error:', err?.message);
  res.status(status).json({ error: status < 500 && err?.expose ? err.message : 'Something went wrong. Please try again.' });
});

process.on('unhandledRejection', (err) => console.error('Unhandled promise rejection:', err?.message || err));

// ---------- Start ----------
// Create tables and starting content first, then start listening
const port = Number(process.env.PORT) || 4000;
try {
  await migrate();
  await seed();
  await seedFestEvents();
  await applyEventsVersion();
await applySchedule(); // each event's date and venue from the event flow, once
  const blockedCount = await loadBlocked();
  console.log(`Connected to PostgreSQL and tables are ready.${blockedCount ? ` ${blockedCount} blocked IP address(es).` : ''}`);
  const server = app.listen(port, () => console.log(`Tremor server running on http://localhost:${port}`));
  // Slow-request (slowloris) protection: drop connections that send headers or bodies too slowly
  server.headersTimeout = 20_000;
  server.requestTimeout = 120_000; // large media uploads still have time
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 100;

  const shutdown = (signal) => {
    console.log(`${signal} received: closing server...`);
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
} catch (err) {
  console.error('Could not connect to PostgreSQL:', err.message);
  console.error('Check DATABASE_URL in server/.env and that PostgreSQL is running.');
  await pool.end().catch(() => {});
  process.exit(1);
}