// client/src/pages/Events.jsx
// Events page.
//   /events                     the four categories, then how points work
//   /events?c=sports            one category and its events
//   /events?c=sports&g=six-mania  that event's pop-up (rules, points, "Sign in to register")
// Registration is done by a college's CL / ACL, in the college portal: the button goes to /signin.
// The Cultural online round uses Google Forms instead while staff have them switched on.
// Text and rules live in ../eventsData.js. Styles are at the end of ../styles.css (classes start with "ev-").
//
// Motion: cards fade up as they scroll into view (data-rv), tilt and light up under the pointer,
// and ripple when pressed (the `fx` handlers). All of it is skipped for people who ask for reduced motion.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import { useIntroPlaying } from '../components/IntroGate.jsx';
import { api } from '../lib/api.js';
import { SITE } from '../config.js';
import { CATEGORIES, CATEGORY_ORDER, CONDUCT, NO_SHOW, POINTS, TIERS } from '../eventsData.js';

const fmt = (n) => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-IN');
const tierClass = (t) => 'ev-tier-' + t.toLowerCase().replace(/\s+/g, '');
/* ---------- The list of events ----------
   The live list comes from the server (/api/fest-events), where the team edits it in the dashboard.
   The built-in list in eventsData.js shows for the moment it takes to load, or if loading fails. */
const FALLBACK = CATEGORY_ORDER.flatMap((k) => CATEGORIES[k].events.map((e) => ({ ...e, cat: k, status: 'open', podium: e.podium || 3 })));
function makeCatalog(list) {
  const byCat = Object.fromEntries(CATEGORY_ORDER.map((k) => [k, list.filter((e) => e.cat === k)]));
  return { all: list, byCat, find: (slug) => list.find((e) => e.slug === slug) || null };
}
const CatalogCtx = createContext(makeCatalog(FALLBACK));
const useCatalog = () => useContext(CatalogCtx);
const isOpenEvent = (e) => !e || e.status === 'open';
const STATUS_NOTE = { closed: 'Registrations for this event are closed.', coming_soon: 'Registrations for this event open soon. Check back in a few days.' };
const TIER_ORDER = { Flagship: 0, 'Tier 1': 1, 'Tier 2': 2 };

const mq = (q) => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(q).matches;
const REDUCE = mq('(prefers-reduced-motion: reduce)');
const FINE = mq('(hover: hover) and (pointer: fine)');

/* ---------- Motion helpers ---------- */

