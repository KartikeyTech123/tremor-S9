import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { isLive } from '../lib/launch.jsx';
import { MEDIA, SITE } from '../config.js';
import PageShell from '../components/PageShell.jsx';
import { useIntroPlaying } from '../components/IntroGate.jsx';
import { openVenues } from '../components/SchedulePopup.jsx';

// Home page (design from tremor-homepage-source.zip).
// The college logo (top right) and the menu (bottom left) come from components/Navbar.jsx.
// As you scroll, the big TREMOR logo flies to the top left and turns into the navbar logo.

const LOGO = '/images/tremor-s9-logo-1600.webp';
const LOGO_SMALL = '/images/tremor-s9-logo-800.webp'; // phones
const LOGO_SET = `${LOGO_SMALL} 800w, ${LOGO} 1600w`;
const LOGO_RATIO = 603 / 1400; // height / width of the logo image
const FLIGHT_DISTANCE = 360;   // pixels of scrolling until the logo has landed

const CARDS = [
  { to: '/events', tag: 'Events', title: 'Compete & perform', text: 'Business simulations, strategy games, aptitude rounds, job fairs and cultural stages.' },
  { to: '/archive', tag: 'Legacy', title: 'Eight years of memories', text: 'Memory videos and winners from every edition of Tremor.' },
  { to: '/sponsors', tag: 'Partners', title: 'Backed by brands', text: 'The sponsors who power each season, and how your brand can join.' },
  // shown while the pages above are not open yet (see lib/launch.jsx)
  { to: '/members', tag: 'Team', title: 'Meet the core committee', text: 'The faculty, chairpersons and department heads behind Tremor S9.' },
  { to: '/about', tag: 'About', title: 'What is Tremor?', text: 'The college, the fest, and answers to the questions we hear most.' },
  { to: '/signin', tag: 'Contingents', title: 'CL / ACL sign-in', text: 'Colleges register here and receive their CC code.' }
].filter((c) => isLive(c.to)).slice(0, 3);

// The intro sentence. Words with hot:true are highlighted. Change the text here.
const INTRO = [
  ['Hosted', 0], ['by', 0], ['the', 0], ['Department', 0], ['of', 0],
  ['Integrated', 1], ['Professional', 1], ['Degree', 1], ['Programmes', 1], ['(IPDP)', 1],
  ['at', 0], ['K.P.B.', 1], ['Hinduja', 1], ['College', 1], ['of', 1], ['Commerce.', 1],
  ['Three', 0], ['days', 0], ['where', 0], ['management', 0], ['minds', 0], ['from', 0], ['across', 0], ['Mumbai', 0],
  ['compete,', 0], ['network', 0], ['and', 0], ['rise.', 0]
];

// What shows in place of the countdown once it ends: a cheer, with confetti once per visit.
const CHEER_KEY = 'tremor_cheered';
const CHEER_MS = 7000;
const CONFETTI = ['#ffffff', '#2ab4ff', '#0f172a', '#9fe9ff', '#0284c7'];
const cheered = () => { try { return sessionStorage.getItem(CHEER_KEY) === '1'; } catch { return false; } };

function Cheer() {
  const playing = useIntroPlaying(); // wait for the intro video to finish
  const [on, setOn] = useState(() => !cheered());
  const [bits] = useState(() => Array.from({ length: 90 }, (_, i) => ({
    left: `${Math.random() * 100}%`,
    background: CONFETTI[i % CONFETTI.length],
    animationDelay: `${Math.random() * 2.5}s`,
    animationDuration: `${2.6 + Math.random() * 1.8}s`,
    '--drift': `${Math.round(Math.random() * 200 - 100)}px`
  })));
  useEffect(() => {
    if (!on || playing) return undefined;
    const t = setTimeout(() => {
      try { sessionStorage.setItem(CHEER_KEY, '1'); } catch { /* storage blocked */ }
      setOn(false);
    }, CHEER_MS);
    return () => clearTimeout(t);
  }, [on, playing]);

  return (
    <div className="hm-cheer" role="status">
      <p className="hm-cheer-big">The fest has begun!</p>
      <p className="hm-live">TREMOR IS LIVE</p>
      {on && !playing && createPortal(
        <div className="hm-confetti" aria-hidden="true">{bits.map((b, i) => <i key={i} style={b} />)}</div>,
        document.body
      )}
    </div>
  );
}

