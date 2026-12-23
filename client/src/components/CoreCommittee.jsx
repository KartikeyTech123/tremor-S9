// client/src/components/CoreCommittee.jsx
// The committee roster on /members: two wings (Leadership, The Architects), a tab per team, and the people.
//   - Faculty, CP and Co-CP get a big profile card: photo, name, role and a short bio.
//   - Every other department shows its HODs as a "duo spread" (photo and name), then its Vice HODs
//     (photos in src/vhods.js, names and order from the dashboard's "Vice Heads of Department" tab).
// The people are in the block below. The styles are in core-command.css (classes start with "cm-").
// The open department is kept in the address (/members#marketing), so links and the Back button work.
// The left / right arrow keys switch department.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { VHODS, inOrder } from '../vhods.js';
import { TEAM_GROUPS } from '../teamGroups.js';

// ============================================================================
// YOUR PEOPLE: edit this block to change names, photos, bios or emails.
// Everything below the line "END OF YOUR PEOPLE" is code and does not need to change.
// ============================================================================
//
// A person is written:   person('Role', 'Full name', 'email@example.com', '/media/photo.jpg', 'A line or two about them')
//   - Put photos in client/public/media/ (portrait photos look best, about 4:5).
//   - Leave the name as 'Name' (or empty) and the card shows as "To be announced".
//   - No photo: the card shows the person's initials instead.
//   - The email and bio are only shown on the profile cards (Faculty, CP, Co-CP).
//
// A department is written: { wing, id, tab, title, lead, desc, kind, people }
//   - wing  'lead' (Faculty, CP & Co-CP) or 'dept' (every department)
//   - id    used in the web address, e.g. /members#marketing (short, lowercase, no spaces)
//   - kind  'profile' = big photo + bio cards.   'team' (the default) = HOD cards + Vice HODs (or "coming soon").
//   - people  omit it on a 'team' department to get 2 open HOD slots.

// bio can be one string or a list of paragraphs. quote (optional) is shown big above the bio.
const person = (role, name = 'Name', email = '', photo = '', bio = '', quote = '') => ({ role, name, email, photo, bio, quote });

const WINGS = [
  { id: 'lead', name: 'Leadership', note: 'Faculty mentors, CP & Co-CP steering the vision' },
  { id: 'dept', name: 'The Architects', note: 'Events, Media & Cinema, Technicals & Productions, Public Relations and every team that runs the fest' }
];

const twoHods = () => [person('HOD'), person('HOD')];

// HOD photos live in client/public/images/team-hods/ (dept-first-last.webp, about 1100px, light studio background)
// dept (optional): what the tag beside the photo says for this person, when it is not the whole department title
const hod = (name, file, dept = '') => ({ ...person('HOD', name, '', `/images/team-hods/${file}.webp`), dept });
// A head who is not a department's HOD (e.g. Head of Operations): the tag and the line under the name say the title
const head = (title, name, file) => ({ ...person(title, name, '', `/images/team-hods/${file}.webp`), tag: title, title });

