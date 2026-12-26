import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { api } from '../lib/api.js';
import { useAuth, canEdit, staffTitle, fullTitle, DEPARTMENTS, DEPARTMENT_NAME, } from '../lib/auth.jsx';
import { CATEGORIES, CATEGORY_ORDER, POINTS, TIERS } from '../eventsData.js';
import { SPONSOR_TIERS } from '../sponsorTiers.js';
import CollegesPanel from '../components/CollegesPanel.jsx';
import StudentRegistrationsPanel from '../components/StudentRegistrationsPanel.jsx';
import GoogleFormsPanel from '../components/GoogleFormsPanel.jsx';
import VhodsPanel from '../components/VhodsPanel.jsx';
import PastChairsPanel from '../components/PastChairsPanel.jsx';
import SecurityWatchPanel from '../components/SecurityWatchPanel.jsx';
import NotFound from './NotFound.jsx';

// Who can open which tab: 'cp' and departments. The server checks the same rules on every request.
// Inside a tab, HOD and Manager logins can change things; Member logins can only view.
const TABS = [
  { id: 'queries', label: 'Contact queries', roles: ['cp', 'events', 'marketing', 'finance'] },
  { id: 'events', label: 'Events & rules', roles: ['cp', 'events'] },
  { id: 'media', label: 'Past sessions: photo & video', roles: ['cp', 'media'] },
  { id: 'sponsors', label: 'Sponsors', roles: ['cp', 'marketing'] },
  { id: 'colleges', label: 'Colleges & contingents', roles: ['cp', 'pr'] },
  { id: 'students', label: 'Student registrations', roles: ['cp', 'pr'] },
  { id: 'forms', label: 'Google Forms', roles: ['cp', 'pr'] },
  { id: 'vhods', label: 'Vice Heads of Department', roles: ['cp'] },
  { id: 'pastcps', label: 'Past chairpersons', roles: ['cp'] },
  { id: 'team', label: 'Team logins', roles: ['cp'] },
  { id: 'devices', label: 'Trusted devices', roles: ['cp'] },
  { id: 'today', label: 'Today’s visits', roles: ['cp'] },
  { id: 'emails', label: 'Emails', roles: ['cp'] },
  { id: 'resets', label: 'Password resets', roles: ['cp'] },
  { id: 'watch', label: 'Security watch', roles: ['cp'] },
  { id: 'ips', label: 'Blocked IPs', roles: ['cp'] },
  { id: 'logs', label: 'Activity & security', roles: ['cp'] }
];

// The side rail of the dashboard: tabs in groups (a tab not listed here would not show, so keep both lists in step)
const TAB_GROUPS = [
  { name: 'Work', ids: ['queries', 'events', 'media', 'sponsors'] },
  { name: 'Colleges', ids: ['colleges', 'students', 'forms'] },
  { name: 'Website', ids: ['vhods', 'pastcps'] },
  { name: 'Insights', ids: ['today', 'emails', 'resets'] },
  { name: 'Security', ids: ['team', 'devices', 'watch', 'ips', 'logs'] }
];

// Names for the "Role" column of the activity log (older entries use the old role names)
const ROLE_NAME = {
  cp: 'Chairperson (CP)', events: 'Events team', marketing: 'Marketing team', finance: 'Finance team',
  media: 'Media team', pr: 'PR team',
  event_hod: 'Events Head of Department', marketing_hod: 'Marketing Head of Department', finance_hod: 'Finance Head of Department',
  college_cl: 'College CL', college_acl: 'College ACL', guest: 'Guest'
};

// Plain-language names for log entries
const ACTION = {
  page_view: 'Opened a page', click: 'Clicked a button or link', request: 'Made a server request',
  login_success: 'Signed in', login_failed: 'Wrong password entered',
  login_blocked: 'Blocked after too many attempts', logout: 'Signed out', exit_site: 'Closed the website (cookies cleared)',
  contact_submit: 'Sent a contact message', student_register: 'A student registered for an event',
  staff_action: 'Team change made'
};

const device = (ua = '') => {
  const os = /iphone|ipad/i.test(ua) ? 'iPhone/iPad' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows' : /mac/i.test(ua) ? 'Mac' : 'Other';
  const kind = /mobile|android|iphone/i.test(ua) ? 'Phone' : /ipad|tablet/i.test(ua) ? 'Tablet' : 'Computer';
  const br = /edg\//i.test(ua) ? 'Edge' : /chrome/i.test(ua) ? 'Chrome' : /firefox/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Browser';
  return `${kind} · ${os} · ${br}`;
};

