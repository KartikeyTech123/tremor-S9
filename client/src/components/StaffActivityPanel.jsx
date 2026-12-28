// client/src/components/StaffActivityPanel.jsx
// Staff dashboard tab "Staff activity" (CP only): every Core login, when they last signed in, from which
// device and address, how many changes they made, wrong passwords typed with their email, and whether
// they are on the dashboard right now. Pick a person to see everything they did, newest first.
//
// Server: GET /api/staff/staff-activity?days=  and  GET /api/staff/staff-activity/:id?days=&views=1
// (server/src/staffActivity.js). Built from the activity log; nothing extra is recorded.
// In Dashboard.jsx:  <StaffActivityPanel />

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { DEPARTMENT_NAME, fullTitle } from '../lib/auth.jsx';

const PERIODS = [
  { days: 1, label: 'Last 24 hours' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' }
];
const SESSION_ENDED = 'Your staff session ended. Sign in again to see staff activity.';
const errText = (err) => (err.status === 401 ? SESSION_ENDED : err.message);

const when = (ts) => new Date(Number(ts)).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const n = (v) => Number(v || 0).toLocaleString('en-IN');

function ago(ts) {
  if (!ts) return '';
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const title = (p) => (p.role === 'cp' ? 'Chairperson (CP)' : p.level ? fullTitle(p.level) : `${DEPARTMENT_NAME[p.role] || p.role} team`);

const KIND = {
  change: { t: 'Change', tone: 'ok' },
  login: { t: 'Sign-in', tone: 'info' },
  bad: { t: 'Problem', tone: 'bad' },
  view: { t: 'Looked', tone: 'muted' }
};

function Detail({ id, days, onClose }) {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const [views, setViews] = useState(false);

  const load = useCallback(async () => {
    try {
      setD(await api(`/staff/staff-activity/${id}?days=${days}${views ? '&views=1' : ''}`));
      setMsg('');
    } catch (err) {
      setMsg(errText(err));
    }
  }, [id, days, views]);

  useEffect(() => { load(); }, [load]);

  if (!d) return <p className="muted">{msg || 'Loading…'}</p>;
  const p = d.person;

  return (
    <div className="sw-detail sa-detail">
      <div className="sw-detail-head">
        <div>
          <h3 className="sw-ip">{p.name}</h3>
          <p className="sw-where">{title(p)} · {p.email}</p>
          <p className="muted small">
            Two-factor {p.two_factor ? 'on' : <b className="sa-warn">not set up yet</b>}
          </p>
        </div>
        <div className="sw-actions">
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
      {msg && <p className="error">{msg}</p>}

      <div className="sa-boxes">
        <section className="sw-box">
          <h4>What they changed most</h4>
          {d.areas.length === 0 ? <p className="muted small">No changes in this period.</p> : (
            <ul className="sa-list">
              {d.areas.map((a) => <li key={a.name}><span>{a.name}</span><b>{n(a.n)}</b></li>)}
            </ul>
          )}
        </section>
        <section className="sw-box">
          <h4>Devices used</h4>
          {d.devices.length === 0 ? <p className="muted small">None seen.</p> : (
            <ul className="sa-list">
              {d.devices.map((x) => <li key={x.name}><span>{x.name}</span><b>{n(x.n)}</b></li>)}
            </ul>
          )}
        </section>
        <section className="sw-box">
          <h4>Internet addresses (IP)</h4>
          {d.ips.length === 0 ? <p className="muted small">None seen.</p> : (
            <ul className="sa-list">
              {d.ips.map((x) => <li key={x.ip}><code>{x.ip}</code><span className="muted small">{ago(x.last)}</span></li>)}
            </ul>
          )}
        </section>
      </div>

      <section className="sw-box">
        <div className="sw-tl-head">
          <h4>What they did, newest first</h4>
          <div className="sw-seg" role="group" aria-label="Show">
            <button type="button" className={!views ? 'is-on' : ''} aria-pressed={!views} onClick={() => setViews(false)}>Sign-ins and changes</button>
            <button type="button" className={views ? 'is-on' : ''} aria-pressed={views} onClick={() => setViews(true)}>Everything, also what they looked at</button>
          </div>
        </div>
        <p className="muted small">
          {d.rows.length === 0 ? '' : d.rows.length >= 400 ? 'Showing the latest 400.' : `${n(d.rows.length)} in this period.`}
        </p>
        <div className="table-wrap sw-tl">
          <table>
            <thead>
              <tr><th scope="col">Time</th><th scope="col">Type</th><th scope="col">What they did</th><th scope="col">Details</th><th scope="col">IP</th></tr>
            </thead>
            <tbody>
              {d.rows.map((r) => {
                const k = KIND[r.kind] || KIND.view;
                return (
                  <tr key={r.id}>
                    <td className="sw-time">{when(r.ts)}</td>
                    <td><span className={`sw-chip sa-${k.tone}`}>{k.t}</span></td>
                    <td>{r.what}{r.refused && <span className="muted small"> (refused, {r.refused})</span>}</td>
                    <td className="small">{r.detail || <span className="muted">—</span>}</td>
                    <td className="small sw-mono">{r.ip}</td>
                  </tr>
                );
              })}
              {d.rows.length === 0 && <tr><td colSpan={5} className="muted">Nothing in this period.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function StaffActivityPanel() {
  const [days, setDays] = useState(7);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState(null);
  const detailRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setD(await api(`/staff/staff-activity?days=${days}`));
      setErr('');
    } catch (e) {
      setErr(errText(e));
    }
  }, [days]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000); // "on now" stays fresh
    return () => clearInterval(t);
  }, [load]);

  const open = (id) => {
    setPick(id);
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading staff activity…</p>;

  const people = d.people;
  const onNow = people.filter((p) => p.online).length;
  const active = people.filter((p) => p.last_seen).length;
  const changes = people.reduce((s, p) => s + p.changes, 0);
  const failed = people.reduce((s, p) => s + p.failed, 0);

  return (
    <div className="sx sw sa">
      <div className="sx-head">
        <div>
          <h2 className="sx-title">Staff activity</h2>
          <p className="muted small">
            Every Core login: when they signed in, from which device, and what they changed. Pick a person to see
            everything they did. &ldquo;On now&rdquo; means they used the dashboard in the last 30 minutes.
          </p>
        </div>
        <div className="sw-seg" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p.days} type="button" className={days === p.days ? 'is-on' : ''} aria-pressed={days === p.days} onClick={() => setDays(p.days)}>{p.label}</button>
          ))}
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat"><b>{n(onNow)}</b><span>On the dashboard now</span></div>
        <div className="stat"><b>{n(active)}</b><span>Used it in this period</span></div>
        <div className="stat"><b>{n(changes)}</b><span>Changes made</span></div>
        <div className="stat"><b>{n(failed)}</b><span>Wrong passwords / codes</span></div>
      </div>
      {err && <p className="error">{err}</p>}

      <div className="table-wrap sw-list">
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th><th scope="col">Last signed in</th><th scope="col">Sign-ins</th>
              <th scope="col">Changes</th><th scope="col">Looked at</th><th scope="col">Wrong tries</th><th scope="col">Last active</th>
              <th scope="col"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className={pick === p.id ? 'is-on' : ''}>
                <td>
                  <b>{p.name}</b>{p.online && <span className="sa-on" title="Used the dashboard in the last 30 minutes">On now</span>}
                  <div className="muted small">{title(p)}</div>
                  {!p.two_factor && <div className="small sa-warn">Two-factor not set up</div>}
                </td>
                <td>
                  {p.last_login ? (
                    <>
                      {when(p.last_login.ts)}
                      <div className="muted small">{p.last_login.device}</div>
                      <div className="muted small sw-mono">{p.last_login.ip}</div>
                    </>
                  ) : <span className="muted">Not recorded</span>}
                </td>
                <td>{n(p.logins)}</td>
                <td>{n(p.changes)}</td>
                <td>{n(p.views)}</td>
                <td>{p.failed ? <span className="sw-chip bad">{n(p.failed)}</span> : <span className="muted">0</span>}</td>
                <td className="sw-time">{p.last_seen ? ago(p.last_seen) : <span className="muted">Not in this period</span>}</td>
                <td><button type="button" className="btn" onClick={() => open(p.id)}>{pick === p.id ? 'Showing' : 'See what they did'}</button></td>
              </tr>
            ))}
            {people.length === 0 && <tr><td colSpan={8} className="muted">No team logins yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div ref={detailRef} className="sw-anchor">
        {pick && <Detail id={pick} days={days} onClose={() => setPick(null)} />}
      </div>
      <p className="muted small">
        Wrong passwords count every try typed with that person&rsquo;s email, which may be someone else guessing.
        Sign-ins before this page was added may show as &ldquo;Not recorded&rdquo;.
      </p>
    </div>
  );
}