const DEPARTMENT_LIST = [
  {
    wing: 'lead',
    id: 'faculty',
    tab: 'Faculty',
    title: 'Faculty',
    lead: 'Mentors and approvers',
    desc: 'safeguarding committee standards, ethics, and institutional alignment.',
    kind: 'profile',
    people: [
      person('Principal', 'Prof. (Dr.) Navin M Punjabi', '', '/images/faculty/navin-punjabi.jpg', [
        'Over three decades in higher education, he has dedicated his career to helping students grow in knowledge, confidence, character, and curiosity.',
        'As Principal of K.P.B. Hinduja College of Commerce (Autonomous), Mumbai, he leads with a vision to “ignite the mind and awaken the heart.”',
        'His Five-C Framework: Competence, Communication, Courage, Collaboration, and Compassion; prepares students to thrive in a changing world.',
        'A lifelong learner and advocate of experiential education, he champions real world learning, responsible use of AI, and future ready graduates.'
      ]),
      person('Chief Coordinator of IPDP · Convenor of Tremor', 'Dr. Antara Sonawane', '', '/images/faculty/antara-sonawane.jpg', [
        'Convenor of Tremor, helping bring the college community together through its cultural celebrations and events.',
        'Brings over a decade of experience in education, mentoring students through experiential learning beyond the classroom.',
        'Supports fellow faculty members and fosters a collaborative teaching community.',
        'Plays a key role in curriculum development and accreditation processes.'
      ]),
      person('Asst. Coordinator of IPDP · Co-Convenor of Tremor', 'Dr. Jagruti Darji', '', '/images/faculty/jagruti-darji.jpg', [
        'Co-Convenor of Tremor, supporting the planning and celebration of the college’s cultural conclave.',
        'Serves as Assistant Course Coordinator.',
        'A Board of Studies member at various colleges, she has presented and published research papers at national and international conferences, including one in a Scopus indexed publication.'
      ]),
      person('Faculty Mentor', 'Ms. Chhaya Dubey', '', '/images/faculty/chhaya-dubey.jpg', [
        'A guiding force behind Team Tremor, she keeps the team focused, organised and moving toward its goals.',
        'Her mentorship helps students turn ideas into well-planned, practical solutions.',
        'She builds a culture of discipline, teamwork and continuous learning in every member.',
        'She is one of the team’s backbones, and her constant support and encouragement give the team the confidence to take on every challenge.'
      ]),
      person('Faculty Mentor', 'Prof. Pritesh Shinde', '', '/images/faculty/pritesh-shinde2.jpg', [
        'A dedicated mentor whose technical insight shapes the team’s approach to design and problem-solving.',
        'He pushes students to think critically, test boldly and refine their work until it meets the highest standard.',
        'He is always available to guide the team through tough deadlines and difficult phases of a project.',
        'As one of the backbones of Team Tremor, he brings the experience and stability that keep the team strong.'
      ]),
      person('Faculty Mentor', 'Prof. Shaun Andrade', '', '/images/faculty/shaun-andrade.jpg', [
        'An inspiring faculty member who motivates the team to aim higher and keep innovating.',
        'He offers practical guidance that connects classroom learning to real-world engineering and competition demands.',
        'He encourages every member to take ownership, lead with confidence and work as one unit.',
        'He is one of the backbones of Team Tremor, and his commitment and belief in the team drive its success.'
      ])
    ]
  },
  {
    wing: 'lead',
    id: 'leadership',
    tab: 'CP & Co-CP',
    title: 'CP and Co-CP',
    lead: 'The helm of Tremor S9 —',
    desc: 'setting strategy, aligning wings, and making decisive calls.',
    kind: 'profile',
    people: [
      person('Chairperson', 'Mr. Neel Dave', '', '/images/core/neel-dave-cp.jpg', [
        'That thought lies at the heart of Tremor Season 9.',
        'Hi, I’m Neel Dave, Chairperson of Tremor Season 9. For me, Tremor is more than a college festival; it’s a journey of creativity, leadership and unforgettable memories. Leading this season is a dream come true and a responsibility I deeply cherish.',
        'With Season 9, we envision a space where individuality is celebrated, boundaries are challenged and everyone is free to express themselves. Inspired by rebirth, renaissance and liberation, we aim to create an experience that goes beyond expectations.',
        'This season is about people, passion and bringing different stories together to create something extraordinary. We hope to leave behind memories that last long after the celebrations end.'
      ], '“We didn’t come this far to make something ordinary. We came to create something that has never been seen before.”'),
      person('Co-Chairperson', 'Mr. Adidev Singh', '', '/images/core/adidev-singh-cocp.jpg', [
        'This line became the starting point for Tremor Season 9.',
        'Hi, I’m Adidev Singh, Co-Chairperson of Tremor Season 9. Being here is deeply emotional for me. I’ve been part of Tremor since Season 7, and stepping into this role feels like a dream I’ve carried with me for a long time.',
        'For this season, I wanted to create a world where everyone feels free to express themselves, comfortable in their own skin, and welcomed just as they are. The idea of rebirth and liberation became our guiding vision, with the visual spectacle of Beyoncé’s 2023 Renaissance World Tour serving as one of its inspirations.',
        'RENAISSANCE has always reminded me to keep moving forward. Life brings moments that do not define the ending. A new dawn can follow, a chance to begin again, and discover yourself. That feeling of hope, freedom, and renewal is at the heart of Tremor Season 9.'
      ], '“It’s a new birth. I hope you feel liberated, but the RENAISSANCE is not over.”')
    ]
  },
  { wing: 'dept', id: 'operations', tab: 'Head of Operations', title: 'Head of Operations',
    lead: 'Holding the fest together —', desc: 'overseeing every department and keeping Tremor S9 running on the ground.',
    people: [head('Head of Operations', 'Arihant Chhajed', 'operations-arihant')], complete: true },
  { wing: 'dept', id: 'events', tab: 'Events', title: 'Events',
    lead: 'Architects of the lineup —', desc: 'planning, scheduling, and coordinating every event of Tremor S9.',
    people: [hod('Khetendra Singh Rathore', 'events-khetendrasingh-rathore'), hod('Krishi Joshi', 'events-krishi-joshi')] },
  { wing: 'dept', id: 'media', tab: 'Media & Cinema', title: 'Media and Cinema',
    lead: 'Visual storytellers —', desc: 'capturing Tremor S9 through photography, video, and cinema.',
    people: [hod('Anusha Passi', 'media-anusha-passi'), hod('Arnav Ghosh', 'media-arnav-ghosh')] },
  { wing: 'dept', id: 'technicals', tab: 'Technicals & Productions', title: 'Technicals and Productions',
    lead: 'Engine behind the scenes —', desc: 'running the sound, lights, stage production and technical setup for every event of the fest.',
    people: [hod('Rudransh Gupta', 'technicals-rudransh-gupta', 'Technicals'), hod('Nishit Jain', 'technicals-nishit-jain', 'Productions')] },
  { wing: 'dept', id: 'pr', tab: 'Public Relations', title: 'Public Relations',
    lead: 'The public voice of Tremor S9 —', desc: 'driving inter-college outreach, press relations, and festival buzz.',
    people: [hod('Hardi Shah', 'pr-hardi-shah'), hod('Angel Kumar', 'pr-angel-kumar')] },
  { wing: 'dept', id: 'marketing', tab: 'Marketing & Finance', title: 'Marketing and Finance',
    lead: 'Powering growth and discipline —', desc: 'securing sponsors, leading promotions, and managing the budget.',
    people: [hod('Arpit Duggar', 'marketing-arpit-duggar'), hod('Murtaza Alotwala', 'marketing-murtaza-alotwala')] },
  { wing: 'dept', id: 'creative', tab: 'Creatives & Design', title: 'Creatives and Design',
    lead: 'Visual identity architects —', desc: 'crafting stage backdrops, brand collateral, and aesthetic installations across Tremor S9.',
    people: [hod('Aashi Jain', 'creative-aashi-jain'), hod('Himani Mestry', 'creative-himani-mestry')] },
  { wing: 'dept', id: 'executions', tab: 'Execution & Operations', title: 'Execution and Operations',
    lead: 'Showtime operators —', desc: 'turning plans into seamless live ground logistics across the fest.',
    people: [hod('Moin Merchant', 'executions-moin-merchan'), hod('Pratham Jangid', 'executions-Pratham-jangid')] },
  { wing: 'dept', id: 'guest', tab: 'Guest Relations', title: 'Guest Relations',
    lead: 'Curating and hosting', desc: 'speakers, judges, and special guests from outreach to stage.',
    people: [hod('Adit Gupta', 'guest-adit-gupta'), hod('Mohit Jaisinghani', 'guest-mohit-jaisinghani')] },
];