const when = (ts) => new Date(ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const fmt = (n) => Number(n).toLocaleString('en-IN');
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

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

// Everything inside is greyed out and can't be changed (Member logins)
function ReadOnly({ on, children }) {
  return <fieldset className="dash-fieldset" disabled={on}>{children}</fieldset>;
}

/* ---------------- Contact queries: read, status update, delete (CP) ---------------- */
function QueriesTab({ isCp, readOnly }) {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');
  const load = () => api('/staff/queries').then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const setStatus = async (id, status) => {
    try {
      await api(`/staff/queries/${id}`, { method: 'PATCH', body: { status } });
    } catch (e) {
      window.alert(e.message);
    }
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
          <small>Routed to: {JSON.parse(r.routed_to).map(fullTitle).join(', ')}</small>
          <div className="row">
            <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)} disabled={readOnly} aria-label="Status">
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

/* ---------------- Events & rules: the events on the Events page (CP and Events team) ---------------- */
const STATUS_NAME = { open: 'Open for registration', coming_soon: 'Coming soon', closed: 'Closed' };
const BLANK_EVENT = {
  name: '', cat: 'management', tier: 'Tier 1', kind: '', status: 'open', event_date: '', podium: 3, sort: '',
  hook: '', facts: '', about: '', rules: ''
};
const toForm = (ev) => ({
  name: ev.name, cat: ev.cat, tier: ev.tier, kind: ev.kind, status: ev.status, event_date: ev.event_date,
  podium: ev.podium, sort: ev.sort, hook: ev.hook,
  facts: ev.facts.join('\n'), about: ev.about, rules: ev.rules.join('\n')
});

function EventForm({ ev, readOnly, onSaved, onCancel }) {
  const [f, setF] = useState(ev ? toForm(ev) : BLANK_EVENT);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pts = (POINTS[f.tier] || []).slice(0, Number(f.podium) === 2 ? 2 : 3);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const body = { ...f, facts: lines(f.facts), rules: lines(f.rules), podium: Number(f.podium) };
    try {
      const saved = await api(ev ? `/staff/events/${ev.id}` : '/staff/events', { method: ev ? 'PUT' : 'POST', body });
      setMsg(ev ? 'Saved. The Events page shows the change now.' : `${saved.name} is now on the Events page.`);
      if (!ev) setF(BLANK_EVENT);
      onSaved(saved);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form dash-ev-form" onSubmit={save}>
      <ReadOnly on={readOnly}>
        <div className="grid2">
          <label>Event name<input required minLength={2} maxLength={120} value={f.name} onChange={set('name')} /></label>
          <label>Type (optional, e.g. murder mystery)<input maxLength={60} value={f.kind} onChange={set('kind')} /></label>
          <label>Category
            <select value={f.cat} onChange={set('cat')}>
              {CATEGORY_ORDER.map((k) => <option key={k} value={k}>{CATEGORIES[k].label}</option>)}
            </select>
          </label>
          <label>Tier
            <select value={f.tier} onChange={set('tier')}>
              {TIERS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>Registration
            <select value={f.status} onChange={set('status')}>
              {Object.entries(STATUS_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Places with points
            <select value={f.podium} onChange={set('podium')}>
              <option value={3}>1st, 2nd and 3rd</option>
              <option value={2}>1st and 2nd only</option>
            </select>
          </label>
          <label>Date and time (optional)<input maxLength={60} value={f.event_date} onChange={set('event_date')} placeholder="e.g. 4 January, 11 am" /></label>
          <label>Order in its category (smaller comes first)<input type="number" min={0} value={f.sort} onChange={set('sort')} placeholder="Last" /></label>
        </div>
        <label>Hook: the one line on the event card<input required minLength={5} maxLength={240} value={f.hook} onChange={set('hook')} /></label>
        <label>Quick facts: team size, entry cap, time (one per line)<textarea rows={3} value={f.facts} onChange={set('facts')} /></label>
        <label>How it works<textarea rows={4} maxLength={2000} value={f.about} onChange={set('about')} /></label>
        <label>Rules (one per line)<textarea required rows={7} value={f.rules} onChange={set('rules')} /></label>
        <p className="muted small dash-ev-pts">
          Points for this event: {pts.map((p, i) => `${['1st', '2nd', '3rd'][i]} ${fmt(p)}`).join(' · ')}
          <span> (set by the tier; change tiers and points in eventsData.js)</span>
        </p>
      </ReadOnly>
      {!readOnly && (
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : ev ? 'Save changes' : 'Add to the Events page'}</button>
          {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
          {ev && (
            <button type="button" className="btn" onClick={() => removeItem(`/staff/events/${ev.id}`,
              `Delete "${ev.name}" from the Events page?\n\nCollege registrations for it are removed too. Student sign-ups for it stay in the Student registrations tab.`,
              () => onSaved(null))}>
              Delete event
            </button>
          )}
        </div>
      )}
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

function EventsTab({ readOnly }) {
  const [data, setData] = useState({ events: [], older: [] });
  const [err, setErr] = useState('');
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const load = () => api('/staff/events').then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => {
    const n = {};
    data.events.forEach((e) => { n[e.cat] = (n[e.cat] || 0) + 1; });
    return n;
  }, [data.events]);
  const needle = q.trim().toLowerCase();
  const shown = data.events.filter((e) => (cat === 'all' || e.cat === cat)
    && (!needle || `${e.name} ${e.kind} ${e.hook}`.toLowerCase().includes(needle)));

  return (
    <div className="list">
      <DownloadRegistrations />
      <p className="muted">
        These are the {data.events.length} events on the <Link to="/events" target="_blank" rel="noopener">Events page</Link>.
        {readOnly ? ' You can read them here.' : ' Open one to change its rules, hook or details; the page updates as soon as you save.'}
      </p>
      {err && <p className="error">{err}</p>}

      <div className="dash-ev-bar">
        <div className="dash-chips" role="group" aria-label="Show category">
          <button type="button" className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>All <b>{data.events.length}</b></button>
          {CATEGORY_ORDER.map((k) => (
            <button key={k} type="button" className={`dash-c-${CATEGORIES[k].color}${cat === k ? ' on' : ''}`} onClick={() => setCat(k)}>
              {CATEGORIES[k].label} <b>{counts[k] || 0}</b>
            </button>
          ))}
        </div>
        <input className="dash-ev-search" type="search" placeholder="Search events…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
        {!readOnly && !adding && <button type="button" className="btn primary" onClick={() => setAdding(true)}>+ Add an event</button>}
      </div>

      {adding && (
        <div className="item">
          <h3 className="sub">New event</h3>
          <EventForm onCancel={() => setAdding(false)}
            onSaved={(saved) => { setAdding(false); load(); if (saved) { setCat(saved.cat); setOpenId(saved.id); } }} />
        </div>
      )}

      {shown.length === 0 && <p className="muted">No events match.</p>}
      {shown.map((ev) => (
        <details className="item dash-ev" key={ev.id} open={openId === ev.id}
          onToggle={(e) => { if (e.currentTarget.open) setOpenId(ev.id); else if (openId === ev.id) setOpenId(null); }}>
          <summary>
            <span className="dash-ev-name">{ev.name}</span>
            <span className={`pill dash-c-${CATEGORIES[ev.cat]?.color}`}>{ev.category}</span>
            <span className={`pill dash-tier-${ev.tier.replace(/\s+/g, '').toLowerCase()}`}>{ev.tier}</span>
            <span className={`pill dash-st-${ev.status}`}>{STATUS_NAME[ev.status]}</span>
            <Link className="dash-ev-view" to={`/events?c=${ev.cat}&g=${ev.slug}`} target="_blank" rel="noopener"
              onClick={(e) => e.stopPropagation()}>View</Link>
          </summary>
          {openId === ev.id && (
            <EventForm key={ev.updated_at} ev={ev} readOnly={readOnly}
              onSaved={(saved) => { if (!saved) setOpenId(null); load(); }} />
          )}
        </details>
      ))}

      {data.older.length > 0 && (
        <div className="item">
          <h3 className="sub">Older events (not on the Events page)</h3>
          <p className="muted small">
            These were added before the Events page had its own list. Colleges can still see them in their portal.
            Delete them once they are no longer needed; their college registrations are removed too.
          </p>
          {data.older.map((o) => (
            <div className="row dash-old" key={o.id}>
              <span><b>{o.name}</b> · {o.category} · {STATUS_NAME[o.status] || o.status} · {o.registrations} college registrations</span>
              {!readOnly && (
                <button type="button" className="btn" onClick={() => removeItem(`/staff/events/${o.id}`,
                  `Delete the older event "${o.name}" and its ${o.registrations} college registrations?`, load)}>Delete</button>
              )}
            </div>
          ))}
        </div>
      )}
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

// Big photos are made smaller in the browser before uploading (longest side 2000 px), so the
// Past Sessions page loads fast. Videos and small photos are sent as they are.
const MAX_SIDE = 2000;
async function shrinkPhoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) { bmp.close?.(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise((done) => canvas.toBlob(done, type, 0.85));
    if (!blob || blob.size >= file.size || !/^image\/(jpeg|png|webp)$/.test(blob.type)) return file;
    const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[blob.type];
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + ext, { type: blob.type });
  } catch {
    return file; // the browser could not read it: send the original
  }
}

// "IMG_2034-final.jpg" -> "IMG 2034 final"
const titleFromName = (name) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';
const sizeText = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function MediaTab({ readOnly }) {
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [f, setF] = useState(BLANK_MEDIA);
  const [files, setFiles] = useState([]);
  const [fileKey, setFileKey] = useState(0);
  const [show, setShow] = useState('all');
  const [shrink, setShrink] = useState(true);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(null); // { done, total, name }
  const stop = useRef(false);
  const load = () => api('/staff/media').then(setRows).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const pickFiles = (list) => {
    const ok = [...list].filter((x) => /^(image\/(jpeg|png|webp)|video\/(mp4|webm))$/.test(x.type));
    const skipped = list.length - ok.length;
    setFiles(ok);
    setMsg(skipped ? `${skipped} file${skipped > 1 ? 's were' : ' was'} left out: only JPG, PNG, WEBP, MP4 and WEBM can be uploaded.` : '');
  };

  // Uploads the chosen files one after another, so one bad file never stops the rest
  const upload = async (e) => {
    e.preventDefault();
    if (!files.length) return setMsg('Choose one or more files first.');
    stop.current = false;
    setMsg('');
    const failed = [];
    let done = 0;
    for (let i = 0; i < files.length; i++) {
      if (stop.current) break;
      const original = files[i];
      setProgress({ done: i, total: files.length, name: original.name });
      const isVideo = original.type.startsWith('video/');
      const file = shrink && !isVideo ? await shrinkPhoto(original) : original;
      const title = f.title.trim()
        ? (files.length > 1 ? `${f.title.trim()} ${i + 1}` : f.title.trim())
        : titleFromName(original.name);
      const fd = new FormData();
      fd.append('title', title.slice(0, 120));
      fd.append('kind', isVideo ? 'video' : f.kind === 'video' ? 'photo' : f.kind);
      fd.append('year', f.year);
      fd.append('season', f.season);
      fd.append('featured', String(!isVideo && f.featured));
      fd.append('file', file, file.name);
      try {
        await api('/staff/media', { method: 'POST', form: fd });
        done += 1;
      } catch (err) {
        failed.push(`${original.name} (${String(err.message).replace(/\.$/, '')})`);
      }
    }
    setProgress(null);
    const where = f.season ? ` to Season ${f.season}` : '';
    const stopped = stop.current ? ' Stopped before the end.' : '';
    setMsg(failed.length
      ? `${done} uploaded${where}, ${failed.length} not uploaded: ${failed.join('; ')}.${stopped}`
      : `${done} ${done === 1 ? 'file' : 'files'} uploaded${where}.${stopped}`);
    setFiles([]);
    setFileKey((k) => k + 1); // clears the file box
    setF({ ...BLANK_MEDIA, season: f.season, kind: f.kind, featured: f.featured }); // keep the choices for the next batch
    load();
  };

  const shown = rows.filter((m) =>
    show === 'all' ? true : show === 'featured' ? m.featured : show === '' ? !m.season : String(m.season) === show
  );

  return (
    <div className="list">
      {!readOnly && (
      <form className="item form" onSubmit={upload}>
        <label
          className={`dash-drop${drag ? ' is-over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pickFiles(e.dataTransfer.files); }}
        >
          <b>{files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'} chosen` : 'Drop photos and videos here, or click to choose'}</b>
          <span className="muted small">
            {files.length
              ? `${sizeText(files.reduce((n, x) => n + x.size, 0))} in total. Click to choose again.`
              : 'Choose as many as you like (JPG, PNG, WEBP, MP4 or WEBM, up to 100 MB each).'}
          </span>
          <input key={fileKey} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            onChange={(e) => pickFiles(e.target.files)} />
        </label>
        <label>Title (optional)
          <input value={f.title} maxLength={110} onChange={(e) => setF({ ...f, title: e.target.value })}
            placeholder={files.length > 1 ? 'Empty = use each file name. With a title, each file gets it plus a number.' : 'Empty = use the file name'} />
        </label>
        <div className="grid2">
          <label>Season
            <SeasonSelect value={f.season} onChange={(v) => setF({ ...f, season: v })} />
          </label>
          <label>Type (videos are always saved as videos)
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="photo">Photo</option><option value="winner">Winner photo</option><option value="video">Memory video</option>
            </select>
          </label>
          <label>Year (optional)<input maxLength={4} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 26 }}>
            <input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} style={{ width: 'auto' }} />
            Show in Highlights (photos only)
          </label>
        </div>
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" checked={shrink} onChange={(e) => setShrink(e.target.checked)} style={{ width: 'auto' }} />
          Make big photos smaller before uploading, so the page loads fast (recommended)
        </label>
        {progress ? (
          <div className="dash-progress" role="status">
            <div className="dash-progress-bar"><i style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
            <span className="small">Uploading {progress.done + 1} of {progress.total}: {progress.name}</span>
            <button type="button" className="btn" onClick={() => { stop.current = true; }}>Stop after this one</button>
          </div>
        ) : (
          <button className="btn primary" disabled={!files.length}>
            {files.length > 1 ? `Upload ${files.length} files` : 'Upload'}
          </button>
        )}
        {msg && <p className="status">{msg}</p>}
      </form>
      )}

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

      <ReadOnly on={readOnly}>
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
            {!readOnly && <button className="btn" onClick={() => removeItem(`/staff/media/${m.id}`, `Delete "${m.title}"? The file is removed too.`, load)}>Delete</button>}
          </div>
        </div>
      ))}
      </ReadOnly>
    </div>
  );
}

