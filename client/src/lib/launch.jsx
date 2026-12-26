// client/src/lib/launch.jsx
// Which pages are OPEN right now. Everything else shows a "Coming soon" page and disappears from the
// menu, the footer and the Home page buttons. To open a page later, add its path to LIVE_PAGES
// (for example '/events'), rebuild, and it appears everywhere by itself.

import { Link } from 'react-router-dom';
import { SITE } from '../config.js';

export const LIVE_PAGES = [
  '/',          // Home
  '/about',     // About Us (+ FAQ)
  '/members',   // Members (core committee)
  '/contact',   // Contact Us
  '/signin',    // CL / ACL sign in and registration
  '/register',
  '/college',   // CL / ACL page after sign in
  '/events',
  '/archive',   // Archive
  '/sponsors',  // Sponsors
];

// Staff pages stay open but are not in any menu: staff type the address themselves.
const ALWAYS_OPEN = [SITE.staffLoginPath, '/dashboard', '/thank-you'].filter(Boolean);

export function isLive(to) {
  const path = String(to || '').split(/[?#]/)[0] || '/';
  if (path === '/') return true;
  return [...LIVE_PAGES, ...ALWAYS_OPEN].some((p) => p !== '/' && (path === p || path.startsWith(`${p}/`)));
}

/** A normal link when the page is open, plain text when it is not. */
export function PageLink({ to, children, ...rest }) {
  return isLive(to) ? <Link to={to} {...rest}>{children}</Link> : <>{children}</>;
}

/** Wrap a route's page: shows the page when it is open, "Coming soon" when it is not. */
export function Gate({ to, children }) {
  return isLive(to) ? children : <ComingSoon />;
}

export function ComingSoon() {
  return (
    <section className="page-shell">
      <div className="page-inner" style={{ textAlign: 'center' }}>
        <header className="page-hero">
          <p className="eyebrow">Coming soon</p>
          <h1>This page opens soon</h1>
          <p className="lead">We are getting it ready. Until then you can read about Tremor, meet the team or write to us.</p>
        </header>
        <div className="row" style={{ justifyContent: 'center', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link className="btn primary" to="/">Home</Link>
          <Link className="btn" to="/about">About Us</Link>
          <Link className="btn" to="/contact">Contact Us</Link>
        </div>
      </div>
    </section>
  );
}