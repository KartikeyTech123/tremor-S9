// client/src/components/SchedulePopup.jsx
// The pop-up a visitor sees when they open the site: the three days of Tremor, where each one happens,
// and a Google Maps link for every venue (no times). Once per browser tab session,
// after the intro film, and only on the public pages (not the sign-in, college portal or staff pages).
// It also opens on demand: openVenues() (the "Venues & Dates" button on the home page).
// Venues and days are in ../schedule.js. Styles: "sp-" at the end of ../styles.css.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useIntroPlaying } from './IntroGate.jsx';
import { DAYS, VENUES } from '../schedule.js';
import { SITE } from '../config.js';

const SEEN_KEY = 'tremor_flow_seen';
const PUBLIC = ['/', '/about', '/archive', '/events', '/sponsors', '/members', '/contact'];

const OPEN_EVENT = 'tremor:venues';
/** Opens the pop-up from anywhere (a button on a page). */
export const openVenues = () => window.dispatchEvent(new Event(OPEN_EVENT));

const seen = () => { try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } };

export default function SchedulePopup() {
  const { pathname } = useLocation();
  const playing = useIntroPlaying();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const path = pathname.replace(/\/+$/, '') || '/';
  const here = PUBLIC.includes(path) && path !== SITE.staffLoginPath;

  useEffect(() => {
    if (playing || !here || seen()) return undefined;
    const t = setTimeout(() => setOpen(true), 600); // a moment after the page appears
    return () => clearTimeout(t);
  }, [playing, here]);

  // Opened by a button, on any page
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  const close = () => {
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked */ }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return undefined;
    const last = document.activeElement;
    box.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); last?.focus?.(); };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="sp-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sp" role="dialog" aria-modal="true" aria-labelledby="sp-title" tabIndex={-1} ref={box}>
        <button type="button" className="sp-x" onClick={close} aria-label="Close">&times;</button>
        <p className="sp-kicker">Tremor Season 9 · Eclipse: Age of Renaissance</p>
        <h2 id="sp-title" className="sp-title">3 to 5 January 2027</h2>
        <p className="sp-sub">Three days, five venues. Tap a venue to open it in Google Maps.</p>

        <ol className="sp-days">
          {DAYS.map((d) => (
            <li key={d.n} className="sp-day">
              <div className="sp-day-head">
                <span className="sp-day-n">Day {d.n}</span>
                <span className="sp-day-date">{d.date}</span>
              </div>
              <p className="sp-day-title">{d.title}</p>
              <ul className="sp-places">
                {d.places.map((p) => {
                  const v = VENUES[p.venue];
                  return (
                    <li key={p.venue}>
                      <a href={v.map} target="_blank" rel="noopener noreferrer" data-track={`schedule:map:${p.venue}`}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
                        </svg>
                        <span>
                          {d.places.length > 1 && <small>{p.what}</small>}
                          <b>{v.name}</b>
                        </span>
                        <em>Maps</em>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>

        <div className="sp-actions">
          <Link className="sp-btn sp-btn-main" to="/events" onClick={close} data-track="schedule:events">See the events</Link>
          <button type="button" className="sp-btn sp-btn-ghost" onClick={close}>Close</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
