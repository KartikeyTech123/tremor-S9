// client/src/pages/Events.jsx
// Events page.
//   /events                     the four categories, then how points work
//   /events?c=sports            one category and its events
//   /events?c=sports&g=six-mania  that event's pop-up (rules, points, "Sign in to register")
// Registration is done by a college's CL / ACL, in the college portal: the button goes to /signin.
// Sports events can also take a student's own sign-up while staff have that switched on (RegisterForm).
// The Google Forms for the Cultural online round are in the college portal (pages/CollegePortal.jsx).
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
import { mapFor, shortDate } from '../schedule.js';

// Small calendar / map-pin icons for an event's date and venue
function Pin({ kind }) {
  return (
    <svg className="ev-when-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'date'
        ? <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>
        : <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>}
    </svg>
  );
}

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
const STATUS_NOTE = { full: 'This event is full. Registrations have stopped.', closed: 'Registrations for this event are closed.', coming_soon: 'Registrations for this event open soon. Check back in a few days.' };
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

/* ---------- Sports: a student registers on their own ----------
   Only while staff have it switched on (dashboard, Student registrations tab). The entry goes to that tab.
   Every other event is registered by the college's CL / ACL. */
const SOLO_CAT = 'sports'; // must match SOLO_CATEGORY in server/src/signupMode.js
const EMPTY = { full_name: '', college: '', age: '', email: '', phone: '' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_AGE = 15;
const MAX_AGE = 25; // must match server/src/routes/Students.js

// Identity documents (stored privately on the server: studentDocs.js). Staff can switch each one
// off in the dashboard; /students/status says which are asked for.
const DOCS = [
  { kind: 'aadhaar', label: 'Aadhaar card', hint: 'Front side, name and number clearly visible' },
  { kind: 'college_id', label: 'College ID card', hint: 'Your current college identity card' }
];
const DOC_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const DOC_MAX_MB = 2; // must match MAX_MB in server/src/studentDocs.js
const NO_DOCS = { aadhaar: null, college_id: null };

const sizeText = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function docProblem(file, label) {
  if (!file) return `Attach your ${label} (photo or PDF).`;
  if (!DOC_TYPES.includes(file.type)) return `${label} must be a JPG, PNG or PDF.`;
  if (file.size > DOC_MAX_MB * 1024 * 1024) return `${label} must be under ${DOC_MAX_MB} MB. This one is ${sizeText(file.size)}.`;
  return '';
}

function cleanPhone(v) {
  let d = String(v || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d;
}

function check(f, terms, docs, shownDocs) {
  const e = {};
  if (f.full_name.trim().length < 2) e.full_name = 'Tell us your full name.';
  if (f.college.trim().length < 2) e.college = 'Which college are you from?';
  const age = Number(f.age);
  if (!Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) e.age = `Enter your age in years (${MIN_AGE} to ${MAX_AGE}).`;
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'That email doesn’t look right. Check it once more.';
  if (!/^[6-9]\d{9}$/.test(cleanPhone(f.phone))) e.phone = 'Enter your 10-digit mobile number.';
  for (const d of shownDocs) {
    const p = docProblem(docs[d.kind], d.label);
    if (p) e[d.kind] = p;
  }
  if (!terms) e.terms = 'Please accept the terms and conditions to register.';
  return e;
}

function RegisterForm({ event, saved, onDone, needDocs }) {
  const shownDocs = DOCS.filter((d) => needDocs?.[d.kind] !== false); // only the switched-on documents
  const [f, setF] = useState(() => ({ ...EMPTY, ...saved.current }));
  const [terms, setTerms] = useState(false);
  const [docs, setDocs] = useState(NO_DOCS);
  const [errs, setErrs] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [website, setWebsite] = useState(''); // hidden from people; bots fill it in
  const openedAt = useRef(Date.now());
  const formRef = useRef(null);
  const [tries, setTries] = useState(0);

  // After a submit with mistakes, put the cursor in the first box that needs fixing
  useEffect(() => {
    if (tries) formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [tries]);

  // Name and college are written in capitals (email and mobile stay exactly as typed)
  const CAPS = ['full_name', 'college'];
  const set = (k) => (e) => {
    setF({ ...f, [k]: CAPS.includes(k) ? e.target.value.toUpperCase() : e.target.value });
    if (errs[k]) setErrs({ ...errs, [k]: undefined });
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    const found = check(f, terms, docs, shownDocs);
    setErrs(found);
    if (Object.keys(found).length) { setTries((n) => n + 1); return; }
    setBusy(true);
    try {
      const body = {
        event: event.slug,
        full_name: f.full_name.trim(),
        college: f.college.trim(),
        age: Number(f.age),
        email: f.email.trim(),
        phone: cleanPhone(f.phone),
        accepted_terms: true,
        website,
        opened_at: openedAt.current
      };
      // Sent as a form (not JSON) because it carries the files
      const form = new FormData();
      for (const [k, v] of Object.entries(body)) form.append(k, String(v));
      for (const d of shownDocs) form.append(d.kind, docs[d.kind]);
      await api('/students/register', { method: 'POST', form });
      saved.current = { full_name: body.full_name, college: body.college, age: String(body.age), email: body.email, phone: body.phone };
      onDone({ name: body.full_name, email: body.email });
    } catch (err) {
      setMsg(err.message || 'We could not save that. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const field = (k, label, props = {}) => (
    <label className="ev-field">
      <span>{label}</span>
      <input
        value={f[k]}
        onChange={set(k)}
        aria-invalid={errs[k] ? 'true' : undefined}
        aria-describedby={errs[k] ? `ev-err-${k}` : undefined}
        {...props}
      />
      {errs[k] && <em id={`ev-err-${k}`} className="ev-err">{errs[k]}</em>}
    </label>
  );

  return (
    <form className="ev-form" onSubmit={submit} noValidate ref={formRef} data-track="events:register-form">
      <p className="ev-form-for">You&rsquo;re signing up for <strong>{event.name}</strong>.</p>

      <div className="ev-grid2">
        {field('full_name', 'Your full name', { autoComplete: 'name', maxLength: 80 })}
        {field('college', 'College name', { autoComplete: 'organization', maxLength: 150 })}
        {field('age', 'Age', { type: 'number', inputMode: 'numeric', min: MIN_AGE, max: MAX_AGE })}
        {field('phone', 'Mobile number', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 16, placeholder: '10 digits' })}
      </div>
      {field('email', 'Email', { type: 'email', autoComplete: 'email', maxLength: 254 })}

      {shownDocs.length > 0 && <fieldset className="ev-docs">
        <legend>{shownDocs.length > 1 ? 'Your documents' : 'Your document'} <small>{shownDocs.length > 1 ? 'Both are required' : 'Required'} · JPG, PNG or PDF, under {DOC_MAX_MB} MB{shownDocs.length > 1 ? ' each' : ''}</small></legend>
        <div className={shownDocs.length > 1 ? 'ev-grid2' : ''}>
          {shownDocs.map((d) => {
            const file = docs[d.kind];
            return (
              <label key={d.kind} className={`ev-file${file ? ' has-file' : ''}${errs[d.kind] ? ' is-bad' : ''}`}>
                <input
                  type="file"
                  accept={DOC_TYPES.join(',')}
                  onChange={(e) => {
                    const picked = e.target.files?.[0] || null;
                    setDocs((prev) => ({ ...prev, [d.kind]: picked }));
                    setErrs((prev) => ({ ...prev, [d.kind]: picked ? docProblem(picked, d.label) || undefined : undefined }));
                  }}
                  aria-invalid={errs[d.kind] ? 'true' : undefined}
                  aria-describedby={errs[d.kind] ? `ev-err-${d.kind}` : undefined}
                />
                <span className="ev-file-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    {file
                      ? <path d="M20 6 9 17l-5-5" />
                      : <><path d="M12 16V4" /><path d="m7 9 5-5 5 5" /><path d="M5 20h14" /></>}
                  </svg>
                </span>
                <span className="ev-file-text">
                  <b>{d.label}</b>
                  <small>{file ? `${file.name} · ${sizeText(file.size)}` : d.hint}</small>
                </span>
                <span className="ev-file-btn">{file ? 'Change' : 'Upload'}</span>
                {errs[d.kind] && <em id={`ev-err-${d.kind}`} className="ev-err">{errs[d.kind]}</em>}
              </label>
            );
          })}
        </div>
      </fieldset>}

      <div className="ev-hp" aria-hidden="true">
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
      </div>

      <label className={`ev-terms${errs.terms ? ' is-bad' : ''}`}>
        <input type="checkbox" checked={terms}
          onChange={(e) => { setTerms(e.target.checked); setErrs({ ...errs, terms: undefined }); }}
          aria-invalid={errs.terms ? 'true' : undefined} aria-describedby={errs.terms ? 'ev-err-terms' : undefined} />
        <span>
          I accept all the <Link to="/terms" target="_blank" rel="noopener">terms and conditions</Link> and
          the <Link to="/privacy" target="_blank" rel="noopener">privacy policy</Link>.
        </span>
      </label>
      {errs.terms && <em id="ev-err-terms" className="ev-err">{errs.terms}</em>}

      {msg && <p className="ev-form-msg" role="alert">{msg}</p>}
      <button type="submit" className="ev-cta" disabled={busy}>{busy ? 'Saving your spot…' : 'Register'}</button>
    </form>
  );
}

/* ---------- Pop-up: one event's rules, and the button to register ---------- */
function EventModal({ game: current, onClose, regOpen, sportsSolo, needDocs, saved }) {
  const box = useRef(null);
  const body = useRef(null);
  const lastFocus = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const cat = CATEGORIES[current.cat];
  const [view, setView] = useState('info'); // info | form | done
  const [done, setDone] = useState(null);
  // Sports, with staff's switch on: the student can register on their own here
  const solo = sportsSolo && regOpen && current.cat === SOLO_CAT && isOpenEvent(current);

  // Back to the top of the pop-up whenever its content changes
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [view]);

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

  const podium = current.podium || 3;
  const pts = POINTS[current.tier];

  return (
    <div className={`ev-modal-wrap ev-t-${cat.color}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ev-modal" role="dialog" aria-modal="true" aria-labelledby="ev-modal-title" tabIndex={-1} ref={box}>
        <button type="button" className="ev-x" onClick={onClose} aria-label="Close">&times;</button>
        <div className="ev-modal-body" ref={body}>
        {view === 'form' && (
          <>
            <button type="button" className="ev-back ev-back-sm" onClick={() => setView('info')}>Back to the rules and regulations</button>
            <h2 id="ev-modal-title" className="ev-modal-title">Register on your own</h2>
            <p className="ev-form-intro">Takes about a minute. We only use these details to run your event.</p>
            {solo ? (
              <RegisterForm event={current} saved={saved} needDocs={needDocs}
                onDone={(d) => { setDone(d); setView('done'); }} />
            ) : (
              <p className="ev-closed">Registrations are closed right now. Check back soon.</p>
            )}
          </>
        )}

        {view === 'done' && done && (
          <div className="ev-done" role="status">
            <Emblem k={current.cat} className="ev-emblem-lg" />
            <h2 id="ev-modal-title" className="ev-modal-title">You&rsquo;re in, {done.name.split(' ')[0]}.</h2>
            <p>We&rsquo;ve got your registration for <strong>{current.name}</strong> under <strong>{done.email}</strong>.</p>
            <p className="ev-note">Have a question before the day? Write to us from the <Link to="/contact">Contact</Link> page.</p>
            <div className="ev-done-actions">
              <button type="button" className="ev-cta" onClick={onClose}>Done</button>
            </div>
          </div>
        )}

        {view === 'info' && (<>
          <p className="ev-modal-cat"><Emblem k={current.cat} className="ev-emblem-sm" />{cat.label}</p>
          <h2 id="ev-modal-title" className="ev-modal-title">{current.name}</h2>
          {current.kind && <p className="ev-modal-kind">{current.kind}</p>}
          <p className="ev-hook">{current.hook}</p>

          <div className="ev-chips">
            <span className={`ev-tier ${tierClass(current.tier)}`}>{current.tier}</span>
            {current.facts.map((c) => <span key={c} className="ev-chip">{c}</span>)}
          </div>

          {(current.event_date || current.venue) && (
            <div className="ev-when ev-when-lg">
              {current.event_date && <span><Pin kind="date" />{current.event_date}</span>}
              {current.venue && <span><Pin kind="place" />{current.venue}
                {mapFor(current.venue) && (
                  <a href={mapFor(current.venue)} target="_blank" rel="noopener noreferrer" data-track={`events:map:${current.slug}`}>Open in Maps</a>
                )}
              </span>}
            </div>
          )}

          <h3 className="ev-h3">How it works</h3>
          <p className="ev-about">{current.about}</p>

          <h3 className="ev-h3">Rules and Regulations</h3>
          <ul className="ev-rules">
            {current.rules.map((r, i) => <li key={i}>{r}</li>)}
          </ul>

          <h3 className="ev-h3">PR points</h3>
          <div className="ev-podium">
            {['1st', '2nd', '3rd'].slice(0, podium).map((p, i) => (
              <div key={p} className="ev-pod"><span>{p} place</span><strong>{fmt(pts[i])}</strong></div>
            ))}
          </div>

          <div className="ev-modal-bar">
            {solo ? (
              <div className="ev-signin ev-solo">
                <p>Register on your own, or ask your college&rsquo;s CL or ACL to register you.</p>
                <button type="button" className="ev-cta" onClick={() => setView('form')} data-track={`events:register-solo:${current.slug}`}>
                  Register on your own<Go />
                </button>
                <Link className="ev-cta ev-cta-alt" to="/signin" data-track={`events:register:${current.slug}`}>
                  CL / ACL: sign in to register
                </Link>
              </div>
            ) : regOpen && isOpenEvent(current) ? (
              <div className="ev-signin">
                <p>
                  Your college&rsquo;s CL or ACL registers you for this event.
                  {current.google_form && <b>Round 1: go to the Google Form, which is in the CL / ACL dashboard.</b>}
                </p>
                <Link className="ev-cta" to="/signin" data-track={`events:register:${current.slug}`}>
                  Sign in to register<Go />
                </Link>
              </div>
            ) : (
              <p className="ev-closed">{regOpen ? STATUS_NOTE[current.status] : 'Registrations are closed right now. Check back soon.'}</p>
            )}
          </div>
        </>)}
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
          <h3 className="ev-cap">PR points for a podium finish</h3>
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
            that&rsquo;s {fmt(POINTS.Flagship[0])} + {fmt(POINTS['Tier 2'][2])} = <b>{fmt(POINTS.Flagship[0] + POINTS['Tier 2'][2])} PR points</b>.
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
  return (
    <section className="ev-hero" aria-labelledby="ev-h-title">
      <div className="ev-hero-copy">
        <p className={`ev-live${regOpen ? '' : ' is-off'}`} data-rv style={{ '--i': 0 }}>
          <span className="ev-live-dot" aria-hidden="true" />
          {regOpen ? 'Registrations are open' : 'Registrations are closed for now'}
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
              {!isOpenEvent(g) && <span className="ev-game-status">{{ closed: 'Closed', full: 'Full' }[g.status] || 'Opens Soon'}</span>}
            </span>
            <span className="ev-game-name">{g.name}</span>
            <span className="ev-game-hook">{g.hook}</span>
            <span className="ev-game-meta">{g.facts[0]}</span>
            {(g.event_date || g.venue) && (
              <span className="ev-when">
                {g.event_date && <span><Pin kind="date" />{shortDate(g.event_date)}</span>}
                {g.venue && <span><Pin kind="place" />{g.venue}</span>}
              </span>
            )}
            <span className="ev-game-go">Rules and Registration<Go /></span>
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
  const [sportsSolo, setSportsSolo] = useState(false); // Sports: register on your own (staff switch)
  const [needDocs, setNeedDocs] = useState({ aadhaar: true, college_id: true }); // which uploads that form asks for
  const saved = useRef({}); // the student's details, so a second sign-up needs no retyping
  const [catalog, setCatalog] = useState(() => makeCatalog(FALLBACK));

  const c = CATEGORIES[sp.get('c')] ? sp.get('c') : null;
  const g = sp.get('g');
  const found = c && g ? catalog.find(g) : null;
  const game = found && found.cat === c ? { ...found } : null;
  const color = c ? CATEGORIES[c].color : 'crystal';

  useReveal(root, [c, catalog]);

  useEffect(() => {
    api('/students/status').then((d) => {
      setRegOpen(d.open !== false);
      setSportsSolo(d.sportsSolo === true);
      if (d.docs) setNeedDocs(d.docs);
    }).catch(() => {});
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
      {game && <EventModal key={game.slug} game={game} onClose={closeGame} regOpen={regOpen}
        sportsSolo={sportsSolo} needDocs={needDocs} saved={saved} />}
    </PageShell>
    </CatalogCtx.Provider>
  );
}
