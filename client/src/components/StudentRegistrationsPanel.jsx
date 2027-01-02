// client/src/components/StudentRegistrationsPanel.jsx
// Staff dashboard tab "Student registrations" for the CP and the PR HOD.
// Every student a college's CL / ACL registered, grouped by CC code, each with all of their events
// (and team number). Filter by CC code, event or category, search, download Excel.
// The switches at the top open or close one category for the college portal and the Events page.
// A switch lets students register on their own for Sports events on the Events page (PUT /api/staff/students/sports-solo).
// At the bottom, "Sign-ups from the Events page" opens those self sign-ups, and the older ones (EventsPageSignups).
//
// Server: GET /api/staff/contingent/students (CP and PR HOD), category switches: /api/staff/students.
// In Dashboard.jsx:  <StudentRegistrationsPanel readOnly={readOnly} />

import { useCallback, useEffect, useState } from 'react';
import { api, staffCollegesApi, formatDate } from '../lib/api.js';
import CapsPanel from './CapsPanel.jsx';
import StudentDocs from './StudentDocs.jsx';
import EventsPageSignups from './EventsPageSignups.jsx';

const EXPORT_URL = '/api/staff/contingent/export.xlsx';
const SPORTS_EXCEL = '/api/staff/students/sports.xlsx'; // Sports students who registered on their own
const CAT_CLASS = { management: 'blue', cultural: 'pink', sports: 'green', esports: 'red' };
const SESSION_ENDED = 'Your staff session ended. Sign in again to see student registrations.';
const errText = (err) => (err.status === 401 ? SESSION_ENDED : err.message);
const EMPTY = { q: '', college: '', event: '', category: '', none: false };

const codeOf = (c) => c.cc_code || c.temp_code || 'No code';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function query(f, page) {
  const qs = new URLSearchParams({ page: String(page) });
  if (f.q.trim()) qs.set('q', f.q.trim());
  if (f.college) qs.set('college_id', f.college);
  if (f.event) qs.set('event_id', f.event);
  if (f.category) qs.set('category', f.category);
  if (f.none) qs.set('none', '1');
  return qs.toString();
}

// Rows come in CC code order: put each college's students under one heading
function byCollege(rows) {
  const groups = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last && last.id === r.college_id) last.students.push(r);
    else groups.push({ id: r.college_id, cc_code: r.cc_code, temp_code: r.temp_code, name: r.college, city: r.city, students: [r] });
  }
  return groups;
}

