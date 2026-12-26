// client/src/components/SecurityWatchPanel.jsx
// Staff dashboard tab "Security watch" (CP only).
// Lists the IP addresses that set off a security alert (or failed sign-ins, refused or blocked requests,
// or a lot of "not found" probing). Pick one to see every page it opened and everything it clicked,
// with the time, the server's answer (status code) and its rough location (city / state / country).
// No names or emails are shown. The top line shows how the server itself is doing.
//
// Server: GET /api/staff/security-watch?days=  and  GET /api/staff/security-watch/ip/:ip?days=
// Blocking uses the same addresses as the Blocked IPs tab.
// In Dashboard.jsx:  <SecurityWatchPanel />

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

const PERIODS = [
  { days: 1, label: 'Last 24 hours' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' }
];
const SESSION_ENDED = 'Your staff session ended. Sign in again to see the security watch.';
const errText = (err) => (err.status === 401 ? SESSION_ENDED : err.message);

const when = (ts) => new Date(Number(ts)).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit' });
const n = (v) => Number(v || 0).toLocaleString('en-IN');

function since(ts) {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h} h ${mins % 60} min`;
  return `${Math.floor(h / 24)} days ${h % 24} h`;
}

// The server's answer, in words
function answer(status) {
  const s = Number(status);
  if (s >= 500) return { word: 'Server error', tone: 'bad' };
  if (s === 429) return { word: 'Too many tries, stopped', tone: 'warn' };
  if (s === 403) return { word: 'Refused', tone: 'warn' };
  if (s === 404) return { word: 'Not found', tone: 'warn' };
  if (s === 401) return { word: 'Not signed in / wrong password', tone: 'warn' };
  if (s >= 400) return { word: 'Rejected', tone: 'warn' };
  if (s >= 300) return { word: 'Redirected', tone: 'ok' };
  if (s >= 200) return { word: 'OK', tone: 'ok' };
  return { word: 'Unknown', tone: 'ok' };
}

const VERB = { GET: 'Opened', POST: 'Sent', PUT: 'Changed', PATCH: 'Changed', DELETE: 'Deleted', HEAD: 'Checked' };
const EVENT = {
  login_failed: 'Wrong password',
  login_blocked: 'Sign-in blocked',
  login_success: 'Signed in',
  register_failed: 'Registration refused',
  register_success: 'Registered',
  password_reset_requested: 'Asked for a password reset code',
  password_reset_failed: 'Typed a wrong reset code',
  password_reset_blocked: 'Asked for too many reset codes',
  password_reset_done: 'Reset their password',
  login_password_ok: 'Core login: password right, asked for the code',
  login_2fa_failed: 'Core login: wrong two-factor code',
  login_2fa_setup_started: 'Core login: started setting up two-factor',
  device_trusted: 'Became a trusted staff device',
  device_link_refused: 'Opened a wrong or used device link',
  contact_submit: 'Sent the contact form',
  student_register: 'Registered for an event',
  doc_view: 'Opened a document',
  staff_action: 'Staff change'
};

function what(r) {
  if (r.event === 'page_view') return 'Opened the page';
  if (r.event === 'click') return `Clicked “${r.clicked || 'something'}”`;
  if (EVENT[r.event]) return EVENT[r.event];
  if (r.event && r.event !== 'request') return r.event.replace(/_/g, ' ');
  return `${VERB[r.method] || r.method} (server)`;
}

const WHO = (role) => (role === 'guest' || !role ? 'Visitor' : String(role).startsWith('college_') ? 'CL / ACL login' : 'Core login');

function reasons(ip) {
  const out = [];
  if (ip.blocked) out.push({ t: 'Blocked', tone: 'bad' });
  if (ip.alerts) out.push({ t: `${ip.alerts} security ${ip.alerts === 1 ? 'alert' : 'alerts'}`, tone: 'bad' });
  if (ip.failed) out.push({ t: `${ip.failed} failed sign-in${ip.failed === 1 ? '' : 's'}`, tone: 'warn' });
  if (ip.refused) out.push({ t: `${ip.refused} refused`, tone: 'warn' });
  if (ip.not_found >= 20) out.push({ t: `${ip.not_found} not-found (probing)`, tone: 'warn' });
  return out;
}

function Detail({ ip, days, yourIp, onChanged }) {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const [show, setShow] = useState('all'); // all | pages | problems

  const load = useCallback(async () => {
    try {
      setD(await api(`/staff/security-watch/ip/${encodeURIComponent(ip)}?days=${days}`));
      setMsg('');
    } catch (err) {
      setMsg(errText(err));
    }
  }, [ip, days]);

  useEffect(() => { setD(null); load(); }, [load]);

  const block = async () => {
    if (!window.confirm(`Block ${ip}?\n\nThis address will not be able to open the website or use any of its forms until you unblock it. Many people can share one address (a college Wi-Fi or a mobile network).`)) return;
    try {
      await api('/staff/ip-blocks', { method: 'POST', body: { ip, reason: 'From Security watch' } });
      setMsg(`${ip} is blocked.`);
      load();
      onChanged();
    } catch (err) {
      setMsg(errText(err));
    }
  };

  const unblock = async () => {
    if (!window.confirm(`Unblock ${ip}? It can open the website again.`)) return;
    try {
      await api(`/staff/ip-blocks/${encodeURIComponent(ip)}`, { method: 'DELETE' });
      setMsg(`${ip} is unblocked.`);
      load();
      onChanged();
    } catch (err) {
      setMsg(errText(err));
    }
  };

  if (!d) return <p className="muted">{msg || `Loading ${ip}…`}</p>;

  const rows = d.rows.filter((r) => (show === 'pages' ? r.event === 'page_view' || r.event === 'click'
    : show === 'problems' ? r.status >= 400 || String(r.event || '').startsWith('login_') || r.event === 'register_failed' : true));

  return (
    <div className="sw-detail">
      <div className="sw-detail-head">
        <div>
          <h3 className="sw-ip">{d.ip}{d.ip === yourIp && <span className="sw-chip ok">This is you</span>}</h3>
          <p className="sw-where">
            {d.location ? d.location.text : d.geo ? 'Location not known for this address' : 'Location lookup is not installed on the server yet'}
          </p>
          <p className="muted small">
            {d.devices.length ? d.devices.map((x) => `${x.name} (${n(x.n)})`).join(' · ') : 'No device seen'}
          </p>
        </div>
        <div className="sw-actions">
          {d.blocked ? (
            <>
              <span className="sw-chip bad">Blocked since {new Date(d.blocked.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, {n(d.blocked.hits)} tries since</span>
              <button type="button" className="btn" onClick={unblock}>Unblock</button>
            </>
          ) : d.ip !== yourIp && (
            <button type="button" className="btn sw-block" onClick={block}>Block this IP</button>
          )}
        </div>
      </div>
      <p className="sx-msg" aria-live="polite">{msg}</p>

      {d.alerts.length > 0 && (
        <section className="sw-box">
          <h4>Security alerts ({d.alerts.length})</h4>
          <ul className="sw-alerts">
            {d.alerts.map((a, i) => (
              <li key={i}><time>{when(a.ts)}</time><b>{a.kind}</b>{a.detail && <span className="muted"> {a.detail}</span>}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="sw-box">
        <h4>Pages opened ({d.pages.length})</h4>
        {d.pages.length === 0 ? <p className="muted small">It did not open any page in a browser (often a sign of a bot or script).</p> : (
          <ul className="sw-pages">
            {d.pages.map((p) => (
              <li key={p.path}><code>{p.path}</code><span className="muted small">{n(p.views)}×, last {when(p.last)}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section className="sw-box">
        <div className="sw-tl-head">
          <h4>Everything it did, newest first</h4>
          <div className="sw-seg" role="group" aria-label="Show">
            {[['all', 'All'], ['pages', 'Pages and clicks'], ['problems', 'Problems only']].map(([k, l]) => (
              <button key={k} type="button" className={show === k ? 'is-on' : ''} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
            ))}
          </div>
        </div>
        <p className="muted small">{d.total > d.rows.length ? `Showing the latest ${n(d.rows.length)} of ${n(d.total)}.` : `${n(d.total)} in total.`}</p>
        <div className="table-wrap sw-tl">
          <table>
            <thead>
              <tr><th scope="col">Time</th><th scope="col">What happened</th><th scope="col">Page or address</th><th scope="col">Server answer</th><th scope="col">As</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const a = answer(r.status);
                return (
                  <tr key={r.id}>
                    <td className="sw-time">{when(r.ts)}</td>
                    <td>{what(r)}</td>
                    <td><code>{r.path}</code></td>
                    <td>{r.method === 'CLIENT' ? <span className="muted small">in the browser</span> : <span className={`sw-chip ${a.tone}`}>{r.status} · {a.word}</span>}</td>
                    <td className="small">{WHO(r.role)}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={5} className="muted">Nothing to show here.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function SecurityWatchPanel() {
  const [days, setDays] = useState(7);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState('');
  const detailRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setD(await api(`/staff/security-watch?days=${days}`));
      setErr('');
    } catch (e) {
      setErr(errText(e));
    }
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const open = (ip) => {
    setPick(ip);
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading the security watch…</p>;

  const s = d.server;

  return (
    <div className="sx sw">
      <div className="sx-head">
        <div>
          <h2 className="sx-title">Security watch</h2>
          <p className="muted small">
            Addresses that set off a security alert, failed to sign in, were refused or blocked, or kept asking for pages that don&rsquo;t exist.
            Pick one to see what it opened and clicked, when, and what the server answered. Locations are rough (city, state, country)
            and never name a person.
          </p>
        </div>
        <div className="sw-seg" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p.days} type="button" className={days === p.days ? 'is-on' : ''} aria-pressed={days === p.days} onClick={() => setDays(p.days)}>{p.label}</button>
          ))}
        </div>
      </div>

      <section className="sw-server" aria-label="Server status">
        <div className="sw-up"><span className="sw-dot" aria-hidden="true" /><b>Server is running</b><span className="muted small">for {since(s.up_since)}, since {when(s.up_since)}</span></div>
        <div className="sw-nums">
          <span><b>{n(s.requests)}</b> requests</span>
          <span className={s.errors ? 'is-bad' : ''}><b>{n(s.errors)}</b> server errors</span>
          <span className={s.refused ? 'is-warn' : ''}><b>{n(s.refused)}</b> refused</span>
          <span><b>{n(s.not_found)}</b> not found</span>
          <span className={s.alerts ? 'is-bad' : ''}><b>{n(s.alerts)}</b> security alerts</span>
          <span><b>{n(s.memory_mb)} MB</b> memory</span>
        </div>
        {s.last_error && (
          <p className="muted small sw-lasterr">Last server error: {when(s.last_error.ts)}, {s.last_error.method} <code>{s.last_error.path}</code> ({s.last_error.status})</p>
        )}
      </section>

      {!d.geo && (
        <p className="sw-note">Rough locations are off: the location list isn&rsquo;t installed on the server yet. Everything else works.</p>
      )}
      {err && <p className="error">{err}</p>}

      {d.ips.length === 0 ? (
        <p className="sr-none">Nothing suspicious in this period. Addresses show here as soon as one sets off an alert or fails to sign in.</p>
      ) : (
        <div className="table-wrap sw-list">
          <table>
            <thead>
              <tr><th scope="col">IP address</th><th scope="col">Rough location</th><th scope="col">Why it is here</th><th scope="col">Pages / clicks</th><th scope="col">Last seen</th><th scope="col"><span className="sr-only">Open</span></th></tr>
            </thead>
            <tbody>
              {d.ips.map((ip) => (
                <tr key={ip.ip} className={pick === ip.ip ? 'is-on' : ''}>
                  <td><b className="sw-mono">{ip.ip}</b>{ip.ip === d.yourIp && <div className="muted small">This is you</div>}</td>
                  <td>{ip.location || <span className="muted">{d.geo ? 'Not known' : '—'}</span>}</td>
                  <td>
                    <div className="sw-why">{reasons(ip).map((r) => <span key={r.t} className={`sw-chip ${r.tone}`}>{r.t}</span>)}</div>
                    {ip.kinds.length > 0 && <div className="muted small">{ip.kinds.join(' · ')}</div>}
                  </td>
                  <td>{n(ip.page_views)} / {n(ip.clicks)}<div className="muted small">{n(ip.requests)} requests</div></td>
                  <td className="sw-time">{when(ip.last)}</td>
                  <td><button type="button" className="btn" onClick={() => open(ip.ip)}>{pick === ip.ip ? 'Showing' : 'See what it did'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div ref={detailRef} className="sw-anchor">
        {pick && <Detail ip={pick} days={days} yourIp={d.yourIp} onChanged={load} />}
      </div>
      {d.geo && <p className="muted small">Rough locations are looked up on our own server; no address is sent anywhere else. This product includes GeoLite data created by MaxMind, available from maxmind.com.</p>}
    </div>
  );
}
