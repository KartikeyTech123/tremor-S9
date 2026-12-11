import { Link } from 'react-router-dom';
import { isLive } from '../lib/launch.jsx';
import { SITE } from '../config.js';

// Footer: nav links in one row, address bottom-left (2 lines),
// Terms / Privacy / Contact us bottom-right.
const NAV = [
  ['Home', '/'],
  ['Events', '/events'],
  ['Backbone', '/members'],
  ['Sign in', '/signin'],
  ['FAQ', '/about#faq']
];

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

      <p className="copy">© {new Date().getFullYear()} {SITE.festName} · {SITE.college}</p>
    </footer>
  );
}