export default function StudentRegistrationsPanel({ readOnly = false }) {
  const [f, setF] = useState(EMPTY);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null); // { Management: true, ... } from the category switches
  const [msg, setMsg] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [solo, setSolo] = useState(null); // Sports: students can register on their own on the Events page

  const load = useCallback(async () => {
    try {
      const d = await staffCollegesApi(`/students?${query(f, page)}`);
      setData(d);
      if (d.page !== page) setPage(d.page);
    } catch (err) {
      setMsg(errText(err));
    }
  }, [f, page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api('/staff/students?page=1').then((d) => {
      setOpen(d.categoryOpen || {});
      setSolo(d.sportsSolo === true);
    }).catch((err) => setMsg(errText(err)));
  }, []);

  // Search waits until typing stops
  useEffect(() => {
    const t = setTimeout(() => { setF((old) => (old.q === q ? old : { ...old, q })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const set = (change) => { setF((old) => ({ ...old, ...change })); setPage(1); };

  const toggleCategory = async (label) => {
    const next = open?.[label] === false;
    if (!next && !window.confirm(`Close ${label} registrations?\n\nCL / ACL can't add students to ${label} events, and the Events page shows them as closed. Everyone already registered is kept.`)) return;
    try {
      const d = await api('/staff/students/category-open', { method: 'PUT', body: { category: label, open: next } });
      setOpen(d.categoryOpen);
      setMsg(`${label} registrations are ${next ? 'open' : 'closed'}.`);
    } catch (err) {
      setMsg(errText(err));
    }
  };

  const toggleSolo = async () => {
    const next = !solo;
    const ask = next
      ? 'Let students register on their own for Sports events?\n\nEach Sports event on the Events page gets a "Register on your own" form. CL / ACL can still register students too. The sign-ups show at the bottom of this tab, under "Sign-ups from the Events page".'
      : 'Stop students registering on their own for Sports events?\n\nThe form goes away from the Events page; only CL / ACL can register. Everyone who already signed up is kept.';
    if (!window.confirm(ask)) return;
    try {
      const d = await api('/staff/students/sports-solo', { method: 'PUT', body: { on: next } });
      setSolo(d.sportsSolo);
      setMsg(d.sportsSolo ? 'Sports: students can now register on their own on the Events page.' : 'Sports: only CL / ACL can register now.');
    } catch (err) {
      setMsg(errText(err));
    }
  };

  if (!data) return <p className="muted">{msg || 'Loading student registrations…'}</p>;

  const { totals, categories } = data;
  const catLabel = Object.fromEntries(categories.map((c) => [c.key, c.label]));
  const events = data.events.filter((e) => !f.category || e.category === f.category);
  const filtered = f.q || f.college || f.event || f.category || f.none;
  const groups = byCollege(data.rows);
  const collegeCount = Object.fromEntries(data.colleges.map((c) => [c.id, c.students]));
  const from = data.total ? (data.page - 1) * data.page_size + 1 : 0;
  const to = Math.min(data.total, data.page * data.page_size);

  return (
    <div className="sx sr">
      <div className="sx-head">
        <div>
          <h2 className="sx-title">Student registrations</h2>
          <p className="muted small">Every student a college&rsquo;s CL / ACL registered, grouped by CC code, with all the events each one is in.</p>
        </div>
        <a className="btn primary" href={f.college ? `${EXPORT_URL}?college_id=${f.college}` : EXPORT_URL}>
          {f.college ? 'Download this college as Excel' : 'Download all as Excel'}
        </a>
      </div>

      {open && (
        <div className="sx-cats" role="group" aria-label="Open or close one category">
          <span className="muted small">Can CL / ACL add students right now?</span>
          {categories.map(({ label }) => {
            const on = open[label] !== false;
            return (
              <button key={label} type="button" className={`sx-switch sx-switch-sm${on ? ' is-on' : ''}`} onClick={() => toggleCategory(label)}
                aria-pressed={on} disabled={readOnly}>
                <span className="sx-knob" aria-hidden="true" />
                {label}: {on ? 'open' : 'closed'}
              </button>
            );
          })}
        </div>
      )}

      {solo !== null && (
        <div className="sx-cats" role="group" aria-label="Sports: students register on their own">
          <span className="muted small">Sports events: can students register on their own on the Events page?</span>
          <button type="button" className={`sx-switch sx-switch-sm${solo ? ' is-on' : ''}`} onClick={toggleSolo}
            aria-pressed={solo} disabled={readOnly}>
            <span className="sx-knob" aria-hidden="true" />
            Sports on your own: {solo ? 'on' : 'off'}
          </button>
          <a className="btn" href={SPORTS_EXCEL} title="Only Sports students who registered on their own: one sheet for everyone, then one per event">
            Download Sports individuals Excel
          </a>
        </div>
      )}

      <CapsPanel />

      <div className="sx-stats">
        <div className="sx-stat sx-stat-main"><b>{totals.students}</b><span>students</span></div>
        <div className="sx-stat sx-stat-main"><b>{totals.colleges}</b><span>{totals.colleges === 1 ? 'college' : 'colleges'}</span></div>
        <div className="sx-stat sx-stat-main"><b>{totals.entries}</b><span>event entries</span></div>
        {categories.map((c) => (
          <button key={c.key} type="button" className={`sx-stat sx-c-${CAT_CLASS[c.key]}${f.category === c.key ? ' is-on' : ''}`}
            onClick={() => set({ category: f.category === c.key ? '' : c.key, event: '', none: false })}
            title={`Show students in ${c.label} events`}>
            <b>{totals.by_category[c.key] || 0}</b><span>in {c.label}</span>
          </button>
        ))}
        <button type="button" className={`sx-stat${f.none ? ' is-on' : ''}`} onClick={() => set({ none: !f.none, event: '', category: '' })}
          title="Show students who are not in any event yet">
          <b>{totals.no_event}</b><span>in no event yet</span>
        </button>
      </div>

      <div className="sx-bar">
        <input type="search" className="sx-search" placeholder="Search student, mobile, email, college or CC code" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select value={f.college} onChange={(e) => set({ college: e.target.value })} aria-label="CC code">
          <option value="">All CC codes</option>
          {data.colleges.map((c) => (
            <option key={c.id} value={String(c.id)}>{codeOf(c)} · {c.name} ({c.students})</option>
          ))}
        </select>
        <select value={f.none ? 'none' : f.event} aria-label="Event"
          onChange={(e) => (e.target.value === 'none' ? set({ none: true, event: '', category: '' }) : set({ event: e.target.value, none: false }))}>
          <option value="">All events</option>
          <option value="none">Not in any event yet</option>
          {categories.filter((c) => !f.category || c.key === f.category).map((c) => (
            <optgroup key={c.key} label={c.label}>
              {events.filter((e) => e.category === c.key).map((e) => (
                <option key={e.id} value={String(e.id)}>{e.name} ({e.students})</option>
              ))}
            </optgroup>
          ))}
        </select>
        {filtered && (
          <button type="button" className="btn" onClick={() => { setQ(''); setF(EMPTY); setPage(1); }}>Clear filters</button>
        )}
      </div>

      <p className="sx-msg" aria-live="polite">{msg}</p>

      {groups.length === 0 && (
        <p className="sr-none">
          {filtered ? 'No student matches these filters. Try clearing them.' : 'No students yet. They show here as soon as a CL or ACL adds them in the college portal.'}
        </p>
      )}

      {groups.map((g) => (
        <section key={`${g.id}-${g.students[0].id}`} className="sr-college" aria-label={`${codeOf(g)} ${g.name}`}>
          <header className="sr-college-head">
            <span className="sr-code">{codeOf(g)}</span>
            <div className="sr-college-name">
              <b>{g.name}</b>
              <span className="muted small">
                {g.city ? `${g.city} · ` : ''}{plural(collegeCount[g.id] ?? g.students.length, 'student', 'students')}
                {filtered ? `, ${g.students.length} shown` : ''}
              </span>
            </div>
            <a className="btn sr-xl" href={`${EXPORT_URL}?college_id=${g.id}`}>Excel</a>
          </header>
          <div className="table-wrap">
            <table className="sr-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Events</th>
                  <th scope="col">Mobile</th>
                  <th scope="col">Email</th>
                  <th scope="col">Dept / year</th>
                  <th scope="col">Age</th>
                  <th scope="col">Documents</th>
                  <th scope="col">Added by</th>
                </tr>
              </thead>
              <tbody>
                {g.students.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.full_name}</b></td>
                    <td>
                      {s.events.length === 0 ? (
                        <span className="sr-noev">Not in any event yet</span>
                      ) : (
                        <ul className="sr-events" aria-label={`${s.full_name}'s events`}>
                          {s.events.map((e) => (
                            <li key={e.event_id} className={`sr-ev sx-c-${CAT_CLASS[e.category] || 'blue'}${String(e.event_id) === f.event ? ' is-hit' : ''}`}
                              title={catLabel[e.category] || e.category}>
                              {e.name}{e.team ? <span className="sr-team">Team {e.team}</span> : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td>{s.phone || '—'}</td>
                    <td className="sr-email">{s.email || '—'}</td>
                    <td>{[s.department, s.year].filter(Boolean).join(', ') || '—'}</td>
                    <td>{s.age ?? '—'}</td>
                    <td><StudentDocs baseUrl={`/api/staff/contingent/students/${s.id}/docs`} student={s} /></td>
                    <td className="small">
                      {s.added_by_name ? `${s.added_by_name} (${String(s.added_by_role).toUpperCase()})` : '—'}
                      <br /><span className="muted">{formatDate(s.created_at)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {data.pages > 1 && (
        <div className="sx-pages">
          <span className="muted small">Showing students {from} to {to} of {data.total}</span>
          <div>
            <button type="button" className="btn" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button>
            <span className="small sx-pg">Page {data.page} of {data.pages}</span>
            <button type="button" className="btn" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next</button>
          </div>
        </div>
      )}

      <details className="sr-old" onToggle={(e) => setShowOld(e.currentTarget.open)}>
        <summary>Sign-ups from the Events page (Sports on your own, and older ones)</summary>
        {showOld && <EventsPageSignups readOnly={readOnly} />}
      </details>
    </div>
  );
}