export const DEPARTMENTS = DEPARTMENT_LIST.map((d) => ({ kind: 'team', ...d, people: d.people || twoHods() }));

// A card is an open slot until a real name is entered
const isOpenSlot = (m) => !m.name || m.name.trim().toLowerCase() === 'name';

function initialsOf(name) {
  const parts = String(name).trim().split(/\s+/).filter(Boolean).filter((p) => !/^(prof|dr|mr|mrs|ms)\.?$/i.test(p) && !/^\(.*\)$/.test(p));
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ============================================================================
// END OF YOUR PEOPLE
// ============================================================================

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch { /* nothing else to try */ }
  document.body.removeChild(ta);
}

// Photo, or the person's initials when there is none
function Face({ m, open }) {
  const [broken, setBroken] = useState(false);
  if (m.photo && !open && !broken) {
    return <img src={m.photo} alt={`${m.name}, ${m.role === 'HOD' ? 'Head of Department' : m.role}`} loading="lazy" onError={() => setBroken(true)} />;
  }
  return (
    <span className="cm-mono" aria-hidden="true">
      {open ? '?' : initialsOf(m.name)}
    </span>
  );
}

function ProfileCard({ m, copied, onCopy, flip }) {
  const open = isOpenSlot(m);
  const long = Array.isArray(m.bio);
  return (
    <article className={`cm-profile cm-feature${open ? ' is-open' : ''}${flip ? ' cm-flip' : ''}`}>
      <div className="cm-face"><Face m={m} open={open} /></div>
      <div className="cm-body">
        <span className="cm-role">{m.role}</span>
        <h3 className="cm-name">{open ? 'To be announced' : m.name}</h3>
        {!open && m.quote && <blockquote className="cm-quote">{m.quote}</blockquote>}
        {!open && m.bio && (long
          ? m.bio.map((t, k) => <p className="cm-bio" key={k}>{t}</p>)
          : <p className="cm-bio">{m.bio}</p>)}
        {!open && m.email && (
          <button type="button" className={`cm-mail${copied === m.email ? ' copied' : ''}`} onClick={() => onCopy(m.email)} title="Copy email address">
            {copied === m.email ? 'Copied!' : m.email}
          </button>
        )}
      </div>
    </article>
  );
}

