import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { SITE } from '../config.js';
import { isLive } from '../lib/launch.jsx';

const STAFF_ROLES = ['cp', 'event_hod', 'marketing_hod', 'finance_hod', 'media'];

// Desktop: vertical menu at the bottom left.
// Phones and tablets: a three-line button under the college logo (top right) opens the menu.
// Each link is [to, label]
const LINKS = [
  ['/about', 'About Us'],
  ['/archive', 'Archive'],
  ['/events', 'Events'],
  ['/sponsors', 'Sponsors'],
  ['/members', 'Members'],
  ['/contact', 'Contact Us']
];

export default function BottomNav() {
  const { user, logout } = useAuth();
  const isStaff = user && STAFF_ROLES.includes(user.role);
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  // Close the phone menu when a page opens
  useEffect(() => { setOpen(false); }, [pathname]);

  // Close it with the Esc key
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <nav className={`bnav${open ? ' is-open' : ''}`} aria-label="Main menu">
      <Link to="/" className="bnav-logo" aria-label={`${SITE.festName} ${SITE.edition} home`}>
        <img src="/images/tremor-logo.png" alt="" className="bnav-logo-img" />
      </Link>

      {/* Top right: college logo, and under it the menu button (phones and tablets only) */}
      <div className="bnav-right">
        <a href="https://www.hindujacollege.com" target="_blank" rel="noopener noreferrer" className="bnav-logo-right">
          <img src="/images/college-logo.png" alt="K.P.B. Hinduja College website" className="bnav-logo-img" />
        </a>
        <button
          type="button"
          className="bnav-burger"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="bnav-links"
          onClick={() => setOpen((o) => !o)}
          data-track="nav:burger"
        >
          <span /><span /><span />
        </button>
      </div>

      {/* Dark layer behind the open phone menu; tap it to close */}
      <div className="bnav-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />

      <div className="bnav-links" id="bnav-links">
        {LINKS.filter(([to]) => isLive(to)).map(([to, label]) => (
          <NavLink key={to} to={to} className="bnav-link" data-track={`nav:${to}`}>{label}</NavLink>
        ))}

        {user ? (
          <>
            {isStaff && (
              <NavLink to="/dashboard" className="bnav-link bnav-cta" data-track="nav:dashboard">Dashboard</NavLink>
            )}
            <button type="button" className="bnav-link bnav-cta" onClick={logout} data-track="nav:signout">Sign out</button>
          </>
        ) : (
          <NavLink to="/signin" className="bnav-link bnav-cta" data-track="nav:signin">Sign In</NavLink>
        )}
      </div>
    </nav>
  );
}