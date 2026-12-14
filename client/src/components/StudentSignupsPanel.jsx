// client/src/components/StudentSignupsPanel.jsx
// Staff dashboard tab "Student registrations" for the CP and the PR HOD.
// Lists the students who registered themselves on the Events page and works like a spreadsheet:
//   click a cell to change it (Enter or click away saves, Esc cancels, Tab saves and moves right),
//   change Event or Status from the drop-down, click a column title to sort,
//   search and filter, download exactly what you see as Excel, delete a row,
//   and open or close student registrations for the whole site.
// The server checks the same CP / PR rule on every request (server/src/routes/students.js).
//
// In Dashboard.jsx:  <StudentSignupsPanel />  (tab shown to 'cp' and 'pr')

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import StudentDocs from './StudentDocs.jsx';

const BASE = '/staff/students';
const STATUS = { new: 'New', confirmed: 'Confirmed', cancelled: 'Cancelled' };
const CAT_CLASS = { Management: 'blue', Cultural: 'pink', Sports: 'green', 'E-sports': 'red', 'E-Sports': 'red' };
const SESSION_ENDED = 'Your staff session ended. Sign in again to see student registrations.';
const errText = (err) => (err.status === 401 ? SESSION_ENDED : err.message);

// Columns, left to right. "edit" = typed into; "select" = picked from a list.
const COLS = [
  { key: 'full_name', label: 'Student name', sort: 'name', edit: 'text', width: 180 },
  { key: 'college', label: 'College', sort: 'college', edit: 'text', width: 220 },
  { key: 'age', label: 'Age', sort: 'age', edit: 'number', width: 64 },
  { key: 'email', label: 'Email', sort: 'email', edit: 'email', width: 220 },
  { key: 'phone', label: 'Mobile', sort: 'phone', edit: 'tel', width: 120 },
  { key: 'event', label: 'Event', sort: 'event', select: 'event', width: 200 },
  { key: 'status', label: 'Status', sort: 'status', select: 'status', width: 120 },
  { key: 'created_at', label: 'Registered', sort: 'created', width: 150 },
  { key: 'notes', label: 'Notes', edit: 'text', width: 200 }
];
const TYPED = COLS.filter((c) => c.edit).map((c) => c.key);

const when = (v) => new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function query(f, extra = {}) {
  const qs = new URLSearchParams();
  Object.entries({ ...f, ...extra }).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) qs.set(k, String(v)); });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

/* The box you type in. It opens with the current value selected, like a spreadsheet cell. */
function Editor({ col, initial, onSave, onCancel }) {
  const [draft, setDraft] = useState(initial);
  const closed = useRef(false); // stops Enter and the blur that follows it from saving twice

  const finish = (move) => {
    if (closed.current) return;
    closed.current = true;
    if (draft.trim() === initial) onCancel(move);
    else onSave(draft, move);
  };

  return (
    <input
      autoFocus
      type={col.edit}
      value={draft}
      aria-label={col.label}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(0)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(0); }
        else if (e.key === 'Escape') { e.preventDefault(); closed.current = true; onCancel(0); }
        else if (e.key === 'Tab') { e.preventDefault(); finish(e.shiftKey ? -1 : 1); }
      }}
    />
  );
}

/* One typed cell. Shows the value; click it (or press Enter on it) to change it. */
function Cell({ row, col, editing, onStart, onSave, onCancel, readOnly }) {
  const value = String(row[col.key] ?? '');
  if (readOnly) return <td className="sx-cell">{value}</td>;
  if (editing) {
    return <td className="sx-cell is-editing"><Editor col={col} initial={value} onSave={onSave} onCancel={onCancel} /></td>;
  }
  return (
    <td className="sx-cell" tabIndex={0} onClick={onStart} title="Click to change"
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); onStart(); } }}>
      {value || <span className="sx-empty">add</span>}
    </td>
  );
}

