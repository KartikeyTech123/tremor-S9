// client/src/components/CapsPanel.jsx
// Staff dashboard: which events' caps are full, and how many spots every capped event has used.
// Shown at the top of "Events & rules" and "Student registrations". Updates by itself every minute.
// The cap is the one in the event's quick facts ("Cap: 20 Teams"); the counting is in server/src/caps.js.
//
// Server: GET /api/staff/caps (CP, Events and PR)
// refresh: give it a new value to read the numbers again (after an event is saved)

import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

// Full first, then the ones closest to full
const byFullness = (a, b) => b.full - a.full || b.taken / b.max - a.taken / a.max;

export default function CapsPanel({ refresh }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => api('/staff/caps')
    .then((d) => { setRows([...d].sort(byFullness)); setErr(''); })
    .catch((e) => setErr(e.message)), []);

  useEffect(() => { load(); }, [load, refresh]);
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) load(); }, 60000);
    return () => clearInterval(t);
  }, [load]);

  if (!rows) return err ? <p className="error">Event caps: {err}</p> : null;
  const full = rows.filter((r) => r.full).length;

  return (
    <section className="caps" aria-label="Event caps">
      <div className="caps-head">
        <h3 className="sub">Event caps</h3>
        <span className={`caps-sum${full ? ' is-full' : ''}`}>{full} of {rows.length} full</span>
        <button type="button" className="btn" onClick={load}>Refresh</button>
      </div>
      {err && <p className="error">Could not update, these numbers may be old: {err}</p>}
      {rows.length === 0 && <p className="muted small">No event has a cap.</p>}
      <ul className="caps-list">
        {rows.map((r) => (
          <li key={r.id} className={r.full ? 'is-full' : ''}>
            <span className="caps-name">{r.name}<small>{r.category}</small></span>
            <span className="caps-read"><b>{r.taken} / {r.max}</b> {r.unit}</span>
            <span className="caps-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (r.taken / r.max) * 100)}%` }} /></span>
            <span className="caps-left">{r.full ? 'FULL' : `${r.left} left`}{r.taken > r.max ? ` (${r.taken - r.max} over)` : ''}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