/* ---------------- Sponsors: create, edit, delete (CP and Marketing) ---------------- */
// Tiers: Title Sponsor, Education, Media, Entertainment (sponsorTiers.js, shared with the Sponsors page)

function SponsorsTab({ readOnly }) {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ tier: SPONSOR_TIERS[0], name: '' });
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
      {!readOnly && (
        <form className="item form" onSubmit={add}>
          <div className="grid2">
            <label>Tier
              <select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}>
                {SPONSOR_TIERS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>Company name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          </div>
          <button className="btn primary">Add sponsor</button>
          {msg && <p className="status">{msg}</p>}
        </form>
      )}

      <ReadOnly on={readOnly}>
        {rows.length === 0 && <p className="muted">No sponsors yet.</p>}
        {rows.map((s) => (
          <div className="item row-edit" key={s.id}>
            <select defaultValue={s.tier} aria-label="Tier"
              onChange={(e) => saveItem(`/staff/sponsors/${s.id}`, { tier: e.target.value, name: s.name }, load)}>
              {(SPONSOR_TIERS.includes(s.tier) ? SPONSOR_TIERS : [s.tier, ...SPONSOR_TIERS]).map((t) => <option key={t}>{t}</option>)}
            </select>
            <input defaultValue={s.name} aria-label="Company name"
              onBlur={(e) => e.target.value !== s.name && saveItem(`/staff/sponsors/${s.id}`, { tier: s.tier, name: e.target.value }, load)} />
            {!readOnly && <button className="btn" onClick={() => removeItem(`/staff/sponsors/${s.id}`, `Remove ${s.name} from sponsors?`, load)}>Delete</button>}
          </div>
        ))}
      </ReadOnly>
    </div>
  );
}

