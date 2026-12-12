import { Link } from 'react-router-dom';
import { isLive } from '../lib/launch.jsx';
import { SITE } from '../config.js';

// Footer: nav links in one row, address bottom-left (2 lines),
// Terms / Privacy / Contact us bottom-right, then "Follow us" (Instagram).
const NAV = [
  ['Home', '/'],
  ['Events', '/events'],
  ['Backbone', '/members'],
  ['Sign in', '/signin'],
  ['FAQ', '/about#faq']
];

// Instagram logo, drawn inline so it needs no image file
function InstagramIcon() {
  return (
    <svg className="ft-insta" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="ft-insta-bg" cx="0.3" cy="1.05" r="1.15">
          <stop offset="0" stopColor="#ffd975" />
          <stop offset="0.25" stopColor="#fa8f32" />
          <stop offset="0.5" stopColor="#e4405f" />
          <stop offset="0.75" stopColor="#c32aa3" />
          <stop offset="1" stopColor="#5b51d8" />
        </radialGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#ft-insta-bg)" />
      <rect x="4.6" y="4.6" width="14.8" height="14.8" rx="4.4" fill="none" stroke="#fff" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="3.5" fill="none" stroke="#fff" strokeWidth="1.7" />
      <circle cx="16.3" cy="7.7" r="1.05" fill="#fff" />
    </svg>
  );
}

export default function Footer() {
  return (
    <footer className="footer ft">
      <nav className="ft-nav" aria-label="Footer">
        {NAV.filter(([, to]) => isLive(to)).map(([label, to]) => (
          <Link key={label} to={to}>{label}</Link>
        ))}
      </nav>

      <address className="ft-address">
        <span>{SITE.college}</span>
        <span>{String(SITE.address || '').replace(/,\s*$/, '')}</span>
      </address>

      <div className="ft-legal">
        <Link to="/terms">Terms &amp; Conditions</Link>
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/contact" className="ft-contact">Contact us</Link>
      </div>

      <div className="ft-follow">
        <span>Follow us</span>
        <a href={SITE.instagram} target="_blank" rel="noopener noreferrer" aria-label={`Follow us on Instagram, ${SITE.instagramHandle} (opens in a new tab)`}>
          <InstagramIcon />
          {SITE.instagramHandle}
        </a>
      </div>

      <p className="copy">© {new Date().getFullYear()} {SITE.festName} · {SITE.college}</p>
    </footer>
  );
}