// Small card, used by teams with more than two people
function HodCard({ m }) {
  const open = isOpenSlot(m);
  return (
    <article className={`cm-hod${open ? ' is-open' : ''}`}>
      <div className="cm-face"><Face m={m} open={open} /></div>
      <strong className="cm-name">{open ? 'To be announced' : m.name}</strong>
      <span className="cm-role">{m.role}</span>
    </article>
  );
}

// The HOD "duo spread": a square photo frame, a vertical department tag, and the name set big over
// the bottom edge (first name big in chrome, surname small under it). On hover the photo zooms in and turns to colour, then zooms back out.
function DuoCard({ m, deptTitle }) {
  const open = isOpenSlot(m);
  const parts = open ? ['To be', 'announced'] : m.name.trim().split(/\s+/);
  const first = parts[0];
  const last = parts.slice(1).join(' ');
  return (
    <article className={`cm-duo-card${open ? ' is-open' : ''}`}>
      <span className="cm-duo-tag" aria-hidden="true">{m.tag || m.dept || deptTitle}</span>
      <div className="cm-duo-frame">
        <div className="cm-duo-photo"><Face m={m} open={open} /></div>
      </div>
      <h3 className="cm-duo-name">
        <span className="cm-duo-first">{first}</span>
        {last && <span className="cm-duo-last">{last}</span>}
      </h3>
      <span className="cm-duo-role">{m.title || 'Head of Department'}</span>
    </article>
  );
}

