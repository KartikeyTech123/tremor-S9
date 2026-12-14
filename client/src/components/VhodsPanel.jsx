// client/src/components/VhodsPanel.jsx
// Staff dashboard tab "Vice HODs" (CP only): type the name next to each photo. Names show under the photos on /members.
// The photos are listed in src/vhods.js. Server side: "/vhods" in server/src/routes/staff.js and public.js.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { VHODS } from '../vhods.js';
import { DEPARTMENTS } from './CoreCommittee.jsx';

const GROUPS = DEPARTMENTS.filter((d) => VHODS[d.id]).map((d) => ({ id: d.id, title: d.title, list: VHODS[d.id] }));
const ALL = GROUPS.flatMap((g) => g.list);
const tidy = (s) => (s || '').trim().replace(/\s+/g, ' ');

export default function VhodsPanel() {
  const [saved, setSaved] = useState(null); // names on the website now: { photo id: name }
  const [draft, setDraft] = useState({}); // names typed here
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/vhods').then((n) => { setSaved(n); setDraft(n); }).catch((e) => setMsg({ ok: false, text: e.message }));
  }, []);

  const changed = saved ? ALL.filter((m) => tidy(draft[m.id]) !== (saved[m.id] || '')) : [];

  // Closing or reloading the page with unsaved names asks first
  useEffect(() => {
    if (!changed.length) return undefined;
    const ask = (e) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [changed.length]);

  if (!saved) return msg ? <p className="error">{msg.text}</p> : <p className="muted">Loading Vice HODs…</p>;

  const named = ALL.filter((m) => saved[m.id]).length;

  async function save(e) {
    e.preventDefault();
    if (!changed.length) return;
    setBusy(true);
    setMsg(null);
    try {
      const now = await api('/staff/vhods', { method: 'PUT', body: { names: Object.fromEntries(changed.map((m) => [m.id, tidy(draft[m.id])])) } });
      setSaved(now);
      setDraft(now);
      setMsg({ ok: true, text: 'Names saved. They are on the website now.' });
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
          <h2 className="sx-title">Vice HODs</h2>
          <p className="muted small">
            Type the full name next to each photo, then press Save names. {named} of {ALL.length} have a name.
            A photo without a name shows only &ldquo;Vice HOD&rdquo; on the Backbone page.
          </p>
        </div>
      </div>

      {GROUPS.map((g) => (
        <section className="vh-group" key={g.id} aria-labelledby={`vh-${g.id}`}>
          <h3 className="vh-dept" id={`vh-${g.id}`}>
            {g.title}
            <Link to={`/members#${g.id}`} target="_blank">See on website</Link>
          </h3>
          <div className="vh-grid">
            {g.list.map((m) => (
              <label className="vh-row" key={m.id}>
                <img src={m.photo} alt="" width="96" height="96" loading="lazy" />
                <span className="vh-field">
                  <span className="vh-file">Photo {m.file}</span>
                  <input type="text" value={draft[m.id] || ''} maxLength={60} placeholder="Full name" autoComplete="off" spellCheck={false}
                    aria-label={`Full name, ${g.title}, photo ${m.file}`} disabled={busy}
                    onChange={(e) => { setDraft((d) => ({ ...d, [m.id]: e.target.value })); setMsg(null); }} />
                </span>
              </label>
            ))}
          </div>
        </section>
      ))}

      <div className="vh-save">
        <button type="submit" className="btn primary" disabled={busy || !changed.length}>{busy ? 'Saving…' : 'Save names'}</button>
        <span className={msg && !msg.ok ? 'error' : 'sx-msg'} role="status">
          {msg?.text || (changed.length ? `${changed.length} ${changed.length === 1 ? 'name' : 'names'} not saved yet` : '')}
        </span>
      </div>
    </form>
  );
}
