// client/src/components/PortalShell.jsx
// The frame of the contingent dashboard (pages/CollegePortal.jsx): side menu, top bar, and on phones
// a bottom menu. Also its icons and the eclipse that shows how many students are in an event.
// Styles: "cd-" classes at the end of styles.css.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const PATHS = {
  home: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v9h12v-9" /></>,
  add: <><circle cx="10" cy="8" r="3.5" /><path d="M3.5 19.5c.6-3.6 3.2-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9M18 14v6M15 17h6" /></>,
  students: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 19.5c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M15.5 4.9a3.5 3.5 0 0 1 0 6.2M18 14.5c1.9.8 3.1 2.5 3.5 5" /></>,
  teams: <><circle cx="12" cy="8.5" r="3" /><path d="M6.5 19.5c.4-3.4 2.6-5 5.5-5s5.1 1.6 5.5 5" /><path d="M5.6 11.4a2.3 2.3 0 1 1 .9-4.4M2.5 17c.2-1.9 1-3.1 2.4-3.7M18.4 11.4a2.3 2.3 0 1 0-.9-4.4M21.5 17c-.2-1.9-1-3.1-2.4-3.7" /></>,
  events: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  forms: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
  excel: <><path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14" /></>,
  rules: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M9 9h6M9 13h6" /></>,
  help: <><path d="M4 5h16v11H9l-5 4z" /><path d="M8.5 10.5h7" /></>,
  out: <><path d="M14 4H6v16h8M10 12h10M16.5 8.5 20 12l-3.5 3.5" /></>,
  site: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c5 5.5 5 11.5 0 17M12 3.5c-5 5.5-5 11.5 0 17" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />
};

export function Icon({ name }) {
  return (
    <svg className="cd-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/* The moon covers the sun as more students join an event: everyone in = a total eclipse */
export function Eclipse({ percent, label }) {
  const gap = (1 - percent / 100) * 62;
  return (
    <svg className={`cd-eclipse${percent >= 100 ? ' is-total' : ''}`} viewBox="0 0 160 160" role="img" aria-label={label}>
      <defs>
        <radialGradient id="cd-sun" cx=".38" cy=".35" r=".8">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".45" stopColor="#9fe9ff" /><stop offset="1" stopColor="#a67bff" />
        </radialGradient>
        <radialGradient id="cd-glow">
          <stop offset=".5" stopColor="#b18cff" stopOpacity=".55" /><stop offset=".72" stopColor="#8f6bff" stopOpacity=".2" /><stop offset="1" stopColor="#8f6bff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="cd-disc"><circle cx="80" cy="80" r="47" /></clipPath>
      </defs>
      <circle cx="80" cy="80" r="80" fill="url(#cd-glow)" />
      <circle cx="80" cy="80" r="47" fill="url(#cd-sun)" />
      <g clipPath="url(#cd-disc)">
        <circle className="cd-moon" cx="80" cy="80" r="44.5" style={{ transform: `translate(${gap * 1.25}px, ${gap * -0.95}px)` }} />
      </g>
    </svg>
  );
}

/**
 * items: [{ id, label, icon, count? }]  the pages of the dashboard, in order
 * view / go: the open page, and the function that opens one
 */
export default function PortalShell({ items, view, go, me, excelUrl, onSignOut, search, onSearch, regsOpen, children }) {
  const [menu, setMenu] = useState(false); // phones: the side menu slides in
  const side = useRef(null);
  const opener = useRef(null);

  useEffect(() => { setMenu(false); }, [view]);
  useEffect(() => {
    if (!menu) return undefined;
    side.current?.querySelector('button')?.focus();
    const back = opener.current;
    const onKey = (e) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      back?.focus?.();
    };
  }, [menu]);
  const openMenu = (e) => { opener.current = e.currentTarget; setMenu(true); };

  const navButton = (it) => (
    <button key={it.id} type="button" className="cd-nav" aria-current={view === it.id ? 'page' : undefined} onClick={() => { go(it.id); setMenu(false); }}>
      <Icon name={it.icon} /><span>{it.label}</span>
      {it.count !== undefined && <b>{it.count}</b>}
    </button>
  );
  const role = me.account.role.toUpperCase();

  return (
    <div className="cd">
      <div className={`cd-back${menu ? ' is-on' : ''}`} onClick={() => setMenu(false)} aria-hidden="true" />

      <aside className={`cd-side${menu ? ' is-open' : ''}`} ref={side} aria-label="Dashboard menu">
        <button type="button" className="cd-iconbtn cd-side-close" onClick={() => setMenu(false)} aria-label="Close menu"><Icon name="close" /></button>
        <Link to="/" className="cd-brand" aria-label="TREMOR Season 9 home">
          <img src="/images/tremor-logo-small.webp" alt="" width="300" height="150" />
        </Link>
        <div className="cd-college">
          <b>{me.college.name}</b>
          {me.college.cc_code && <span>CC code <strong>{me.college.cc_code}</strong></span>}
        </div>

        <nav className="cd-group" aria-label="Contingent">
          {items.map(navButton)}
        </nav>

        <div className="cd-group">
          <p className="cd-group-name">More</p>
          <a className="cd-nav" href={excelUrl}><Icon name="excel" /><span>Download Excel</span></a>
          <Link className="cd-nav" to="/events"><Icon name="rules" /><span>Event rules</span></Link>
          <Link className="cd-nav" to="/contact"><Icon name="help" /><span>Ask Team Tremor</span></Link>
          <Link className="cd-nav" to="/"><Icon name="site" /><span>Main website</span></Link>
          <button type="button" className="cd-nav" onClick={onSignOut}><Icon name="out" /><span>Sign out</span></button>
        </div>
      </aside>

      <div className="cd-main">
        <div className="cd-top">
          <Link to="/" className="cd-top-brand" aria-label="TREMOR Season 9 home">
            <img src="/images/tremor-logo-small.webp" alt="" width="300" height="150" />
          </Link>
          <label className="cd-search">
            <Icon name="search" />
            <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search your students" aria-label="Search your students" />
          </label>
          <span className={`cd-pill ${regsOpen ? 'is-open' : 'is-closed'}`}>{regsOpen ? 'Registrations open' : 'Registrations closed'}</span>
          <span className="cd-user"><i aria-hidden="true">{role}</i><span>{me.account.name}</span></span>
          <button type="button" className="cd-iconbtn cd-top-menu" onClick={openMenu} aria-label="Open menu" aria-expanded={menu}><Icon name="menu" /></button>
        </div>

        <div className="cd-page">{children}</div>
      </div>

      <nav className="cd-tabs" aria-label="Quick menu">
        {items.filter((it) => ['overview', 'register', 'students'].includes(it.id)).map((it) => (
          <button key={it.id} type="button" aria-current={view === it.id ? 'page' : undefined} onClick={() => go(it.id)}>
            <Icon name={it.icon} /><span>{it.short || it.label}</span>
          </button>
        ))}
        <button type="button" onClick={openMenu} aria-expanded={menu}><Icon name="menu" /><span>More</span></button>
      </nav>
    </div>
  );
}