function Countdown() {
  const target = new Date(SITE.eventDate).getTime();
  const [left, setLeft] = useState(target - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(target - Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);

  if (left <= 0) return <Cheer />;

  const parts = [
    ['Days', Math.floor(left / 86400000)],
    ['Hours', Math.floor((left % 86400000) / 3600000)],
    ['Minutes', Math.floor((left % 3600000) / 60000)],
    ['Seconds', Math.floor((left % 60000) / 1000)]
  ];
  return (
    <div className="hm-countdown" role="timer" aria-label="Countdown to Tremor">
      {parts.map(([label, v]) => (
        <div className="hm-cd" key={label}>
          <b>{String(v).padStart(2, '0')}</b>
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------------
// The strip under the hero: a straight band that slides left to right and loops forever.
// Text: K.P.B HINDUJA COLLEGE  [butterfly]  TREMOR  [horse] ...
// The horse picture is /images/horse.webp (the same one used for the pointer).
// Size and speed are CSS variables in styles.css:  --hm-strip-font, --hm-strip-horse, --hm-strip-butterfly, --hm-strip-speed
// ---------------------------------------------------------------------
const HORSE = '/images/horse.webp';
const BUTTERFLY = '/images/butterfly.webp';  // put butterfly.webp in client/public/images/

function Strip() {
  const group = (k) => (
    <span className="hm-strip-group" key={k}>
      <span className="hm-strip-item">K.P.B HINDUJA COLLEGE</span>
      <img className="hm-strip-butterfly" src={BUTTERFLY} alt="" draggable="false" />
      <span className="hm-strip-item">TREMOR</span>
      <img className="hm-strip-horse" src={HORSE} alt="" draggable="false" />
    </span>
  );
  // two identical halves: the track slides by exactly one half, so the loop has no jump
  const half = (id) => <span className="hm-strip-half" key={id} aria-hidden={id === 'b' ? 'true' : undefined}>{[0, 1, 2, 3, 4, 5].map(group)}</span>;
  return (
    <div className="hm-strip" role="img" aria-label="K.P.B Hinduja College x Tremor">
      <div className="hm-strip-track">{half('a')}{half('b')}</div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Scroll helpers
// ---------------------------------------------------------------------
// Words light up one after another as the intro scrolls into view.
function useWordScroll(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const words = [...root.querySelectorAll('.hm-w')];
    if (reducedMotion()) { words.forEach((w) => w.style.setProperty('--lit', '1')); return undefined; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = root.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 when the block enters at the bottom, 1 when it reaches about 30% from the top
      const p = clamp01((vh * 0.92 - r.top) / (vh * 0.62 + r.height * 0.4));
      const n = words.length;
      words.forEach((w, i) => {
        const lit = clamp01(p * (n + 6) - i) ;   // each word has a short ramp
        w.style.setProperty('--lit', lit.toFixed(3));
      });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, [ref]);
}

// Cards rise into view one by one, and tilt and glow toward the cursor.
function useCardMotion(ref) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || reducedMotion() || !('IntersectionObserver' in window)) return undefined;
    const cards = [...root.querySelectorAll('.hm-card')];
    cards.forEach((c, i) => { c.classList.add('hm-rv'); c.style.setProperty('--i', String(i)); });
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
    }), { threshold: 0.2 });
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [ref]);
}

const aim = (e) => {
  const c = e.currentTarget;
  const r = c.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  c.style.setProperty('--mx', `${x * 100}%`);
  c.style.setProperty('--my', `${y * 100}%`);
  c.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
  c.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`);
};
const unaim = (e) => { e.currentTarget.style.setProperty('--rx', '0deg'); e.currentTarget.style.setProperty('--ry', '0deg'); };

export default function Home() {
  const heroRef = useRef(null);
  const logoRef = useRef(null);
  const flightRef = useRef(null);
  const backdropRef = useRef(null);
  const introRef = useRef(null);
  const cardsRef = useRef(null);
  useWordScroll(introRef);
  useCardMotion(cardsRef);

  useEffect(() => {
    const body = document.body;
    const root = document.documentElement;
    body.classList.add('hm-page');
    let frame = 0;

    const update = () => {
      frame = 0;
      const logo = logoRef.current, flight = flightRef.current, hero = heroRef.current;
      if (!logo || !flight || !hero) return;

      // Start: where the big logo sits in the hero. End: the navbar logo.
      const s = logo.getBoundingClientRect();
      const nav = document.querySelector('.bnav-logo');
      const n = nav ? nav.getBoundingClientRect() : { left: 24, top: 24, width: 100, height: 0 };
      const navH = n.height || n.width;

      const p = clamp01(window.scrollY / FLIGHT_DISTANCE);
      const startW = s.width, endW = n.width * 1.3;
      const w = startW + (endW - startW) * p;
      const h = w * LOGO_RATIO;
      const sx = s.left + s.width / 2, sy = s.top + (s.width * LOGO_RATIO) / 2;
      const ex = n.left + n.width / 2, ey = n.top + navH / 2;
      const cx = sx + (ex - sx) * p;
      const cy = sy + (ey - sy) * p;

      flight.style.width = `${w}px`;
      flight.style.left = `${cx - w / 2}px`;
      flight.style.top = `${cy - h / 2}px`;

      // Last 20% of the flight: the chrome logo fades into the navbar logo
      const swap = Math.round(clamp01((p - 0.8) / 0.2) * 1000) / 1000;
      flight.style.opacity = String(Math.round((1 - swap) * 1000) / 1000);
      root.style.setProperty('--hm-nav-logo', String(swap));

      // Background picture dims once the hero has mostly scrolled away
      const H = hero.offsetHeight;
      const dim = clamp01((window.scrollY - H * 0.75) / (H * 0.23));
      if (backdropRef.current) backdropRef.current.style.opacity = (0.82 - dim * 0.64).toFixed(3);

      body.classList.add('hm-flight-on');
    };

    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // the page fade-in moves the hero a little, so measure again when it ends
    document.addEventListener('animationend', schedule);
    const navImg = document.querySelector('.bnav-logo img');
    navImg?.addEventListener('load', schedule);
    logoRef.current?.addEventListener('load', schedule);
    update();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('animationend', schedule);
      navImg?.removeEventListener('load', schedule);
      body.classList.remove('hm-page', 'hm-flight-on');
      root.style.removeProperty('--hm-nav-logo');
    };
  }, []);

  return (
    <PageShell video={MEDIA.home} className="home">
      {/* Fixed layers live in <body> so the page fade-in cannot move them */}
      {createPortal(
        <>
          <div className="hm-backdrop" ref={backdropRef} aria-hidden="true" />
          <img className="hm-flight" ref={flightRef} src={LOGO} srcSet={LOGO_SET} sizes="(max-width: 640px) 100vw, 1500px" fetchpriority="high" alt="" aria-hidden="true" />
        </>,
        document.body
      )}

      <section className="hm-hero" ref={heroRef}>
        <div className="hm-hero-inner">
          <h1 className="hm-title">
            <img ref={logoRef} className="hm-logo" src={LOGO} srcSet={LOGO_SET} sizes="(max-width: 640px) 100vw, 1500px" fetchpriority="high" alt={`${SITE.festName} Season 9`} width="1400" height="603" />
          </h1>
          <p className="hm-theme">{SITE.theme}</p>
          <Countdown />
          <div className="hm-cta">
            {isLive('/events')
              ? <Link className="hm-btn hm-btn-primary" to="/events" data-track="home:events">Explore Events</Link>
              : <Link className="hm-btn hm-btn-primary" to="/signin#register" data-track="home:register">Register your college</Link>}
            <button type="button" className="hm-btn" onClick={openVenues} data-track="home:venues">Venues &amp; Dates</button>
          </div>
        </div>
        <a className="hm-scroll" href="#home-intro">Scroll</a>
      </section>

      <Strip />

      <section className="hm-intro" id="home-intro">
        <p className="hm-label">A new season begins</p>
        <h2 className="hm-intro-text" ref={introRef}>
          {INTRO.map(([word, hot], i) => (
            <span key={i} className={`hm-w${hot ? ' is-hot' : ''}`}>{word}</span>
          ))}
        </h2>
      </section>

      <section className="hm-cards" aria-label="Explore Tremor" ref={cardsRef}>
        {CARDS.map((c) => (
          <Link key={c.to} className="hm-card" to={c.to} data-track={`home:card:${c.to}`} onPointerMove={aim} onPointerLeave={unaim}>
            <span className="hm-tag">{c.tag}</span>
            <h3>{c.title}</h3>
            <p>{c.text}</p>
            <span className="hm-go" aria-hidden="true">Explore <i>→</i></span>
          </Link>
        ))}
      </section>
    </PageShell>
  );
}