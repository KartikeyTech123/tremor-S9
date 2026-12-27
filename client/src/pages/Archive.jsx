// Past Sessions (/archive): the moving background (TremorBackground, scene "archive") shows a moon
// inside an engraved dial with the nine seasons. Scrolling the page turns the dial from season to season.
// A season with photos turns the moon into a ball of that season's photos: swipe it to spin it,
// tap a photo or the "See all photos" button to open the album. Season 9 ends the page with the eclipse.
// Each card shows that season's chairpersons (pastChairs.js; names can be corrected in Dashboard -> Past chairpersons).
// Photos come from Dashboard -> Past sessions (each photo's season number; the ones ticked "Highlight" go first).
// Styles: ../archive.css (classes start with "ar-").

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import TremorBackground from '../components/TremorBackground.jsx';
import { api } from '../lib/api.js';
import { FOUNDED, FOUNDERS, PAST_CHAIRS, chairLabel, nameOf, themeOf } from '../pastChairs.js';
import '../archive.css';

const PAST_SEASONS = [1, 2, 3, 4, 5, 6, 7, 8];

const MAX_PER_SEASON = 64; // the photo ball holds up to 64 photos

// photos of each season, highlights first; videos stay out of the ball
function bySeason(items) {
  const out = {};
  for (const m of items) {
    if (m.kind === 'video' || !m.file_url || !PAST_SEASONS.includes(Number(m.season))) continue;
    (out[m.season] = out[m.season] || []).push(m);
  }
  for (const k of Object.keys(out)) {
    out[k] = [...out[k].filter((m) => m.featured), ...out[k].filter((m) => !m.featured)].slice(0, MAX_PER_SEASON);
  }
  return out;
}

// The chairpersons of one season: round portraits in a turning ring of light, names underneath.
// They come in one after the other when the card scrolls into view (archive.css, "ar-cp").
function Chairs({ season, saved }) {
  const { people } = PAST_CHAIRS[season];
  const box = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || !('IntersectionObserver' in window)) { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className={`ar-cps${seen ? ' is-in' : ''}`} ref={box}>
      <p className="ar-cps-label">{chairLabel(people)}</p>
      <ul className="ar-cps-list">
        {people.map((m, i) => (
          <li className="ar-cp" key={m.id} style={{ '--i': i }}>
            <span className="ar-cp-ring">
              {m.photo
                ? <img src={m.photo} alt="" width="600" height="600" loading="lazy" decoding="async" draggable="false" />
                : <span className="ar-cp-initial" aria-hidden="true">{nameOf(m, saved).charAt(0)}</span>}
            </span>
            <span className="ar-cp-name">{nameOf(m, saved)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Archive() {
  const [items, setItems] = useState([]);
  const [saved, setSaved] = useState({}); // names corrected in the dashboard
  const [themes, setThemes] = useState({}); // season themes typed in the dashboard
  useEffect(() => {
    api('/media').then(setItems).catch(() => setItems([]));
    api('/past-chairs').then((d) => { setSaved(d.names || {}); setThemes(d.themes || {}); }).catch(() => {});
  }, []);
  const seasons = useMemo(() => bySeason(items), [items]);

  return (
    <PageShell className="archive">
      <TremorBackground scene="archive" />

      <header className="ar-open">
        <div className="ar-head" data-tremor-header>
          <h1 className="chrome-text">Archive</h1>
          <p className="lead">Eight seasons of Tremor. Scroll to turn the dial.</p>
          <p className="ar-founders">Founded in {FOUNDED} by {FOUNDERS}</p>
        </div>
      </header>

      {PAST_SEASONS.map((n) => {
        const photos = seasons[n] || [];
        const info = PAST_CHAIRS[n];
        return (
          <section
            className="ar-season"
            key={n}
            data-tremor-season={n}
            {...(photos.length ? { 'data-tremor-list': photos.map((m) => encodeURI(m.file_url)).join(' ') } : {})}
          >
            <article className="ar-card">
              <h2 className="chrome-text">Season {n}</h2>
              {/* the season's theme in place of its year; the year shows until a theme is typed in the dashboard */}
              {themeOf(n, themes)
                ? <p className="ar-theme">{themeOf(n, themes)}</p>
                : <p className="ar-year">{info.year}</p>}
              <Chairs season={n} saved={saved} />
              {photos.length > 0
                ? <button type="button" className="btn primary ar-see" data-tremor-open={n}>See all {photos.length} photos</button>
                : <p className="ar-soon">Photos coming soon</p>}
            </article>
          </section>
        );
      })}

      <section className="ar-last" data-tremor-season="9">
        <h2 className="chrome-text">Season 9</h2>
        {themeOf(9, themes) && <p className="ar-theme">{themeOf(9, themes)}</p>}
        <p className="lead">3 to 5 January 2027</p>
        <div className="ar-last-cps"><Chairs season={9} saved={saved} /></div>
        <Link className="btn primary" to="/events" data-track="archive:events">See the events</Link>
      </section>
    </PageShell>
  );
}
