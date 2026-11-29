import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import CollegesPanel from '../components/CollegesPanel.jsx';
import NotFound from './NotFound.jsx';

// Who can open which tab. The server checks the same rules on every request.
const TABS = [
  { id: 'queries', label: 'Contact queries', roles: ['cp', 'event_hod', 'marketing_hod', 'finance_hod'] },
  { id: 'events', label: 'Events & rules', roles: ['cp', 'event_hod'] },
  { id: 'media', label: 'Past sessions: photo & video', roles: ['cp', 'media'] },
  { id: 'sponsors', label: 'Sponsors', roles: ['cp', 'marketing_hod'] },
  { id: 'colleges', label: 'Colleges & contingents', roles: ['cp', 'pr'] },
  { id: 'members', label: 'Members & emails', roles: ['cp'] },
  { id: 'team', label: 'Team logins', roles: ['cp'] },
  { id: 'logs', label: 'Activity & security', roles: ['cp'] }
];

const ROLE_NAME = {
  cp: 'Chairperson (CP)', event_hod: 'Events HOD', marketing_hod: 'Marketing HOD',
  finance_hod: 'Finance HOD', media: 'Media team', pr: 'PR HOD',
  college_cl: 'College CL', college_acl: 'College ACL', guest: 'Guest'
};

// Roles the CP can give from the Team logins tab
const TEAM_ROLES = ['event_hod', 'marketing_hod', 'finance_hod', 'media', 'pr'];

// Plain-language names for log entries
const ACTION = {
  page_view: 'Opened a page', click: 'Clicked a button or link', request: 'Made a server request',
  login_success: 'Signed in', login_failed: 'Wrong password entered',
  login_blocked: 'Blocked after too many attempts', logout: 'Signed out', exit_site: 'Closed the website (cookies cleared)',
  contact_submit: 'Sent a contact message', staff_action: 'Team change made'
};

const device = (ua = '') => {
  const os = /iphone|ipad/i.test(ua) ? 'iPhone/iPad' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows' : /mac/i.test(ua) ? 'Mac' : 'Other';
  const kind = /mobile|android|iphone/i.test(ua) ? 'Phone' : /ipad|tablet/i.test(ua) ? 'Tablet' : 'Computer';
  const br = /edg\//i.test(ua) ? 'Edge' : /chrome/i.test(ua) ? 'Chrome' : /firefox/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Browser';
  return `${kind} · ${os} · ${br}`;
};

