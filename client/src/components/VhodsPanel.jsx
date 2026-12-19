// client/src/components/VhodsPanel.jsx
// Staff dashboard tab "Vice Heads of Department" (CP only): type the name next to each photo and choose who comes
// first. Both show on /members. The photos are listed in src/vhods.js.
// Server side: "/vhods" in server/src/routes/staff.js and public.js, and server/src/vhods.js.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { VHODS, inOrder } from '../vhods.js';
import { DEPARTMENTS } from './CoreCommittee.jsx';

const GROUPS = DEPARTMENTS.filter((d) => VHODS[d.id]).map((d) => ({ id: d.id, title: d.title, list: VHODS[d.id] }));
const ALL = GROUPS.flatMap((g) => g.list);
const tidy = (s) => (s || '').trim().replace(/\s+/g, ' ');
// Every photo id, department by department, in the saved order
const fullOrder = (order) => GROUPS.flatMap((g) => inOrder(g.list, order).map((m) => m.id));

export default function VhodsPanel() {
  const [saved, setSaved] = useState(null); // on the website now: { names: { photo id: name }, order: [photo ids] }
  const [names, setNames] = useState({}); // typed here
  const [order, setOrder] = useState([]); // chosen here
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);

  const take = (d) => {
    const now = { names: d.names, order: fullOrder(d.order) };
    setSaved(now);
    setNames(now.names);
    setOrder(now.order);
  };
  useEffect(() => { api('/vhods').then(take).catch((e) => setMsg({ ok: false, text: e.message })); }, []);

  const changed = saved ? ALL.filter((m) => tidy(names[m.id]) !== (saved.names[m.id] || '')) : [];
  const moved = Boolean(saved) && order.join() !== saved.order.join();
  const unsaved = changed.length > 0 || moved;

  // Closing or reloading the page with unsaved changes asks first
  useEffect(() => {
    if (!unsaved) return undefined;
    const ask = (e) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  // The row jumps to its new place: keep the keyboard on its Position box
  const last = useRef(null);
  useLayoutEffect(() => {
    if (last.current) document.getElementById(`vh-pos-${last.current}`)?.focus({ preventScroll: true });
    last.current = null;
  }, [order]);

  if (!saved) return msg ? <p className="error">{msg.text}</p> : <p className="muted">Loading…</p>;

  const named = ALL.filter((m) => saved.names[m.id]).length;

  // Put one person at place "to" of their department; the others move along
  const move = (group, id, to) => {
    const ids = inOrder(group.list, order).map((m) => m.id).filter((x) => x !== id);
    ids.splice(to, 0, id);
    last.current = id;
    setOrder(GROUPS.flatMap((g) => (g.id === group.id ? ids : inOrder(g.list, order).map((m) => m.id))));
    setMsg(null);
  };

  async function save(e) {
    e.preventDefault();
    if (!unsaved) return;
    setBusy(true);
    setMsg(null);
    try {
      const body = {};
      if (changed.length) body.names = Object.fromEntries(changed.map((m) => [m.id, tidy(names[m.id])]));
      if (moved) body.order = order;
      take(await api('/staff/vhods', { method: 'PUT', body }));
      setMsg({ ok: true, text: 'Saved. The changes are on the website now.' });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const pending = [
    changed.length && `${changed.length} ${changed.length === 1 ? 'name' : 'names'}`,
    moved && 'the new order'
  ].filter(Boolean).join(' and ');

  return (
    <form className="sx" onSubmit={save}>
      <div className="sx-head">
        <div>
          <h2 className="sx-title">Vice Heads of Department</h2>
          <p className="muted small">
            Type the full name next to each photo. Position 1 comes first on the Backbone page. Then press Save changes.
            {' '}{named} of {ALL.length} have a name. A photo shows only the name once it is typed, and &ldquo;Vice Head of Department&rdquo; until then.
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
            {inOrder(g.list, order).map((m, i) => (
              <div className="vh-row" key={m.id}>
                <img src={m.photo} alt="" width="96" height="96" loading="lazy" />
                <div className="vh-field">
                  <span className="vh-file">Photo {m.file}</span>
                  <input type="text" value={names[m.id] || ''} maxLength={60} placeholder="Full name" autoComplete="off" spellCheck={false}
                    aria-label={`Full name, ${g.title}, photo ${m.file}`} disabled={busy}
                    onChange={(e) => { setNames((d) => ({ ...d, [m.id]: e.target.value })); setMsg(null); }} />
                  <label className="vh-pos">
                    Position
                    <select id={`vh-pos-${m.id}`} value={i} disabled={busy} onChange={(e) => move(g, m.id, Number(e.target.value))}>
                      {g.list.map((x, k) => <option key={x.id} value={k}>{k + 1}</option>)}
                    </select>
                    of {g.list.length}
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="vh-save">
        <button type="submit" className="btn primary" disabled={busy || !unsaved}>{busy ? 'Saving…' : 'Save changes'}</button>
        <span className={msg && !msg.ok ? 'error' : 'sx-msg'} role="status">
          {msg?.text || (pending && `Not saved yet: ${pending}`)}
        </span>
      </div>
    </form>
  );
}
