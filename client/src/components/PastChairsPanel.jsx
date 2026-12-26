// client/src/components/PastChairsPanel.jsx
// Staff dashboard tab "Past chairpersons" (CP only): the name under each past CP and co-CP photo on /archive.
// Type a name and press Save changes; clear a box to go back to the name written in src/pastChairs.js.
// Server side: "/past-chairs" in server/src/routes/staff.js and public.js (table past_chairs).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { PAST_CHAIRS } from '../pastChairs.js';

const SEASONS = Object.entries(PAST_CHAIRS).map(([n, s]) => ({ n: Number(n), ...s }));
const ALL = SEASONS.flatMap((s) => s.people);
const tidy = (s) => (s || '').trim().replace(/\s+/g, ' ');

export default function PastChairsPanel() {
  const [saved, setSaved] = useState(null); // names saved in the dashboard: { photo id: name }
  const [names, setNames] = useState({}); // what each box shows
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);

  // a box shows the saved name, or the written one when nothing is saved
  const take = (d) => {
    setSaved(d.names || {});
    setNames(Object.fromEntries(ALL.map((m) => [m.id, d.names?.[m.id] || m.name])));
  };
  useEffect(() => { api('/past-chairs').then(take).catch((e) => setMsg({ ok: false, text: e.message })); }, []);

  const shown = (m) => (saved && saved[m.id]) || m.name; // on the website now
  const changed = saved ? ALL.filter((m) => (tidy(names[m.id]) || m.name) !== shown(m)) : [];
  const unsaved = changed.length > 0;

  // Closing or reloading the page with unsaved changes asks first
  useEffect(() => {
    if (!unsaved) return undefined;
    const ask = (e) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  if (!saved) return msg ? <p className="error">{msg.text}</p> : <p className="muted">Loading…</p>;

  async function save(e) {
    e.preventDefault();
    if (!unsaved) return;
    setBusy(true);
    setMsg(null);
    try {
      // the written name again (or an empty box) clears the saved one
      const body = { names: Object.fromEntries(changed.map((m) => [m.id, tidy(names[m.id]) === m.name ? '' : tidy(names[m.id])])) };
      take(await api('/staff/past-chairs', { method: 'PUT', body }));
      setMsg({ ok: true, text: 'Saved. The names are on the Archive page now.' });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="sx" onSubmit={save}>
      <div className="sx-head">
        <div>
          <h2 className="sx-title">Past chairpersons</h2>
          <p className="muted small">
            The CP and co-CP of each season, shown on the Archive page under their photo. Type the right name next to each
            photo, then press Save changes. Clear a box to go back to the name from the poster.
          </p>
        </div>
      </div>

      {SEASONS.map((s) => (
        <section className="vh-group" key={s.n} aria-labelledby={`pc-${s.n}`}>
          <h3 className="vh-dept" id={`pc-${s.n}`}>
            Season {s.n} · {s.year}
            <Link to="/archive" target="_blank">See on website</Link>
          </h3>
          <div className="vh-grid">
            {s.people.map((m) => (
              <div className="vh-row" key={m.id}>
                {m.photo
                  ? <img src={m.photo} alt="" width="96" height="96" loading="lazy" />
                  : <span className="pc-nophoto" aria-hidden="true">No photo</span>}
                <div className="vh-field">
                  <span className="vh-file">Poster name: {m.name}</span>
                  <input type="text" value={names[m.id] || ''} maxLength={60} placeholder={m.name} autoComplete="off" spellCheck={false}
                    aria-label={`Name, season ${s.n}, ${m.name}`} disabled={busy}
                    onChange={(e) => { setNames((d) => ({ ...d, [m.id]: e.target.value })); setMsg(null); }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="vh-save">
        <button type="submit" className="btn primary" disabled={busy || !unsaved}>{busy ? 'Saving…' : 'Save changes'}</button>
        <span className={msg && !msg.ok ? 'error' : 'sx-msg'} role="status">
          {msg?.text || (unsaved && `Not saved yet: ${changed.length} ${changed.length === 1 ? 'name' : 'names'}`)}
        </span>
      </div>
    </form>
  );
}