const when = (ts) => new Date(ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

// Delete with a confirmation step, then refresh the list
const removeItem = async (path, question, reload) => {
  if (!window.confirm(question)) return;
  try {
    await api(path, { method: 'DELETE' });
    reload();
  } catch (err) {
    window.alert(err.message);
  }
};

// Save one field when the user leaves the box
const saveItem = async (path, body, reload) => {
  try {
    await api(path, { method: 'PUT', body });
    reload();
  } catch (err) {
    window.alert(err.message);
  }
};

/* ---------------- Contact queries: read, status update, delete (CP) ---------------- */
function QueriesTab({ isCp }) {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');
  const load = () => api('/staff/queries').then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const setStatus = async (id, status) => {
    await api(`/staff/queries/${id}`, { method: 'PATCH', body: { status } });
    load();
  };
  return (
    <div className="list">
      {err && <p className="error">{err}</p>}
      {rows.length === 0 && <p className="muted">No queries for your team yet.</p>}
      {rows.map((r) => (
        <div className="item" key={r.id}>
          <div className="item-head">
            <strong>{r.subject || 'No subject'}</strong>
            <span className="pill">{r.kind === 'sponsor' ? 'Sponsor' : 'CL / ACL'}</span>
          </div>
          <p>{r.message}</p>
          <small>From {r.name} · {r.email}{r.phone ? ` · ${r.phone}` : ''}{r.org ? ` · ${r.org}` : ''} · {when(r.created_at)}</small>
          <small>Routed to: {JSON.parse(r.routed_to).join(', ')}</small>
          <div className="row">
            <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)}>
              <option value="new">New</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
            </select>
            {isCp && (
              <button className="btn" onClick={() => removeItem(`/staff/queries/${r.id}`, 'Delete this query permanently?', load)}>Delete</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Events: create, edit, delete ---------------- */
const BLANK_EVENT = { name: '', category: '', event_date: '', status: 'coming_soon', rules: '' };

function EventForm({ ev, onSaved }) {
  const [f, setF] = useState(ev
    ? {
      name: ev.name, category: ev.category || '', event_date: ev.event_date || '', status: ev.status,
      rules: (ev.rules || []).join('\n')
    }
    : BLANK_EVENT);
  const [msg, setMsg] = useState('');

  const save = async (e) => {
    e.preventDefault();
    const body = {
      ...f,
      rules: f.rules.split('\n').map((s) => s.trim()).filter(Boolean)
    };
    try {
      await api(ev ? `/staff/events/${ev.id}` : '/staff/events', { method: ev ? 'PUT' : 'POST', body });
      if (ev) {
        setMsg('Saved.');
      } else {
        // Clear the form so the next "Add a new event" starts empty
        setF(BLANK_EVENT);
        setMsg('Event created. The form is cleared for the next event.');
      }
      onSaved();
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <form className="item form" onSubmit={save}>
      <div className="grid2">
        <label>Event name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Category<input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></label>
        <label>Date and time<input value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></label>
        <label>Status
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="coming_soon">Coming soon</option><option value="open">Open for registration</option><option value="closed">Closed</option>
          </select>
        </label>
      </div>
      <label>Rules and regulations (one per line)<textarea rows={4} value={f.rules} onChange={(e) => setF({ ...f, rules: e.target.value })} /></label>
      <div className="row">
        <button className="btn primary">{ev ? 'Save changes' : 'Create event'}</button>
        {ev && (
          <button type="button" className="btn" onClick={() => removeItem(`/staff/events/${ev.id}`, `Delete the event "${ev.name}" and all its registrations?`, onSaved)}>
            Delete event
          </button>
        )}
      </div>
      {msg && <p className="status">{msg}</p>}
    </form>
  );
}
/* Downloads the registrations Excel file. Uses fetch so a sign-in or permission error
   shows as a message instead of saving an error page as the .xlsx file. */
function DownloadRegistrations() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const download = async () => {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch('/api/staff/contingent/export.xlsx', { credentials: 'same-origin' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Download failed (${res.status}).`);
      }
      const blob = await res.blob();
      const name = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') || '')?.[1]
        || `registrations-${new Date().toISOString().slice(0, 10)}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button type="button" className="btn primary" onClick={download} disabled={busy}>
        {busy ? 'Preparing file…' : 'Download college registrations (Excel)'}
      </button>
      {msg && <p className="status">{msg}</p>}
    </div>
  );
}

function EventsTab() {
  const [rows, setRows] = useState([]);
  const load = () => api('/staff/events').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  return (
    <div className="list">
      <DownloadRegistrations />
      <details className="item"><summary>+ Add a new event</summary><EventForm onSaved={load} /></details>
      {rows.map((ev) => (
        <details className="item" key={ev.id}>
          <summary>{ev.name} · {ev.status}</summary>
          <EventForm ev={ev} onSaved={load} />
        </details>
      ))}
    </div>
  );
}

/* ---------------- Media: upload, list, edit, delete (CP and media team) ---------------- */
// Past seasons shown on the Past Sessions page. Keep in step with PAST_SEASONS in pages/Archive.jsx.
const SEASONS = [1, 2, 3, 4, 5, 6, 7, 8];
const BLANK_MEDIA = { title: '', kind: 'photo', year: '', season: '', featured: false };
const mediaBody = (m, patch = {}) => ({
  title: m.title, kind: m.kind, year: m.year || '', season: m.season ?? '', featured: !!m.featured, ...patch
});

function SeasonSelect({ value, onChange, label = 'Season', allowAll = false }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {allowAll ? <option value="all">All seasons</option> : null}
      <option value="">{allowAll ? 'No season' : 'No season (not on Past Sessions)'}</option>
      {SEASONS.map((s) => <option key={s} value={s}>Season {s}</option>)}
    </select>
  );
}

function MediaTab() {
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [f, setF] = useState(BLANK_MEDIA);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [show, setShow] = useState('all');
  const load = () => api('/staff/media').then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const upload = async (e) => {
    e.preventDefault();
    if (!file) return setMsg('Choose a file first.');
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, String(v)));
    fd.append('file', file);
    try {
      await api('/staff/media', { method: 'POST', form: fd });
      setMsg(f.season ? `Uploaded to Season ${f.season}.` : 'Uploaded.');
      setFile(null);
      setFileKey((k) => k + 1); // clears the file box
      setF({ ...BLANK_MEDIA, season: f.season, kind: f.kind }); // keep season and type for the next upload
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  const shown = rows.filter((m) =>
    show === 'all' ? true : show === 'featured' ? m.featured : show === '' ? !m.season : String(m.season) === show
  );

  return (
    <div className="list">
      <form className="item form" onSubmit={upload}>
        <label>Title<input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <div className="grid2">
          <label>Season
            <SeasonSelect value={f.season} onChange={(v) => setF({ ...f, season: v })} />
          </label>
          <label>Type
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="video">Memory video</option><option value="photo">Photo</option><option value="winner">Winner photo</option>
            </select>
          </label>
          <label>Year (optional)<input maxLength={4} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 26 }}>
            <input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} style={{ width: 'auto' }} />
            Show in Highlights (photos only)
          </label>
        </div>
        <label>File (JPG, PNG, WEBP, MP4 or WEBM, up to 100 MB)
          <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        <button className="btn primary">Upload</button>
        {msg && <p className="status">{msg}</p>}
      </form>

      <div className="row" style={{ alignItems: 'center' }}>
        <span className="muted small">Show:</span>
        <select value={show} onChange={(e) => setShow(e.target.value)} style={{ maxWidth: 240 }} aria-label="Filter by season">
          <option value="all">Everything ({rows.length})</option>
          <option value="featured">Highlights only ({rows.filter((m) => m.featured).length})</option>
          {SEASONS.map((s) => (
            <option key={s} value={String(s)}>Season {s} ({rows.filter((m) => m.season === s).length})</option>
          ))}
          <option value="">No season ({rows.filter((m) => !m.season).length})</option>
        </select>
      </div>

      {shown.length === 0 && <p className="muted">Nothing here yet.</p>}
      {shown.map((m) => (
        <div className="item" key={m.id} style={{ display: 'grid', gridTemplateColumns: '96px 1fr', gap: 14, alignItems: 'center' }}>
          {m.kind === 'video'
            ? <video src={m.file_url} muted preload="metadata" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 10 }} />
            : <img src={m.file_url} alt={m.title || 'Uploaded photo'} loading="lazy" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 10 }} />}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'center' }}>
            <input defaultValue={m.title} aria-label="Title"
              onBlur={(e) => e.target.value !== m.title && saveItem(`/staff/media/${m.id}`, mediaBody(m, { title: e.target.value }), load)} />
            <select defaultValue={m.kind} aria-label="Type"
              onChange={(e) => saveItem(`/staff/media/${m.id}`, mediaBody(m, { kind: e.target.value }), load)}>
              <option value="video">Memory video</option><option value="photo">Photo</option><option value="winner">Winner photo</option>
            </select>
            <SeasonSelect value={m.season ?? ''} onChange={(v) => saveItem(`/staff/media/${m.id}`, mediaBody(m, { season: v }), load)} />
            <input defaultValue={m.year || ''} maxLength={4} placeholder="Year" aria-label="Year"
              onBlur={(e) => e.target.value !== (m.year || '') && saveItem(`/staff/media/${m.id}`, mediaBody(m, { year: e.target.value }), load)} />
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={!!m.featured} disabled={m.kind === 'video'} style={{ width: 'auto' }}
                onChange={(e) => saveItem(`/staff/media/${m.id}`, mediaBody(m, { featured: e.target.checked }), load)} />
              Highlight
            </label>
            <button className="btn" onClick={() => removeItem(`/staff/media/${m.id}`, `Delete "${m.title}"? The file is removed too.`, load)}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Sponsors: create, edit, delete (CP and Marketing) ---------------- */
function SponsorsTab() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ tier: 'Gold Partners', name: '' });
  const [msg, setMsg] = useState('');
  const load = () => api('/staff/sponsors').then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    try {
      await api('/staff/sponsors', { method: 'POST', body: f });
      setMsg('Sponsor added.');
      setF({ ...f, name: '' });
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <div className="list">
      <form className="item form" onSubmit={add}>
        <div className="grid2">
          <label>Tier
            <select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}>
              <option>Title Sponsor</option><option>Gold Partners</option><option>Silver Partners</option><option>Media Partners</option>
            </select>
          </label>
          <label>Company name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        </div>
        <button className="btn primary">Add sponsor</button>
        {msg && <p className="status">{msg}</p>}
      </form>

      {rows.map((s) => (
        <div className="item row-edit" key={s.id}>
          <select defaultValue={s.tier} aria-label="Tier"
            onChange={(e) => saveItem(`/staff/sponsors/${s.id}`, { tier: e.target.value, name: s.name }, load)}>
            <option>Title Sponsor</option><option>Gold Partners</option><option>Silver Partners</option><option>Media Partners</option>
          </select>
          <input defaultValue={s.name} aria-label="Company name"
            onBlur={(e) => e.target.value !== s.name && saveItem(`/staff/sponsors/${s.id}`, { tier: s.tier, name: e.target.value }, load)} />
          <button className="btn" onClick={() => removeItem(`/staff/sponsors/${s.id}`, `Remove ${s.name} from sponsors?`, load)}>Delete</button>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Members: create, edit, delete (CP) ---------------- */
function MembersTab() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ team: 'core', name: '', role: '', email: '', parent_id: '' });
  const [msg, setMsg] = useState('');
  const load = () => api('/staff/members').then(setRows).catch(() => { });
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    try {
      await api('/staff/members', { method: 'POST', body: f });
      setMsg('Member added.');
      setF({ team: f.team, name: '', role: '', email: '', parent_id: '' });
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <div className="list">
      <form className="item form" onSubmit={add}>
        <div className="grid2">
          <label>Team<select value={f.team} onChange={(e) => setF({ ...f, team: e.target.value })}>
            <option value="core">Core</option><option value="web">Web</option>
          </select></label>
          <label>Reports to (optional)<select value={f.parent_id} onChange={(e) => setF({ ...f, parent_id: e.target.value })}>
            <option value="">Nobody (top of the chart)</option>
            {rows.map((m) => <option key={m.id} value={m.id}>{m.role} · {m.name}</option>)}
          </select></label>
          <label>Role (for example Chairperson or Events HOD)<input required value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} /></label>
          <label>Name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Email (used for contact routing)<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        </div>
        <button className="btn primary">Add member</button>
        {msg && <p className="status">{msg}</p>}
      </form>

      <p className="muted">Each member has their own email. Queries are routed to these emails.</p>
      {rows.map((m) => (
        <div className="item row-edit" key={m.id}>
          <input defaultValue={m.role} aria-label="Role"
            onBlur={(e) => e.target.value !== m.role && saveItem(`/staff/members/${m.id}`, { name: m.name, role: e.target.value, email: m.email || '' }, load)} />
          <input defaultValue={m.name} aria-label="Name"
            onBlur={(e) => e.target.value !== m.name && saveItem(`/staff/members/${m.id}`, { name: e.target.value, role: m.role, email: m.email || '' }, load)} />
          <div className="row">
            <input defaultValue={m.email || ''} placeholder="email" aria-label="Email"
              onBlur={(e) => e.target.value !== (m.email || '') && saveItem(`/staff/members/${m.id}`, { name: m.name, role: m.role, email: e.target.value }, load)} />
            <button className="btn" onClick={() => removeItem(`/staff/members/${m.id}`, `Remove ${m.role} (${m.name}) from the chart?`, load)}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Team logins: create, edit, reset password, delete (CP) ---------------- */
function TeamTab() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ name: '', email: '', role: 'event_hod', password: '' });
  const [msg, setMsg] = useState('');
  const load = () => api('/staff/accounts').then(setRows).catch(() => { });
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/staff/accounts', { method: 'POST', body: f });
      setMsg('Team login created. Share the password privately.');
      setF({ name: '', email: '', role: f.role, password: '' });
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <div className="list">
      <form className="item form" onSubmit={create}>
        <div className="grid2">
          <label>Name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Email<input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label>Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {TEAM_ROLES.map((k) => <option key={k} value={k}>{ROLE_NAME[k]}</option>)}
          </select></label>
          <label>Temporary password (10+ characters)<input required minLength={10} type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        </div>
        <button className="btn primary">Create login</button>
        {msg && <p className="status">{msg}</p>}
      </form>

      {rows.map((r) => <TeamRow key={r.id} row={r} reload={load} />)}
    </div>
  );
}

function TeamRow({ row, reload }) {
  const [pw, setPw] = useState('');
  const save = (patch) => saveItem(`/staff/accounts/${row.id}`, { name: row.name, email: row.email, role: row.role, password: '', ...patch }, reload);
  return (
    <div className="item row-edit">
      <input defaultValue={row.name} aria-label="Name" onBlur={(e) => e.target.value !== row.name && save({ name: e.target.value })} />
      <input defaultValue={row.email} aria-label="Email" onBlur={(e) => e.target.value !== row.email && save({ email: e.target.value })} />
      <select defaultValue={row.role} aria-label="Role" onChange={(e) => save({ role: e.target.value })}>
        {TEAM_ROLES.map((k) => <option key={k} value={k}>{ROLE_NAME[k]}</option>)}
      </select>
      <div className="row">
        <input type="password" placeholder="New password (10+)" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="New password" />
        <button className="btn" onClick={() => { if (pw) save({ password: pw }); setPw(''); }}>Set password</button>
        <button className="btn" onClick={() => removeItem(`/staff/accounts/${row.id}`, `Delete the login for ${row.name}?`, reload)}>Delete</button>
      </div>
    </div>
  );
}

/* ---------------- Logs and analytics (CP) ---------------- */
function LogsTab() {
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');

  const loadStats = () => api('/staff/analytics').then(setStats).catch((e) => setErr(e.message));
  const loadLogs = (query = '') =>
    api(`/staff/logs?limit=300${query ? `&q=${encodeURIComponent(query)}` : ''}`).then(setLogs).catch((e) => setErr(e.message));

  useEffect(() => {
    loadStats();
    loadLogs();
    const t = setInterval(() => { loadStats(); loadLogs(q); }, 30000);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const maxViews = Math.max(1, ...(stats?.pageViews14d || []).map((d) => d.views));

  return (
    <div className="logs">
      {err && <p className="error">{err}</p>}
      {stats && (
        <>
          <div className="stat-grid">
            <div className="stat"><b>{stats.visitorsToday}</b><span>Visitors today</span></div>
            <div className="stat"><b>{stats.activeNow}</b><span>Signed-in people (last 30 min)</span></div>
            <div className="stat"><b>{stats.failedLogins24h}</b><span>Failed sign-ins (24 h)</span></div>
            <div className="stat"><b>{stats.alerts.length}</b><span>Security alerts</span></div>
          </div>

          <h3 className="sub">Visits, last 14 days</h3>
          <div className="bars">
            {stats.pageViews14d.map((d) => (
              <div className="bar" key={d.day} title={`${d.day}: ${d.views} views, ${d.visitors} visitors`}>
                <i style={{ height: `${(d.views / maxViews) * 100}%` }} />
                <small>{d.day.slice(5)}</small>
              </div>
            ))}
            {stats.pageViews14d.length === 0 && <p className="muted">No visits recorded yet.</p>}
          </div>

          <div className="two-col">
            <div>
              <h3 className="sub">Most opened pages</h3>
              {stats.topPages.map((p) => <p key={p.path}><b>{p.path}</b> · {p.views} views</p>)}
            </div>
            <div>
              <h3 className="sub">Addresses with failed sign-ins (24 h)</h3>
              {stats.suspiciousIps.length === 0 && <p className="muted">None.</p>}
              {stats.suspiciousIps.map((ip) => <p key={ip.ip}><b>{ip.ip}</b> · {ip.attempts} attempts</p>)}
            </div>
          </div>

          <h3 className="sub">Security alerts</h3>
          {stats.alerts.length === 0 && <p className="muted">No alerts.</p>}
          {stats.alerts.map((a, i) => (
            <p className="alert" key={i}><b>{when(a.ts)}</b> · {a.kind} · {a.ip} · {a.detail}</p>
          ))}
        </>
      )}

      <h3 className="sub">Who did what (latest 300)</h3>
      <div className="search">
        <input placeholder="Search by name, email, page, address or action…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" onClick={() => loadLogs(q)}>Search</button>
        <button className="btn" onClick={() => { setQ(''); loadLogs(''); }}>Show all</button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Time</th><th>Who</th><th>Role</th><th>What happened</th><th>Page or target</th><th>Address</th><th>Device</th><th>Result</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td>{when(l.ts)}</td>
                <td>
                  {l.user_name
                    ? `${l.user_name} (${l.user_email})`
                    : l.role?.startsWith('college_')
                      ? 'College login'
                      : `Guest ${l.visitor_id ? l.visitor_id.slice(0, 6) : ''}`}
                </td>
                <td>{ROLE_NAME[l.role] || l.role}</td>
                <td>{ACTION[l.event] || l.event}</td>
                <td>{l.path}{l.target ? ` → ${l.target}` : ''}</td>
                <td>{l.ip}</td>
                <td>{device(l.user_agent)}</td>
                <td>{l.status || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function Dashboard() {
  const { user, ready } = useAuth();
  const allowed = TABS.filter((t) => user && t.roles.includes(user.role));
  const [tab, setTab] = useState(null);
  const current = tab && allowed.find((t) => t.id === tab) ? tab : allowed[0]?.id;

  if (!ready) return null;
  // Signed out: look like any unknown address, so the staff login is not revealed
  if (!user) return <NotFound />;
  if (!allowed.length) return <Navigate to="/" replace />;

  const isCp = user.role === 'cp';
  const views = {
    queries: <QueriesTab isCp={isCp} />, events: <EventsTab />, media: <MediaTab />, sponsors: <SponsorsTab />,
    colleges: <CollegesPanel role={user.role} />,
    members: <MembersTab />, team: <TeamTab />, logs: <LogsTab />
  };

  return (
    <PageShell className="dashboard">
      <section className="page-hero">
        <p className="eyebrow">{ROLE_NAME[user.role]}</p>
        <h1 className="chrome-text">Dashboard</h1>
        <p className="lead">You can see and change only the areas your role allows. Every change is logged.</p>
      </section>
      <div className="subnav wrap">
        {allowed.map((t) => (
          <button key={t.id} className={current === t.id ? 'on' : ''} onClick={() => setTab(t.id)} data-track={`dash:${t.id}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="glass panel">{views[current]}</div>
    </PageShell>
  );
}