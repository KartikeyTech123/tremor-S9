import { Link } from 'react-router-dom';
import { SITE } from '../config.js';

// Footer: nav links in one row, address bottom-left (2 lines),
// Terms / Privacy / Contact us bottom-right.
const NAV = [
  ['Home', '/'],
  // ['Events', '/events'],  // hidden for now; uncomment to bring it back
  ['Members', '/members'],
  ['Sign in', '/signin'],
  ['FAQ', '/about#faq']
];

export default function Footer() {
  return (
    <footer className="footer ft">
      <nav className="ft-nav" aria-label="Footer">
        {NAV.map(([label, to]) => (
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
        <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>
        <a href={`tel:+91${SITE.contactPhone.replace(/\D/g, '').slice(-10)}`}>{SITE.contactPhone}</a>
      </div>

      <p className="copy">© {new Date().getFullYear()} {SITE.festName} · {SITE.college}</p>
    </footer>
  );
}