// readOnly: Member logins can look, filter and download, but not change or delete anything
export default function StudentSignupsPanel({ readOnly = false }) {
  const [f, setF] = useState({ q: '', category: '', event: '', status: '' });
  const [sort, setSort] = useState({ sort: 'created', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // { id, key }
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api(`${BASE}${query(f, { ...sort, page })}`);
      setData(d);
      if (d.page !== page) setPage(d.page);
    } catch (err) {
      setMsg(errText(err));
    }
  }, [f, sort, page]);

  useEffect(() => { load(); }, [load]);

  // Search waits until typing stops
  useEffect(() => {
    const t = setTimeout(() => { setF((old) => (old.q === q ? old : { ...old, q })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const filter = (k) => (e) => {
    const v = e.target.value;
    setF((old) => ({ ...old, [k]: v, ...(k === 'category' ? { event: '' } : {}) }));
    setPage(1);
  };

  const sortBy = (key) => {
    setSort((s) => (s.sort === key ? { sort: key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { sort: key, dir: key === 'created' ? 'desc' : 'asc' }));
  };

  const replaceRow = (row) => setData((d) => ({ ...d, rows: d.rows.map((r) => (r.id === row.id ? row : r)) }));

  const save = async (row, key, value, move = 0) => {
    const body = key === 'event' ? { event: value } : { [key]: value };
    try {
      const updated = await api(`${BASE}/${row.id}`, { method: 'PATCH', body });
      replaceRow(updated);
      setMsg(`Saved ${updated.full_name}.`);
      if (key === 'status' || key === 'event') load(); // counts at the top change
    } catch (err) {
      setMsg(errText(err));
    }
    step(row, key, move);
  };

  // Tab / Shift+Tab: open the next typed cell in the same row
  const step = (row, key, move) => {
    if (!move) { setEditing(null); return; }
    const i = TYPED.indexOf(key) + move;
    setEditing(i >= 0 && i < TYPED.length ? { id: row.id, key: TYPED[i] } : null);
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete ${row.full_name}'s registration for ${row.event_name}? This can't be undone.`)) return;
    try {
      await api(`${BASE}/${row.id}`, { method: 'DELETE' });
      setMsg(`Deleted ${row.full_name}'s registration.`);
      load();
    } catch (err) {
      setMsg(errText(err));
    }
  };

  const toggleOpen = async () => {
    const next = !data.open;
    if (!next && !window.confirm('Close registrations on the Events page? The “Sign in to register” buttons go away.\n\nTo stop CL / ACL as well, turn off event registrations in the Colleges & contingents tab.')) return;
    try {
      const d = await api(`${BASE}/open`, { method: 'PUT', body: { open: next } });
      setData((old) => ({ ...old, open: d.open }));
      setMsg(d.open ? 'The Events page shows registrations as open.' : 'The Events page shows registrations as closed.');
    } catch (err) {
      setMsg(errText(err));
    }
  };

  // One category on its own (e.g. only Cultural): its events show "closed" on the Events page and in the college portal
  const toggleCategory = async (category) => {
    const next = !(data.categoryOpen?.[category] !== false);
    if (!next && !window.confirm(`Close ${category} registrations only?\n\nCL / ACL can't register students for ${category} events, and the Events page shows them as closed. Other categories stay as they are, and everyone already registered is kept.`)) return;
    try {
      const d = await api(`${BASE}/category-open`, { method: 'PUT', body: { category, open: next } });
      setData((old) => ({ ...old, categoryOpen: d.categoryOpen }));
      setMsg(`${category} registrations are ${next ? 'open' : 'closed'}.`);
    } catch (err) {
      setMsg(errText(err));
    }
  };

  // Uses fetch, so a sign-in or permission problem shows as a message instead of a broken file
  const download = async () => {
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch(`/api${BASE}/export.xlsx${query(f, sort)}`, { credentials: 'same-origin' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw Object.assign(new Error(d.error || `Download failed (${res.status}).`), { status: res.status });
      }
      const blob = await res.blob();
      const name = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') || '')?.[1]
        || `student-registrations-${new Date().toISOString().slice(0, 10)}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMsg(errText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return <p className="muted">{msg || 'Loading student registrations…'}</p>;
  }

  const events = data.events.filter((e) => !f.category || e.category === f.category);
  const filtered = f.q || f.category || f.event || f.status;
  const from = data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = Math.min(data.total, data.page * data.pageSize);

  return (
    <div className="sx">
      <div className="sx-head">
        <div>
          <h2 className="sx-title">Student registrations</h2>
          <p className="muted small">Students who registered themselves on the Events page. New registrations now come from each college&rsquo;s CL / ACL, in the Colleges &amp; contingents tab.</p>
        </div>
        <button type="button" className={`sx-switch${data.open ? ' is-on' : ''}`} onClick={toggleOpen} aria-pressed={data.open} disabled={readOnly}>
          <span className="sx-knob" aria-hidden="true" />
          {data.open ? 'Events page: open' : 'Events page: closed'}
        </button>
      </div>

      {/* One switch per category, so one (e.g. Cultural) can be closed on its own */}
      <div className="sx-cats" role="group" aria-label="Open or close one category">
        <span className="muted small">One category at a time (Events page and college portal):</span>
        {data.categories.map((c) => {
          const on = data.categoryOpen?.[c] !== false;
          if (data.googleForms === c) {
            return (
              <button key={c} type="button" className="sx-switch sx-switch-sm" disabled title="Switch Google Forms off in the Google Forms tab to change this">
                <span className="sx-knob" aria-hidden="true" />{c}: through Google Forms
              </button>
            );
          }
          return (
            <button key={c} type="button" className={`sx-switch sx-switch-sm${on ? ' is-on' : ''}`} onClick={() => toggleCategory(c)}
              aria-pressed={on} disabled={readOnly}>
              <span className="sx-knob" aria-hidden="true" />
              {c}: {on ? 'open' : 'closed'}
            </button>
          );
        })}
      </div>

      <div className="sx-stats">
        <div className="sx-stat sx-stat-main"><b>{data.all}</b><span>registered in total</span></div>
        {data.categories.map((c) => (
          <button key={c} type="button" className={`sx-stat sx-c-${CAT_CLASS[c]}${f.category === c ? ' is-on' : ''}`}
            onClick={() => { setF((old) => ({ ...old, category: old.category === c ? '' : c, event: '' })); setPage(1); }}>
            <b>{data.byCategory[c] || 0}</b><span>{c}</span>
          </button>
        ))}
        {Object.keys(STATUS).map((s) => (
          <button key={s} type="button" className={`sx-stat sx-s-${s}${f.status === s ? ' is-on' : ''}`}
            onClick={() => { setF((old) => ({ ...old, status: old.status === s ? '' : s })); setPage(1); }}>
            <b>{data.byStatus[s] || 0}</b><span>{STATUS[s]}</span>
          </button>
        ))}
      </div>

      <div className="sx-bar">
        <input type="search" className="sx-search" placeholder="Search name, college, email or mobile" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select value={f.category} onChange={filter('category')} aria-label="Category">
          <option value="">All categories</option>
          {data.categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={f.event} onChange={filter('event')} aria-label="Event">
          <option value="">All events</option>
          {events.map((e) => <option key={e.slug} value={e.slug}>{e.name}</option>)}
        </select>
        <select value={f.status} onChange={filter('status')} aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {filtered && (
          <button type="button" className="btn" onClick={() => { setQ(''); setF({ q: '', category: '', event: '', status: '' }); setPage(1); }}>
            Clear filters
          </button>
        )}
        <button type="button" className="btn primary sx-dl" onClick={download} disabled={busy}>
          {busy ? 'Preparing file…' : filtered ? 'Download these as Excel' : 'Download all as Excel'}
        </button>
      </div>

      <p className="sx-msg" aria-live="polite">{msg}</p>

      <div className="sx-sheet">
        <table className="sx-grid">
          <colgroup>
            <col style={{ width: 48 }} />
            {COLS.map((c) => <col key={c.key} style={{ width: c.width }} />)}
            <col style={{ width: 200 }} />
            <col style={{ width: 70 }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="sx-rn">#</th>
              {COLS.map((c) => (
                <th key={c.key} scope="col" aria-sort={sort.sort === c.sort ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.sort ? (
                    <button type="button" className="sx-sort" onClick={() => sortBy(c.sort)}>
                      {c.label}
                      <span className="sx-arrow" aria-hidden="true">{sort.sort === c.sort ? (sort.dir === 'asc' ? '▲' : '▼') : ''}</span>
                    </button>
                  ) : c.label}
                </th>
              ))}
              <th scope="col">Documents</th>
              <th scope="col"><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, i) => (
              <tr key={row.id} className={`sx-row sx-r-${row.status}`}>
                <td className="sx-rn">{from + i}</td>
                {COLS.map((c) => {
                  if (c.edit) {
                    return (
                      <Cell key={c.key} row={row} col={c}
                        editing={editing?.id === row.id && editing.key === c.key}
                        onStart={() => setEditing({ id: row.id, key: c.key })}
                        onSave={(v, move) => save(row, c.key, v, move)}
                        onCancel={(move) => step(row, c.key, move)} readOnly={readOnly} />
                    );
                  }
                  if (c.select === 'event') {
                    return (
                      <td key={c.key} className="sx-cell sx-pick">
                        <span className={`sx-dot sx-c-${CAT_CLASS[row.category]}`} aria-hidden="true" />
                        <select value={row.event_slug} aria-label={`Event for ${row.full_name}`} onChange={(e) => save(row, 'event', e.target.value)} disabled={readOnly}>
                          {!data.events.some((e) => e.slug === row.event_slug) && (
                            <option value={row.event_slug}>{row.event_name} (no longer on the Events page)</option>
                          )}
                          {data.categories.map((cat) => (
                            <optgroup key={cat} label={cat}>
                              {data.events.filter((e) => e.category === cat).map((e) => <option key={e.slug} value={e.slug}>{e.name}</option>)}
                            </optgroup>
                          ))}
                        </select>
                      </td>
                    );
                  }
                  if (c.select === 'status') {
                    return (
                      <td key={c.key} className="sx-cell sx-pick">
                        <select className={`sx-status sx-s-${row.status}`} value={row.status} aria-label={`Status for ${row.full_name}`}
                          onChange={(e) => save(row, 'status', e.target.value)} disabled={readOnly}>
                          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                    );
                  }
                  return <td key={c.key} className="sx-cell sx-ro">{when(row.created_at)}</td>;
                })}
                {/* Aadhaar + college ID uploaded with the sign-up; opens in a viewer (CP / PR HOD only, every view is logged) */}
                <td className="sx-cell sx-ro sx-docs">
                  <StudentDocs baseUrl={`/api${BASE}/${row.id}/docs`} student={row} />
                </td>
                <td className="sx-cell sx-ro">
                  {!readOnly && <button type="button" className="sx-del" onClick={() => remove(row)} aria-label={`Delete ${row.full_name}`} title="Delete">&times;</button>}
                </td>
              </tr>
            ))}
            {!data.rows.length && (
              <tr>
                <td colSpan={COLS.length + 3} className="sx-none">
                  {filtered ? 'No one matches these filters. Try clearing them.' : 'No student registered on the Events page. CL / ACL registrations are in the Colleges & contingents tab.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="sx-pages">
        <span className="muted small">{data.total ? `Showing ${from} to ${to} of ${data.total}` : ''}</span>
        <div>
          <button type="button" className="btn" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button>
          <span className="small sx-pg">Page {data.page} of {data.pages}</span>
          <button type="button" className="btn" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next</button>
        </div>
      </div>
      <p className="muted small">Tip: click any name, college, age, email, mobile or note to change it. Enter saves, Esc cancels, Tab saves and moves to the next cell.</p>
    </div>
  );
}