/* ---------------- Team logins (CP): a department for each login ---------------- */
// Every login is that department's HOD: it can view and change its department's tabs.
const BLANK_LOGIN = { name: '', email: '', role: 'events', password: '' };

function DeptSelect({ value, onChange }) {
  return (
    <select value={value} onChange={onChange} aria-label="Department">
      {DEPARTMENTS.map((d) => <option key={d} value={d}>{DEPARTMENT_NAME[d]}</option>)}
    </select>
  );
}
function TeamTab() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(BLANK_LOGIN);
  const [msg, setMsg] = useState('');
  const load = () => api('/staff/accounts').then(setRows).catch(() => { });
  useEffect(() => { load(); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const create = async (e) => {
    e.preventDefault();
    try {
      await api('/staff/accounts', { method: 'POST', body: f });
      setMsg(`Login created for ${f.name} (${staffTitle(f)}). Share the password privately.`);
      setF({ ...BLANK_LOGIN, role: f.role });
      load();
    } catch (err) {
      setMsg(err.message);
    }
  };

  return (
    <div className="list">
      <form className="item form" onSubmit={create}>
        <div className="grid2">
          <label>Name<input required value={f.name} onChange={set('name')} /></label>
          <label>Email<input required type="email" value={f.email} onChange={set('email')} /></label>
          <label>Department<DeptSelect value={f.role} onChange={set('role')} /></label>
          <label>Temporary password (10+ characters)<PasswordInput label="Temporary password" autoComplete="new-password" required minLength={10} value={f.password} onChange={set('password')} /></label>
        </div>
        <button className="btn primary">Create login</button>
        {msg && <p className="status">{msg}</p>}
      </form>

      {rows.map((r) => (r.role === 'cp'
        ? (
          <div className="item dash-login" key={r.id}>
            <span className="dash-member-fixed">Chairperson (CP)</span>
            <span>{r.name}</span><span>{r.email}</span>
            <span className="muted small">
              Set in the server settings · Two-factor {r.totp_enabled ? 'on' : 'not set up yet'}
            </span>
          </div>
        )
        : <TeamRow key={r.id} row={r} reload={load} />))}
    </div>
  );
}

function TeamRow({ row, reload }) {
  const [pw, setPw] = useState('');
  const save = (patch) => saveItem(`/staff/accounts/${row.id}`,
    { name: row.name, email: row.email, role: row.role, password: '', ...patch }, reload);
  return (
    <div className="item dash-login">
      <input defaultValue={row.name} aria-label="Name" onBlur={(e) => e.target.value !== row.name && save({ name: e.target.value })} />
      <input defaultValue={row.email} aria-label="Email" onBlur={(e) => e.target.value !== row.email && save({ email: e.target.value })} />
      <DeptSelect value={DEPARTMENTS.includes(row.role) ? row.role : 'events'} onChange={(e) => save({ role: e.target.value })} />
      <div className="row">
        <PasswordInput label="New password" autoComplete="new-password" placeholder="New password (10+)" value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="btn" onClick={() => { if (pw) save({ password: pw }); setPw(''); }}>Set password</button>
        <button className="btn" onClick={() => removeItem(`/staff/accounts/${row.id}`, `Delete the login for ${row.name}?`, reload)}>Delete</button>
      </div>
      <div className="row">
        <span className="muted small">Two-factor: {row.totp_enabled ? 'on' : 'not set up yet (asked at the next sign-in)'}</span>
        {row.totp_enabled && <button className="btn" onClick={reset2fa}>Reset two-factor</button>}
      </div>
    </div>
  );

  async function reset2fa() {
    if (!window.confirm(`Reset two-factor for ${row.name}?\n\nUse this when they lose or change their phone. They are signed out now and set up Google Authenticator again at their next sign-in.`)) return;
    try {
      await api(`/staff/accounts/${row.id}/reset-2fa`, { method: 'POST' });
      reload();
    } catch (e) {
      window.alert(e.message);
    }
  }
}

/* ---------------- Trusted devices (CP): browsers that may open the Core login and the dashboard ---------------- */
// Server side: server/src/staffSecurity.js. A link works once, for 15 minutes; opening it trusts that browser.
const browserName = (ua) => {
  const s = String(ua || '');
  const os = /iPhone|iPad/.test(s) ? 'iPhone / iPad' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows'
    : /Mac OS X/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : '';
  const br = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Chrome\//.test(s) ? 'Chrome'
    : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' on ') || 'Unknown browser';
};

function DevicesTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [label, setLabel] = useState('');
  const [made, setMade] = useState(null); // { label, url, expiresAt }
  const [copied, setCopied] = useState(false);
  const load = () => api('/staff/devices').then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const makeLink = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/staff/devices/links', { method: 'POST', body: { label } });
      setMade({ label, ...r });
      setCopied(false);
      setLabel('');
      load();
    } catch (x) {
      setErr(x.message);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(made.url);
      setCopied(true);
    } catch {
      /* the link is on screen */
    }
  };
  const remove = async (dev) => {
    const mine = d.current === dev.id;
    const warn = mine
      ? `Remove THIS browser (${dev.label})?\n\nYou will lose access to the dashboard here straight away.`
      : `Remove "${dev.label}"?\n\nThat browser can no longer open the Core login or the dashboard, even if someone is signed in there now.`;
    if (!window.confirm(warn)) return;
    try {
      await api(`/staff/devices/${dev.id}`, { method: 'DELETE' });
      if (mine) window.location.assign('/');
      else load();
    } catch (x) {
      window.alert(x.message);
    }
  };
  const cancel = async (l) => {
    try {
      await api(`/staff/devices/links/${l.id}`, { method: 'DELETE' });
      load();
    } catch (x) {
      window.alert(x.message);
    }
  };

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading trusted devices…</p>;
  return (
    <div className="logs">
      {err && <p className="error">{err}</p>}
      <p className="muted">
        {d.devices.length
          ? <>Only these browsers can open the Core login and the dashboard. Every other browser gets &ldquo;404 Not Found&rdquo;, even with the right password.</>
          : <>The lock is <b>off</b>: no browser is trusted yet, so any browser can open the Core login. Make a link below and open it on your own device first; the lock turns on then.</>}
      </p>

      <h3 className="sub">Add a device</h3>
      <form className="search" onSubmit={makeLink}>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name of the device, e.g. Riya's phone" maxLength={80} required aria-label="Name of the device" />
        <button className="btn primary">Make a link</button>
      </form>
      {made && (
        <div className="item">
          <p>
            Link for <b>{made.label}</b>. Open it on that device within {d.linkMinutes} minutes (until {when(made.expiresAt)}). It works once.
            Send it privately, never in a group.
          </p>
          <p><code style={{ wordBreak: 'break-all' }}>{made.url}</code></p>
          <button type="button" className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      )}

      <h3 className="sub">Trusted devices ({d.devices.length})</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Device</th><th>Browser</th><th>Added</th><th>Last used</th><th>Last IP</th><th /></tr></thead>
          <tbody>
            {d.devices.map((dev) => (
              <tr key={dev.id}>
                <td><b>{dev.label}</b>{d.current === dev.id && <span className="muted"> (this browser)</span>}</td>
                <td>{browserName(dev.user_agent)}</td>
                <td>{when(dev.created_at)}{dev.added_by ? ` · by ${dev.added_by}` : ' · on the server'}</td>
                <td>{dev.last_seen ? when(dev.last_seen) : '–'}</td>
                <td>{dev.last_ip || '–'}</td>
                <td><button type="button" className="btn" onClick={() => remove(dev)} disabled={d.devices.length === 1} title={d.devices.length === 1 ? 'The last device cannot be removed. Add another first.' : ''}>Remove</button></td>
              </tr>
            ))}
            {d.devices.length === 0 && <tr><td colSpan={6} className="muted">No trusted devices yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {d.links.length > 0 && (
        <>
          <h3 className="sub">Links not opened yet</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>For</th><th>Made</th><th>Works until</th><th /></tr></thead>
              <tbody>
                {d.links.map((l) => (
                  <tr key={l.id}>
                    <td>{l.label}</td>
                    <td>{when(l.created_at)}{l.added_by ? ` · by ${l.added_by}` : ''}</td>
                    <td>{when(l.expires_at)}</td>
                    <td><button type="button" className="btn" onClick={() => cancel(l)}>Cancel</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="muted small">
        Locked out of every device? On the server, in the server folder, run
        {' '}<code>node src/scripts/newDeviceLink.js &quot;My laptop&quot;</code> and open the link it prints.
      </p>
    </div>
  );
}

/* ---------------- Emails (CP): how many were sent and for what, and a switch for each kind ---------------- */
const EMAIL_STATUS = { sent: 'Sent', failed: 'Failed', off: 'Not sent (switched off)', not_set_up: 'Not sent (email not set up)' };

function EmailsTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [type, setType] = useState('');
  const load = () => api('/staff/emails').then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const flip = async (t) => {
    const next = !t.on;
    if (!next && !window.confirm(`Stop sending "${t.label}"?\n\nOther kinds of email keep going. You can switch it back on any time.`)) return;
    try {
      await api('/staff/emails/types', { method: 'PUT', body: { type: t.type, on: next } });
      load();
    } catch (e) {
      window.alert(e.message);
    }
  };

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading emails…</p>;
  const label = Object.fromEntries(d.types.map((t) => [t.type, t.label]));
  const totalSent = d.types.reduce((n, t) => n + t.sent, 0);
  const totalFailed = d.types.reduce((n, t) => n + t.failed, 0);
  const maxDay = Math.max(1, ...d.byDay.map((x) => x.n));
  const rows = type ? d.recent.filter((r) => r.type === type) : d.recent;

  return (
    <div className="logs">
      {err && <p className="error">{err}</p>}
      {!d.enabled && (
        <p className="alert">Email is not set up on the server (SMTP_HOST, SMTP_USER and SMTP_PASS in server/.env), so nothing is being sent. The list below still shows what would have gone out.</p>
      )}
      <div className="stat-grid">
        <div className="stat"><b>{fmt(totalSent)}</b><span>Emails sent</span></div>
        <div className="stat"><b>{fmt(totalFailed)}</b><span>Failed</span></div>
        <div className="stat"><b>{d.types.filter((t) => !t.on).length}</b><span>Kinds switched off</span></div>
        <div className="stat"><b className="small">{d.alertEmail}</b><span>Queries and security alerts go to</span></div>
      </div>

      <h3 className="sub">Each kind of email</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Email</th><th>Sent</th><th>Failed</th><th>Not sent</th><th>On / off</th></tr></thead>
          <tbody>
            {d.types.map((t) => (
              <tr key={t.type}>
                <td>{t.label}</td>
                <td>{fmt(t.sent)}</td>
                <td>{fmt(t.failed)}</td>
                <td>{fmt(t.off + t.not_set_up)}</td>
                <td>
                  <button type="button" className={`sx-switch sx-switch-sm${t.on ? ' is-on' : ''}`} onClick={() => flip(t)} aria-pressed={t.on}>
                    <span className="sx-knob" aria-hidden="true" />{t.on ? 'On' : 'Off'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="sub">Sent, last 14 days</h3>
      <div className="bars">
        {d.byDay.map((x) => (
          <div className="bar" key={x.day} title={`${x.day}: ${x.n} sent`}>
            <i style={{ height: `${(x.n / maxDay) * 100}%` }} />
            <small>{x.day.slice(5)}</small>
          </div>
        ))}
        {d.byDay.length === 0 && <p className="muted">No emails sent in the last 14 days.</p>}
      </div>

      <h3 className="sub">Latest emails (200)</h3>
      <div className="search">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Show one kind" style={{ maxWidth: 360 }}>
          <option value="">Every kind</option>
          {d.types.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
        </select>
        <button className="btn" onClick={load}>Refresh</button>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>For what</th><th>To</th><th>Subject</th><th>Result</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{when(r.created_at)}</td>
                <td>{label[r.type] || r.tag}</td>
                <td>{r.recipient}</td>
                <td>{r.subject}</td>
                <td>{EMAIL_STATUS[r.status] || r.status}{r.error ? ` · ${r.error}` : ''}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="muted">No emails yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Password resets (CP): CL / ACL "Forgot password" requests and how each ended ---------------- */
const RESET_RESULT = {
  done: 'Password changed',
  pending: 'Code sent, not used yet',
  expired: 'Code expired unused',
  locked: 'Cancelled: 5 wrong codes',
  replaced: 'A newer code was asked for',
  no_account: 'Email not registered'
};

function ResetsTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [show, setShow] = useState('');
  const load = () => api('/staff/password-resets').then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading password resets…</p>;
  const t = (k) => d.totals[k] || 0;
  const asked = Object.values(d.totals).reduce((n, x) => n + x, 0);
  const forAccounts = asked - t('no_account');
  const maxDay = Math.max(1, ...d.byDay.map((x) => x.asked));
  const rows = show ? d.recent.filter((r) => r.result === show) : d.recent;

  return (
    <div className="logs">
      {err && <p className="error">{err}</p>}
      {!d.emailOn && (
        <p className="alert">The reset code email is not being sent (email is not set up, or &ldquo;Forgot password code&rdquo; is switched off in the Emails tab), so nobody can reset their password right now.</p>
      )}
      <div className="stat-grid">
        <div className="stat"><b>{fmt(asked)}</b><span>Codes asked for</span></div>
        <div className="stat"><b>{fmt(t('done'))}</b><span>Passwords changed</span></div>
        <div className="stat"><b>{forAccounts ? `${Math.round((t('done') / forAccounts) * 100)}%` : '–'}</b><span>Of registered emails, finished</span></div>
        <div className="stat"><b>{fmt(t('locked'))}</b><span>Cancelled after 5 wrong codes</span></div>
        <div className="stat"><b>{fmt(t('no_account'))}</b><span>Asked for an email that is not registered</span></div>
      </div>

      <h3 className="sub">How each request ended</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Result</th><th>Requests</th></tr></thead>
          <tbody>
            {Object.entries(RESET_RESULT).map(([k, label]) => (
              <tr key={k}><td>{label}</td><td>{fmt(t(k))}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="sub">Codes asked for, last 14 days</h3>
      <div className="bars">
        {d.byDay.map((x) => (
          <div className="bar" key={x.day} title={`${x.day}: ${x.asked} asked, ${x.done} changed`}>
            <i style={{ height: `${(x.asked / maxDay) * 100}%` }} />
            <small>{x.day.slice(5)}</small>
          </div>
        ))}
        {d.byDay.length === 0 && <p className="muted">No password resets in the last 14 days.</p>}
      </div>

      <h3 className="sub">Latest requests (200)</h3>
      <div className="search">
        <select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show one result" style={{ maxWidth: 320 }}>
          <option value="">Every result</option>
          {Object.entries(RESET_RESULT).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <button className="btn" onClick={load}>Refresh</button>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Email</th><th>Who</th><th>College</th><th>Wrong codes</th><th>Result</th><th>IP</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{when(r.created_at)}</td>
                <td>{r.email}</td>
                <td>{r.name ? `${r.name} (${String(r.role).toUpperCase()})` : '–'}</td>
                <td>{r.college ? `${r.college}${r.cc_code ? ` · ${r.cc_code}` : ''}` : '–'}</td>
                <td>{r.attempts}</td>
                <td>{RESET_RESULT[r.result] || r.result}{r.used_at ? ` · ${when(r.used_at)}` : ''}</td>
                <td>{r.ip || '–'}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="muted">No password resets yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Today's visits (CP): 12 am to 12 am India time, back to zero every midnight ---------------- */
const IST = { timeZone: 'Asia/Kolkata' };
const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

function TodayTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(Date.now());

  const load = () => api('/staff/today').then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    const t = setInterval(load, 60 * 1000); // fresh numbers every minute
    const c = setInterval(() => setTick(Date.now()), 1000);
    return () => { clearInterval(t); clearInterval(c); };
  }, []);
  // Past midnight while the page is open: load the new day straight away
  useEffect(() => { if (d && tick >= d.end) load(); }, [tick, d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading today&rsquo;s visits…</p>;

  const left = Math.max(0, d.end - tick);
  const resetIn = `${Math.floor(left / 3600000)} h ${Math.floor((left % 3600000) / 60000)} min`;
  const day = new Date(d.start + 1).toLocaleDateString('en-IN', { ...IST, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const diff = d.today.views - d.yesterdaySoFar.views;
  const maxHour = Math.max(1, ...d.byHour.map((h) => h.views));
  const nowHour = Math.floor((tick - d.start) / 3600000);

  return (
    <div className="logs">
      {err && <p className="error">{err}</p>}
      <p className="muted">
        <b>{day}</b> · counted from 12:00 am to 12:00 am India time. The count goes back to zero at midnight, in {resetIn}.
      </p>

      <div className="stat-grid">
        <div className="stat"><b>{fmt(d.today.views)}</b><span>Times the website was opened today (pages opened)</span></div>
        <div className="stat"><b>{fmt(d.today.visitors)}</b><span>Different visitors today</span></div>
        <div className="stat">
          <b>{diff >= 0 ? '+' : '−'}{fmt(Math.abs(diff))}</b>
          <span>vs yesterday by this time ({fmt(d.yesterdaySoFar.views)})</span>
        </div>
        <div className="stat"><b>{fmt(d.yesterday.views)}</b><span>Yesterday, whole day ({fmt(d.yesterday.visitors)} visitors)</span></div>
      </div>

      <div className="stat-grid">
        <div className="stat"><b>{fmt(d.signups.students)}</b><span>Student registrations today</span></div>
        <div className="stat"><b>{fmt(d.signups.colleges)}</b><span>CL / ACL registrations today</span></div>
        <div className="stat"><b>{fmt(d.signups.queries)}</b><span>Contact queries today</span></div>
      </div>

      <h3 className="sub">Hour by hour (India time)</h3>
      <div className="bars">
        {d.byHour.map((h) => (
          <div className={`bar${h.hour > nowHour ? ' is-future' : ''}`} key={h.hour}
            title={`${hourLabel(h.hour)} to ${hourLabel((h.hour + 1) % 24)}: ${h.views} pages opened, ${h.visitors} visitors`}>
            <i style={{ height: `${(h.views / maxHour) * 100}%` }} />
            <small>{h.hour % 3 === 0 ? hourLabel(h.hour) : ''}</small>
          </div>
        ))}
      </div>

      <h3 className="sub">Most opened pages today</h3>
      {d.pages.length === 0 && <p className="muted">No visits yet today.</p>}
      {d.pages.map((p) => <p key={p.path}><b>{p.path}</b> · {fmt(p.views)} {p.views === 1 ? 'time' : 'times'}</p>)}
      <p className="muted small">Updates every minute. Last updated {new Date(d.now).toLocaleTimeString('en-IN', { ...IST, timeStyle: 'short' })}.</p>
    </div>
  );
}

/* ---------------- Blocked IPs (CP): suspicious addresses, block and unblock ---------------- */
function IpBlockTab() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [f, setF] = useState({ ip: '', reason: '' });
  const load = () => api('/staff/ip-blocks').then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const block = async (ip, reason) => {
    if (!window.confirm(`Block ${ip}?\n\nThis address will not be able to open the website or use any of its forms until you unblock it.`)) return false;
    try {
      await api('/staff/ip-blocks', { method: 'POST', body: { ip, reason } });
      setMsg(`${ip} is blocked.`);
      load();
      return true;
    } catch (e) {
      setMsg(e.message);
      return false;
    }
  };

  const unblock = async (ip) => {
    if (!window.confirm(`Unblock ${ip}? It can open the website again.`)) return;
    try {
      await api(`/staff/ip-blocks/${encodeURIComponent(ip)}`, { method: 'DELETE' });
      setMsg(`${ip} is unblocked.`);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (await block(f.ip.trim(), f.reason.trim())) setF({ ip: '', reason: '' });
  };

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading…</p>;

  return (
    <div className="logs">
      <p className="muted">
        A blocked IP address can&rsquo;t open any page of the website or send any form, until you unblock it here.
        Your own address right now is <b>{d.yourIp}</b>, which can&rsquo;t be blocked. Note: many people can share one
        address (a college Wi-Fi or a mobile network), so block only addresses you are sure about.
      </p>

      <form className="item form" onSubmit={add}>
        <div className="grid2">
          <label>IP address<input required value={f.ip} onChange={(e) => setF({ ...f, ip: e.target.value })} placeholder="e.g. 203.0.113.7" maxLength={45} /></label>
          <label>Reason (optional)<input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. many wrong passwords" maxLength={200} /></label>
        </div>
        <button className="btn primary">Block this IP</button>
        {msg && <p className="status">{msg}</p>}
      </form>

      <h3 className="sub">Blocked ({d.blocked.length})</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>IP address</th><th>Reason</th><th>Blocked by</th><th>Blocked on</th><th>Tries since</th><th>Last try</th><th /></tr></thead>
          <tbody>
            {d.blocked.map((b) => (
              <tr key={b.ip}>
                <td><b>{b.ip}</b></td>
                <td>{b.reason || '—'}</td>
                <td>{b.blocked_by || '—'}</td>
                <td>{when(b.created_at)}</td>
                <td>{fmt(b.hits)}</td>
                <td>{b.last_seen ? when(b.last_seen) : '—'}</td>
                <td><button type="button" className="btn" onClick={() => unblock(b.ip)}>Unblock</button></td>
              </tr>
            ))}
            {d.blocked.length === 0 && <tr><td colSpan={7} className="muted">No IP address is blocked.</td></tr>}
          </tbody>
        </table>
      </div>

      <h3 className="sub">Suspicious addresses (last 7 days)</h3>
      <p className="muted small">Wrong passwords, security alerts (lockouts, too many requests) and more than 500 requests in a day.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>IP address</th><th>Wrong sign-ins</th><th>Security alerts</th><th>Requests (24 h)</th><th>Last seen</th><th /></tr></thead>
          <tbody>
            {d.suspicious.map((s) => (
              <tr key={s.ip}>
                <td><b>{s.ip}</b>{s.ip === d.yourIp && <span className="muted small"> (you)</span>}</td>
                <td>{fmt(s.failed_logins)}</td>
                <td>{fmt(s.alerts)}{s.last_alert ? <span className="muted small"> · {s.last_alert}</span> : null}</td>
                <td>{fmt(s.requests_24h)}</td>
                <td>{s.last ? when(s.last) : '—'}</td>
                <td>
                  {s.blocked ? <span className="pill">Blocked</span> : s.ip === d.yourIp ? null : (
                    <button type="button" className="btn" onClick={() => block(s.ip,
                      [s.failed_logins && `${s.failed_logins} wrong sign-ins`, s.alerts && `${s.alerts} security alerts`, s.requests_24h && `${s.requests_24h} requests in a day`]
                        .filter(Boolean).join(', '))}>
                      Block
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {d.suspicious.length === 0 && <tr><td colSpan={6} className="muted">Nothing suspicious in the last 7 days.</td></tr>}
          </tbody>
        </table>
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
  const readOnly = !canEdit(user);
  const views = {
    queries: <QueriesTab isCp={isCp} readOnly={readOnly} />,
    events: <EventsTab readOnly={readOnly} />,
    media: <MediaTab readOnly={readOnly} />,
    sponsors: <SponsorsTab readOnly={readOnly} />,
    colleges: <CollegesPanel role={user.role} readOnly={readOnly} />,
    students: <StudentRegistrationsPanel readOnly={readOnly} />,
    forms: <GoogleFormsPanel readOnly={readOnly} />,
    vhods: <VhodsPanel />,
    pastcps: <PastChairsPanel />,
    team: <TeamTab />, devices: <DevicesTab />, today: <TodayTab />, emails: <EmailsTab />, resets: <ResetsTab />, watch: <SecurityWatchPanel />, ips: <IpBlockTab />, logs: <LogsTab />
  };

  const groups = TAB_GROUPS.map((g) => ({ ...g, tabs: allowed.filter((t) => g.ids.includes(t.id)) })).filter((g) => g.tabs.length);
  const open = allowed.find((t) => t.id === current);
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <PageShell className="dashboard dx">
      <header className="dx-top">
        <div>
          <p className="dx-hi">Hi {user.name || staffTitle(user)}</p>
          <h1 className="dx-title">Dashboard</h1>
        </div>
        <dl className="dx-meta">
          <div><dt>Signed in as</dt><dd>{staffTitle(user)}</dd></div>
          <div><dt>Today</dt><dd>{today}</dd></div>
        </dl>
      </header>

      <div className="dx-body">
        <nav className="dx-rail" aria-label="Dashboard sections">
          {groups.map((g) => (
            <div className="dx-group" key={g.name}>
              <p className="dx-group-name">{g.name}</p>
              {g.tabs.map((t) => (
                <button key={t.id} type="button" className={`dx-tab${current === t.id ? ' on' : ''}`}
                  aria-current={current === t.id ? 'page' : undefined} onClick={() => setTab(t.id)} data-track={`dash:${t.id}`}>
                  {t.label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <section className="dx-main" aria-label={open?.label}>
          <div className="dx-main-head">
            <p className="dx-crumb">{groups.find((g) => g.ids.includes(current))?.name}</p>
            <h2 className="dx-main-title">{open?.label}</h2>
          </div>
          {readOnly && (
            <p className="dash-ro-note" role="note">
              You&rsquo;re signed in as a <b>Member</b>: you can view everything here, but only your Head of Department or Manager can make changes.
            </p>
          )}
          <div className="glass panel dx-panel" key={current}>{views[current]}</div>
          <p className="dx-foot">Every change you make here is logged.</p>
        </section>
      </div>
    </PageShell>
  );
}