// Everything marked data-rv inside `root` fades up once it scrolls into view.
// data-in is set straight on the element, so React re-renders never undo it.
function useReveal(root, deps) {
  useEffect(() => {
    const els = [...(root.current?.querySelectorAll('[data-rv]:not([data-in])') || [])];
    if (REDUCE || !('IntersectionObserver' in window)) { els.forEach((el) => el.setAttribute('data-in', '')); return undefined; }
    const io = new IntersectionObserver((list) => {
      list.forEach((en) => {
        if (en.isIntersecting) { en.target.setAttribute('data-in', ''); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

// Pointer effects for a card: a spotlight that follows the cursor, a gentle 3D tilt, a ripple on press
function onFxMove(e) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  el.style.setProperty('--mx', `${x}px`);
  el.style.setProperty('--my', `${y}px`);
  if (FINE && !REDUCE) {
    el.style.setProperty('--ry', `${((x / r.width - 0.5) * 7).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - y / r.height) * 7).toFixed(2)}deg`);
  }
}
function onFxLeave(e) {
  e.currentTarget.style.setProperty('--rx', '0deg');
  e.currentTarget.style.setProperty('--ry', '0deg');
}
function onFxDown(e) {
  if (REDUCE) return;
  const el = e.currentTarget;
  const host = el.querySelector(':scope > .ev-fx');
  if (!host) return;
  const r = el.getBoundingClientRect();
  const d = Math.max(r.width, r.height) * 2.2;
  const s = document.createElement('span');
  s.className = 'ev-ripple';
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  host.appendChild(s);
  s.addEventListener('animationend', () => s.remove());
}
const fx = { onPointerMove: onFxMove, onPointerLeave: onFxLeave, onPointerDown: onFxDown };

// The glow, gradient border and ripples of a card live in this layer, behind its content
const Fx = () => <span className="ev-fx" aria-hidden="true" />;



function Go() {
  return (
    <svg className="ev-go-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 12h11M12.5 7.5 17 12l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// "1 Flagship, 5 Tier 1 and 4 Tier 2"
function tierLine(events) {
  const n = {};
  events.forEach((e) => { n[e.tier] = (n[e.tier] || 0) + 1; });
  const parts = TIERS.filter((t) => n[t]).map((t) => `${n[t]} ${t}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || '';
}

/* ---------- Category icons: briefcase, microphone, trophy, game controller ----------
   Drawn on the usual 24 x 24 icon grid. The line width comes from --ev-stroke, so large
   copies (banner, background) can use a thinner line than the small ones. */
function Emblem({ k, className = 'ev-emblem' }) {
  return (
    <svg className={`ev-ico ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {k === 'management' && (
          <>
            <path d="M8.5 6.5V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5" />
            <rect x="2.5" y="6.5" width="19" height="14" rx="2.5" />
            <path d="M2.5 12.5c2.9 1.3 6 2 9.5 2s6.6-.7 9.5-2" />
            <path d="M12 12.5v3" />
          </>
        )}
        {k === 'cultural' && (
          <>
            <rect x="8.75" y="2.5" width="6.5" height="12" rx="3.25" />
            <path d="M8.75 7.25h2.25M8.75 10h2.25" />
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
            <path d="M12 17.5v3.5M8.5 21h7" />
          </>
        )}
        {k === 'sports' && (
          <>
            <path d="M7 3.5h10v5.5a5 5 0 0 1-10 0z" />
            <path d="M7 5.5H4.75A1.75 1.75 0 0 0 3 7.25c0 2.3 1.7 4.2 4.3 4.7" />
            <path d="M17 5.5h2.25A1.75 1.75 0 0 1 21 7.25c0 2.3-1.7 4.2-4.3 4.7" />
            <path d="M12 14v3.5" />
            <path d="M8 21h8l-.6-3.5H8.6z" />
          </>
        )}
        {k === 'esports' && (
          <>
            <path d="M6.6 6.5h10.8a4 4 0 0 1 3.94 3.3l.86 4.9a2.9 2.9 0 0 1-4.95 2.53L15.7 15.6a2 2 0 0 0-1.45-.6H9.75a2 2 0 0 0-1.45.6l-1.55 1.63A2.9 2.9 0 0 1 1.8 14.7l.86-4.9A4 4 0 0 1 6.6 6.5z" />
            <path d="M6 10.75h4M8 8.75v4" />
            <circle cx="15.5" cy="11.5" r=".6" fill="currentColor" />
            <circle cx="18" cy="9.5" r=".6" fill="currentColor" />
          </>
        )}
      </g>
    </svg>
  );
}

/* ---------- Fixed background: the disco ball film (public/videos/Disco Ball.mp4) on a loop, with slow colour glows over it ----------
   It is placed straight into <body> (a portal), so the page's slide-in animation can never move it:
   it stays fixed behind the page while you scroll. The glows take the colour of the open category.
   The film always plays, also when the computer asks for less motion.
   With data saver on, only the gradient shows. */
function Backdrop({ color }) {
  const vid = useRef(null);
  const intro = useIntroPlaying(); // wait for the opening film to finish before loading this one
  const [failed, setFailed] = useState(() => !!navigator.connection?.saveData);
  const off = failed || intro;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.body.classList.add('ev-on');
    return () => document.body.classList.remove('ev-on');
  }, []);

  useEffect(() => {
    const v = vid.current;
    if (off || !v) return undefined;
    v.muted = true;
    v.playbackRate = 0.85;
    // Pause while the tab is hidden, so it costs nothing in the background
    const run = () => {
      if (document.hidden) { v.pause(); return; }
      const p = v.play();
      if (p && p.catch) p.catch(() => {}); // autoplay blocked: the first frame stays as a still
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [off]);

  return createPortal(
    <div className={`ev-bg ev-t-${color}`} aria-hidden="true">
      <div className="ev-bg-still" />
      {!off && (
        <video
          ref={vid}
          className={`ev-bg-video${ready ? ' is-ready' : ''}`}
          src="/videos/Disco%20Ball.mp4"
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          onLoadedData={() => setReady(true)}
          onPlaying={() => setReady(true)}
          onError={() => setFailed(true)}
        />
      )}
      <div className="ev-orbs">
        <span className="ev-orb ev-orb-1" />
        <span className="ev-orb ev-orb-2" />
        <span className="ev-orb ev-orb-3" />
      </div>
      <div className="ev-bg-veil" />
    </div>,
    document.body
  );
}

/* ---------- Pop-up: one event's rules, and the button to register ---------- */
function EventModal({ game: current, onClose, regOpen }) {
  const box = useRef(null);
  const lastFocus = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const cat = CATEGORIES[current.cat];

  useEffect(() => {
    lastFocus.current = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { closeRef.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const f = box.current.querySelectorAll('a[href],button:not([disabled]),input,select,summary,[tabindex]:not([tabindex="-1"])');
      const list = [...f].filter((el) => el.offsetParent !== null);
      if (!list.length) return;
      const first = list[0];
      const end = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); end.focus(); }
      else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      lastFocus.current?.focus?.();
    };
  }, []);

  const viaForm = !!current.google_form; // Round 1 is online: entries go through the event's Google Form
  const podium = current.podium || 3;
  const pts = POINTS[current.tier];

  return (
    <div className={`ev-modal-wrap ev-t-${cat.color}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ev-modal" role="dialog" aria-modal="true" aria-labelledby="ev-modal-title" tabIndex={-1} ref={box}>
        <button type="button" className="ev-x" onClick={onClose} aria-label="Close">&times;</button>
        <div className="ev-modal-body">
          <p className="ev-modal-cat"><Emblem k={current.cat} className="ev-emblem-sm" />{cat.label}</p>
          <h2 id="ev-modal-title" className="ev-modal-title">{current.name}</h2>
          {current.kind && <p className="ev-modal-kind">{current.kind}</p>}
          <p className="ev-hook">{current.hook}</p>

          <div className="ev-chips">
            <span className={`ev-tier ${tierClass(current.tier)}`}>{current.tier}</span>
            {current.facts.map((c) => <span key={c} className="ev-chip">{c}</span>)}
          </div>

          <h3 className="ev-h3">How it works</h3>
          <p className="ev-about">{current.about}</p>

          <h3 className="ev-h3">Rules and Regulations</h3>
          <ul className="ev-rules">
            {current.rules.map((r, i) => <li key={i}>{r}</li>)}
          </ul>

          <h3 className="ev-h3">What it&rsquo;s worth</h3>
          <div className="ev-podium">
            {['1st', '2nd', '3rd'].slice(0, podium).map((p, i) => (
              <div key={p} className="ev-pod"><span>{p} place</span><strong>{fmt(pts[i])}</strong></div>
            ))}
          </div>

          <div className="ev-modal-bar">
            {viaForm ? (
              current.form_url ? (
                <div className="ev-gform">
                  <p>Round 1 is online. Send your entry through the Google Form.</p>
                  <a className="ev-cta" href={current.form_url} target="_blank" rel="noopener noreferrer"
                    aria-label={`Open the Google Form for ${current.name}, in a new tab`} data-track={`events:google-form:${current.slug}`}>
                    Open the Google Form<Go />
                  </a>
                </div>
              ) : (
                <p className="ev-closed">
                  {current.status === 'closed' ? STATUS_NOTE.closed : 'Round 1 is online. The Google Form for this event opens soon.'}
                </p>
              )
            ) : regOpen && isOpenEvent(current) ? (
              <div className="ev-gform">
                <p>Your college&rsquo;s CL or ACL registers you for this event.</p>
                <Link className="ev-cta" to="/signin" data-track={`events:register:${current.slug}`}>
                  Sign in to register<Go />
                </Link>
              </div>
            ) : (
              <p className="ev-closed">{regOpen ? STATUS_NOTE[current.status] : 'Registrations are closed right now. Check back soon.'}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- How points work ---------- */
function Points() {
  const max = POINTS.Flagship[0];
  return (
    <section className="ev-block" id="points" aria-labelledby="ev-p-title">
      <div className="ev-head" data-rv>
        <p className="ev-kicker">The scoreboard</p>
        <h2 className="ev-title" id="ev-p-title">How points work</h2>
        <p className="ev-sub">
          Every podium finish adds to your contingent&rsquo;s total, and the bigger the event, the more it&rsquo;s worth.
          Signing up and not turning up, or breaking the rules, takes points away.
        </p>
      </div>

      <div className="ev-points">
        <div className="ev-panel ev-glass" data-rv style={{ '--i': 0 }}>
          <h3 className="ev-cap">Points for a podium finish</h3>
          <table className="ev-table">
            <thead><tr><th scope="col">Tier</th><th scope="col">1st</th><th scope="col">2nd</th><th scope="col">3rd</th></tr></thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t}>
                  <th scope="row"><span className={`ev-tier ${tierClass(t)}`}>{t}</span></th>
                  {POINTS[t].map((p, i) => (
                    <td key={i}>
                      {fmt(p)}
                      <span className="ev-bar" style={{ '--w': p / max }} aria-hidden="true" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ev-eg">
            Say your contingent wins a Flagship event and comes 3rd in a Tier 2 event:
            that&rsquo;s {fmt(POINTS.Flagship[0])} + {fmt(POINTS['Tier 2'][2])} = <b>{fmt(POINTS.Flagship[0] + POINTS['Tier 2'][2])} points</b>.
          </p>
        </div>

        <div className="ev-panel ev-glass ev-panel-minus" data-rv style={{ '--i': 1 }}>
          <h3 className="ev-cap">Points taken away</h3>
          <p className="ev-minor">Registered, then didn&rsquo;t take part</p>
          <ul className="ev-minus">
            {NO_SHOW.map(([t, p]) => (
              <li key={t}><span className={`ev-tier ${tierClass(t)}`}>{t}</span><b>{fmt(p)}</b></li>
            ))}
          </ul>
          <p className="ev-minor">On the day</p>
          <ul className="ev-minus">
            {CONDUCT.map(([r, p]) => <li key={r}><span>{r}</span><b>{fmt(p)}</b></li>)}
          </ul>
        </div>
      </div>
      <p className="ev-note" data-rv>
        Showing your college name, registering or submitting late, and going over a time limit can also cost points.
      </p>
    </section>
  );
}

/* ---------- Top of the page ---------- */
function Hero({ regOpen }) {
  const { all } = useCatalog();
  const formsOpen = !regOpen && all.some((e) => e.form_url); // website closed, online round still running
  return (
    <section className="ev-hero" aria-labelledby="ev-h-title">
      <div className="ev-hero-copy">
        <p className={`ev-live${regOpen || formsOpen ? '' : ' is-off'}`} data-rv style={{ '--i': 0 }}>
          <span className="ev-live-dot" aria-hidden="true" />
          {regOpen ? 'Registrations are open' : formsOpen ? 'Cultural online round is open' : 'Registrations are closed for now'}
          <span className="ev-live-sep" aria-hidden="true">·</span>
          Season 9 &middot; Eclipse
        </p>
        <h1 className="ev-hero-title" id="ev-h-title" data-rv style={{ '--i': 1 }}>
          <span className="chrome-text">Events</span>
        </h1>
        <p className="ev-hero-tag" data-rv style={{ '--i': 2 }}>
          {all.length} ways to make your name <span className="ev-grad-text">this January.</span>
        </p>
        <p className="ev-hero-lead" data-rv style={{ '--i': 3 }}>
          Three days, 3 to 5 January 2027. Find the one you&rsquo;d love to win,
          read how it works, and have your college&rsquo;s CL or ACL sign in to register you.
        </p>
        {SITE.eventsPdf?.url && (
          <p className="ev-hero-pdf" data-rv style={{ '--i': 4 }}>
            <a className="ev-pdf" href={SITE.eventsPdf.url} target="_blank" rel="noopener noreferrer"
              aria-label={`${SITE.eventsPdf.label}, opens in a new tab`} data-track="events:pdf">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5M9 13h6M9 17h4" />
              </svg>
              {SITE.eventsPdf.label}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}

/* ---------- The four categories, one poster each ---------- */
function CategoryGrid({ open }) {
  const { byCat } = useCatalog();
  return (
    <section className="ev-block" id="categories" aria-labelledby="ev-c-title">
      <div className="ev-head" data-rv>
        <p className="ev-kicker">Four worlds, one fest</p>
        <h2 className="ev-title" id="ev-c-title">Find your event</h2>
        <p className="ev-sub">Pick the world that sounds like you. Open it to see its events, then tap one for its rules.</p>
      </div>
      <div className="ev-cats">
        {CATEGORY_ORDER.map((k, i) => {
          const c = CATEGORIES[k];
          const list = byCat[k];
          const top = [...list].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]).slice(0, 3);
          const more = list.length - top.length;
          return (
            <button key={k} type="button" className={`ev-cat ev-card ev-t-${c.color}`} onClick={() => open(k)}
              data-track={`events:cat:${k}`} data-rv style={{ '--i': i }} {...fx}>
              <Fx />
              <Emblem k={k} className="ev-cat-ghost" />
              <span className="ev-cat-top">
                <span className="ev-cat-badge"><Emblem k={k} /></span>
                <span className="ev-cat-count"><b>{list.length}</b> Events</span>
              </span>
              <span className="ev-cat-name">{c.label}</span>
              <span className="ev-cat-tag">{c.tag}</span>
              <span className="ev-cat-list">
                {top.map((e) => (
                  <span key={e.slug}>
                    {e.name}
                    {e.tier === 'Flagship' && <i className="ev-star" title="Flagship">★</i>}
                  </span>
                ))}
                {more > 0 && <span className="ev-cat-more">And {more} More</span>}
              </span>
              <span className="ev-cat-go">Explore {c.label}<Go /></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- One category: switcher, banner, tier filter, then its events ---------- */
function CategoryView({ k, back, openGame }) {
  const cat = CATEGORIES[k];
  const catalog = useCatalog();
  const events = catalog.byCat[k];
  const tiers = useMemo(() => tierLine(events), [events]);
  const [tier, setTier] = useState('All');
  const root = useRef(null);
  const shown = tier === 'All' ? events : events.filter((e) => e.tier === tier);
  const tierCounts = TIERS.map((t) => [t, events.filter((e) => e.tier === t).length]).filter(([, n]) => n);

  useReveal(root, [tier, catalog]);

  return (
    <section className={`ev-block ev-cv ev-t-${cat.color}`} aria-labelledby="ev-cv-title" ref={root}>
      <div className="ev-cv-top">
        <button type="button" className="ev-back" onClick={back}>All Categories</button>
      </div>

      <header className="ev-banner ev-glass" data-rv>
        <span className="ev-banner-glow" aria-hidden="true" />
        <Emblem k={k} className="ev-emblem-xl" />
        <div>
          <p className="ev-kicker">{cat.tag}</p>
          <h1 className="ev-banner-title" id="ev-cv-title">{cat.label}</h1>
          <p className="ev-banner-sub">{events.length} Events: {tiers}</p>
          <p className="ev-intro">{cat.intro}</p>
        </div>
      </header>

      {tierCounts.length > 1 && (
        <div className="ev-filter" role="group" aria-label="Show events by tier" data-rv>
          {[['All', events.length], ...tierCounts].map(([t, n]) => (
            <button key={t} type="button" className={`ev-filter-btn${tier === t ? ' is-on' : ''}`}
              aria-pressed={tier === t} onClick={() => setTier(t)}>
              {t === 'All' ? 'All Events' : t}<span>{n}</span>
            </button>
          ))}
        </div>
      )}

      <div className="ev-games" key={tier}>
        {shown.map((g, i) => (
          <button key={g.slug} type="button" className={`ev-game ev-card${g.tier === 'Flagship' ? ' is-flag' : ''}`}
            onClick={() => openGame(g.slug)} data-track={`events:game:${g.slug}`} data-rv style={{ '--i': i }} {...fx}>
            <Fx />
            <Emblem k={k} className="ev-game-ico" />
            <span className="ev-game-head">
              <span className={`ev-tier ${tierClass(g.tier)}`}>{g.tier === 'Flagship' ? '★ Flagship' : g.tier}</span>
              {g.kind && <span className="ev-game-kind">{g.kind}</span>}
              {!isOpenEvent(g) && <span className="ev-game-status">{g.status === 'closed' ? 'Closed' : 'Opens Soon'}</span>}
            </span>
            <span className="ev-game-name">{g.name}</span>
            <span className="ev-game-hook">{g.hook}</span>
            <span className="ev-game-meta">{g.facts[0]}</span>
            <span className="ev-game-go">{g.google_form ? 'Rules and Google Form' : 'Rules and Registration'}<Go /></span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function Events() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const pushed = useRef(false);
  const root = useRef(null);
  const [regOpen, setRegOpen] = useState(true);
  const [catalog, setCatalog] = useState(() => makeCatalog(FALLBACK));

  const c = CATEGORIES[sp.get('c')] ? sp.get('c') : null;
  const g = sp.get('g');
  const found = c && g ? catalog.find(g) : null;
  const game = found && found.cat === c ? { ...found } : null;
  const color = c ? CATEGORIES[c].color : 'crystal';

  useReveal(root, [c, catalog]);

  useEffect(() => {
    api('/students/status').then((d) => setRegOpen(d.open !== false)).catch(() => {});
    api('/fest-events')
      .then((d) => { if (Array.isArray(d.events)) setCatalog(makeCatalog(d.events)); })
      .catch(() => {}); // keep the built-in list
  }, []);

  const openCat = useCallback((k) => { setSp({ c: k }); window.scrollTo({ top: 0 }); }, [setSp]);
  const backAll = useCallback(() => { setSp({}); window.scrollTo({ top: 0 }); }, [setSp]);
  const openGame = useCallback((slug) => { pushed.current = true; setSp({ c, g: slug }); }, [setSp, c]);
  // Opened from the list: step back, so the browser's Back button and "Close" do the same thing
  const closeGame = useCallback(() => {
    if (pushed.current) { pushed.current = false; navigate(-1); } else setSp({ c }, { replace: true });
  }, [navigate, setSp, c]);

  return (
    <CatalogCtx.Provider value={catalog}>
    <PageShell className={`events ev-page ev-t-${color}`}>
      <Backdrop color={color} />
      <div ref={root}>
        {c ? (
          <CategoryView key={c} k={c} back={backAll} openGame={openGame} />
        ) : (
          <>
            <Hero regOpen={regOpen} />
            <CategoryGrid open={openCat} />
            <Points />
          </>
        )}
      </div>
      {game && <EventModal key={game.slug} game={game} onClose={closeGame} regOpen={regOpen} />}
    </PageShell>
    </CatalogCtx.Provider>
  );
}