// The Managers and Members of a department: group photos under the Vice HODs, no names (teamGroups.js)
function TeamGroups({ groups, deptTitle }) {
  const parts = [['Managers', groups.managers], ['Members', groups.members]].filter(([, list]) => list.length);
  if (!parts.length) return null;
  return parts.map(([title, list]) => (
    <section className="cm-tg" key={title} aria-label={`${deptTitle}: ${title}`}>
      <h3 className="cm-vh-title">{title}</h3>
      <ul className={`cm-tg-list${list.length === 1 ? ' is-solo' : ''}`}>
        {list.map((src, i) => (
          <li className="cm-tg-photo" key={src}>
            <img src={src} alt={`${deptTitle} ${title.toLowerCase()}, group photo ${i + 1}`} width="1600" height="1067" loading="lazy" decoding="async" />
          </li>
        ))}
      </ul>
    </section>
  ));
}

// The Vice HODs of a department: smaller photos under the HODs. A card shows the name once it is typed, and "Vice Head of Department" until then.
function ViceHods({ list, names }) {
  return (
    <section className="cm-vh" aria-label="Vice Heads of Department">
      <h3 className="cm-vh-title">Vice Heads of Department</h3>
      <ul className="cm-vh-list">
        {list.map((m) => (
          <li className="cm-vh-card" key={m.id}>
            <div className="cm-vh-photo">
              <img src={m.photo} alt={names[m.id] ? `${names[m.id]}, Vice Head of Department` : 'Vice Head of Department'} width="800" height="800" loading="lazy" />
            </div>
            {names[m.id]
              ? <strong className="cm-vh-name">{names[m.id]}</strong>
              : <span className="cm-vh-role">Vice Head of Department</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ComingSoon() {
  return (
    <div className="cm-soon">
      <span className="cm-soon-orb" aria-hidden="true" />
      <strong>Coming soon</strong>
      <p>The rest of the team will be announced here.</p>
    </div>
  );
}

export default function CoreCommittee() {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();

  const cur = Math.max(0, DEPARTMENTS.findIndex((d) => `#${d.id}` === hash));
  const dept = DEPARTMENTS[cur];
  const wing = WINGS.find((w) => w.id === dept.wing);

  const [vhods, setVhods] = useState({ names: {}, order: [] }); // set in the dashboard
  useEffect(() => { api('/vhods').then(setVhods).catch(() => {}); }, []);

  const [copied, setCopied] = useState('');
  const [toast, setToast] = useState({ text: '', show: false });
  const timers = useRef({});

  const go = useCallback(
    (i, scroll = false) => {
      if (i < 0 || i >= DEPARTMENTS.length) return;
      navigate({ pathname, hash: `#${DEPARTMENTS[i].id}` });
      if (scroll) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    },
    [navigate, pathname]
  );

  function copyEmail(addr) {
    const done = () => {
      setCopied(addr);
      setToast({ text: `Copied email: ${addr}`, show: true });
      clearTimeout(timers.current.copied);
      clearTimeout(timers.current.toast);
      timers.current.copied = setTimeout(() => setCopied(''), 1400);
      timers.current.toast = setTimeout(() => setToast((t) => ({ ...t, show: false })), 1800);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(addr).then(done, () => { legacyCopy(addr); done(); });
    else { legacyCopy(addr); done(); }
  }

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  // Scroll reveal: cards fade up as they enter the screen, one after another
  const deptRef = useRef(null);
  useLayoutEffect(() => {
    const root = deptRef.current;
    if (!root || reducedMotion() || !('IntersectionObserver' in window)) return undefined;
    const items = [...root.querySelectorAll('.cm-profile, .cm-hod, .cm-duo-card, .cm-vh-card, .cm-soon')];
    items.forEach((el, i) => { el.classList.add('cm-rv'); el.style.setProperty('--i', String(i % 4)); });
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } }),
      { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [dept.id]);

  // A soft light follows the cursor over a card
  const light = (e) => {
    const card = e.target.closest?.('.cm-profile, .cm-hod, .cm-duo-card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  // Left / right arrow keys switch department
  useEffect(() => {
    const onKey = (e) => {
      const el = document.activeElement;
      const tag = el && el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft') go(cur - 1, true);
      else if (e.key === 'ArrowRight') go(cur + 1, true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cur, go]);

  const prev = DEPARTMENTS[cur - 1];
  const next = DEPARTMENTS[cur + 1];
  const wingName = (d) => WINGS.find((w) => w.id === d.wing).name;
  const firstOf = (w) => DEPARTMENTS.findIndex((d) => d.wing === w.id);

  return (
    <div className="cm">
      {/* Wing cards, then a tile for every team in the open wing (styles: ".cm-nav-" in styles.css) */}
      <div className="cm-nav-wings" role="tablist" aria-label="Committee wings">
        {WINGS.map((w) => (
          <button key={w.id} type="button" role="tab" className="cm-nav-wing" aria-selected={w.id === dept.wing} onClick={() => go(firstOf(w))}>
            <b>{w.name}</b>
            <small>{w.note}</small>
          </button>
        ))}
      </div>

      {/* key: the tiles fade in again whenever another wing opens */}
      <div className="cm-nav-teams" role="tablist" aria-label={`Teams in ${wing.name}`} key={dept.wing}>
        {DEPARTMENTS.map((d, i) => ({ d, i })).filter(({ d }) => d.wing === dept.wing).map(({ d, i }) => (
          <button key={d.id} type="button" role="tab" className="cm-nav-team" aria-selected={i === cur} onClick={() => go(i)}>
            <span className="cm-nav-team-name">{d.tab}</span>
          </button>
        ))}
      </div>

      <section role="tabpanel" aria-label={dept.title} key={dept.id} className="cm-dept" ref={deptRef} onPointerMove={light}>
        <header className="cm-dept-head">
          <p className="cm-level">{wing.name}</p>
          <h2>{dept.title}</h2>
          <p className="cm-desc"><strong>{dept.lead}</strong> {dept.desc}</p>
        </header>

        {dept.kind === 'profile' ? (
          <div className="cm-profiles">
            {dept.people.map((m, i) => <ProfileCard key={`${i}-${m.name}`} m={m} copied={copied} onCopy={copyEmail} flip={i % 2 === 1} />)}
          </div>
        ) : (
          <>
            {dept.people.length > 2 ? (
              <div className="cm-hods is-wide">
                {dept.people.map((m, i) => <HodCard key={`${i}-${m.name}`} m={m} />)}
              </div>
            ) : (
              <div className={`cm-duo${dept.people.length === 1 ? ' is-solo' : ''}`}>
                {dept.people.map((m, i) => <DuoCard key={`${i}-${m.name}`} m={m} deptTitle={dept.title} />)}
              </div>
            )}
            {VHODS[dept.id] ? <ViceHods list={inOrder(VHODS[dept.id], vhods.order)} names={vhods.names} /> : !dept.complete && <ComingSoon />}
            {TEAM_GROUPS[dept.id] && <TeamGroups groups={TEAM_GROUPS[dept.id]} deptTitle={dept.title} />}
          </>
        )}
      </section>

      <nav className="cm-pager" aria-label="Department pagination">
        {prev ? (
          <button type="button" className="cm-pager-btn prev" onClick={() => go(cur - 1, true)}>
            <span className="cm-pager-dir">&larr; Previous</span>
            <span className="cm-pager-title">{prev.tab}</span>
            <span className="cm-pager-wing">{wingName(prev)}</span>
          </button>
        ) : <div />}
        {next ? (
          <button type="button" className="cm-pager-btn next" onClick={() => go(cur + 1, true)}>
            <span className="cm-pager-dir">Next &rarr;</span>
            <span className="cm-pager-title">{next.tab}</span>
            <span className="cm-pager-wing">{wingName(next)}</span>
          </button>
        ) : <div />}
      </nav>

      <div className={`cm-toast${toast.show ? ' show' : ''}`} role="status" aria-live="polite">{toast.text}</div>
    </div>
  );
}