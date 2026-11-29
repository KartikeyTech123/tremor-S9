import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';

import TiltCard from '../components/TiltCard.jsx';
import { api } from '../lib/api.js';
import { revealItems } from '../lib/reveal.js';
import { MEDIA, SITE } from '../config.js';

// Students are registered by their college's CL / ACL from the college portal
function RegisterBox({ ev }) {
  if (!SITE.comingSoon.registrations || ev.status !== 'open') {
    return <button className="btn btn-block" disabled>Registration opens soon</button>;
  }
  return <Link className="btn primary btn-block" to="/signin" data-track={`event:register:${ev.name}`}>College rep? Register students</Link>;
}

export default function Events() {
  const [events, setEvents] = useState([]);
  const [err, setErr] = useState('');
  const gridRef = useRef(null);

  useEffect(() => {
    api('/events').then(setEvents).catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    if (!gridRef.current || !events.length) return undefined;
    return revealItems(gridRef.current, '.tile');
  }, [events]);

  return (
    <PageShell video={MEDIA.events} className="events">
      <section className="page-hero">
        <p className="eyebrow fade-up">The line-up</p>
        <h1 className="chrome-text fade-up">Events</h1>
        <p className="lead">Open a card to read the rules and regulations. Students are registered for events by their college representative (CL / ACL). Questions? <Link to="/contact">Contact us</Link> or read the <Link to="/about#faq">FAQ</Link>.</p>
      </section>

      {SITE.comingSoon.events && (
        <div className="coming-banner">
          <div>
            <strong>COMING SOON</strong>
            <p>Event details are being finalised. Registration will open here.</p>
          </div>
          <span className="badge">Coming soon</span>
        </div>
      )}

      {err && <p className="error">{err}</p>}

      <div className="bento events-bento" ref={gridRef}>
        {events.map((ev, i) => (
          <TiltCard key={ev.id} className={`tile event-tile ${i % 4 === 0 ? 'wide' : ''}`}>
            <div className="tile-top">
              <span className="tag">{ev.category}</span>
              <span className="badge small">{ev.status === 'open' ? 'Open' : 'Coming soon'}</span>
            </div>
            <h3>{ev.name}</h3>
            <p className="muted">{ev.event_date}</p>
            <details>
              <summary>Rules &amp; regulations</summary>
              <ul>{ev.rules.map((r) => <li key={r}>{r}</li>)}</ul>
            </details>
            <RegisterBox ev={ev} />
          </TiltCard>
        ))}
        {events.length === 0 && !err && <p className="muted center">No events have been added yet.</p>}
      </div>
    </PageShell>
  );
}