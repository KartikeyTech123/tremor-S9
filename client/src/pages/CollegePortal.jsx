// client/src/pages/CollegePortal.jsx
// Contingent dashboard for a signed-in CL / ACL (route: /college).
// Pages, picked in the side menu (the address shows which: /college#students):
//   Dashboard          totals, latest students, how many are in an event, quick buttons
//   Register a student one form: their details, documents and events. Also used to edit a student.
//   Students           the 10 added most recently, or all; search, edit, delete, take off an event
//   Teams              put a whole team into an event at once (components/TeamsView.jsx)
//   Events             every event with its status and how many of this college's students are in it
//   Google Forms       the online round's forms, while staff have them switched on
// The frame (side menu, top bar, phone menu) is components/PortalShell.jsx.
// Uses only the college login, never staff.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { collegeApi, formatDate, STATUS_LABEL } from '../lib/api.js';
import { SITE } from '../config.js';
import { CATEGORIES, CATEGORY_ORDER } from '../eventsData.js';
import StudentDocs from '../components/StudentDocs.jsx';
import TeamsView from '../components/TeamsView.jsx';
import PortalShell, { Eclipse, Icon } from '../components/PortalShell.jsx';

const EMPTY = { full_name: '', phone: '', email: '', department: '', year: '', age: '' };
const NO_FILES = { aadhaar: null, college_id: null };
const MAX_FILE_MB = 2; // must match MAX_MB in server/src/studentDocs.js
const FILE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const DOC_LABEL = { aadhaar: 'Aadhaar card', college_id: 'College ID card' };
const RECENT = 10; // students listed at first; "Show all" or a search shows the rest
const EXCEL_URL = '/api/college/export.xlsx';
const catLabel = (cat) => CATEGORIES[cat]?.label || cat || 'Other';

const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const matches = (s, q) => [s.full_name, s.phone, s.email, s.department, s.year, ...s.registrations.map((r) => r.event_name)]
  .filter(Boolean).join(' ').toLowerCase().includes(q);

// "KARTIK SHAH" -> "Kartik", for the greeting
const firstName = (name) => {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
};
const greeting = () => {
  const h = new Date().getHours();
  return h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening';
};
// "Today", "Yesterday", then "14 Dec"
const dayName = (value) => {
  const d = new Date(value);
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const days = Math.round((start(new Date()) - start(d)) / 86400000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export default function CollegePortal() {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [me, setMe] = useState(null);
  const [paused, setPaused] = useState(false); // temporary sign-up mode: only the CC code is shown
  const [totals, setTotals] = useState(null);
  const [events, setEvents] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [nextForms, setNextForms] = useState([]); // after saving: the events whose Google Form comes next
  const [form, setForm] = useState(EMPTY);
  const [picks, setPicks] = useState(() => new Set()); // event ids ticked in the Events box
  const [editingId, setEditingId] = useState(null);
  const [files, setFiles] = useState(NO_FILES);
  const [fileKey, setFileKey] = useState(0); // changing it clears the file boxes
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');            // search over the students
  const [only, setOnly] = useState('all');   // 'all' or 'none' (not in any event yet)
  const [showAll, setShowAll] = useState(false);

  const [regsOpen, setRegsOpen] = useState(true); // staff can turn all event registrations off
  const [needDocs, setNeedDocs] = useState({ aadhaar: true, college_id: true }); // which uploads staff ask for
  const openEvents = useMemo(() => (regsOpen ? events.filter((e) => e.status === 'open') : []), [events, regsOpen]);
  const openIds = useMemo(() => new Set(openEvents.map((e) => String(e.id))), [openEvents]);
  // The Events box, one group per category (Management, Cultural, Sports, E-sports)
  const openByCat = useMemo(() => {
    const groups = new Map();
    for (const ev of openEvents) {
      const k = catLabel(ev.category);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ev);
    }
    const order = CATEGORY_ORDER.map(catLabel);
    return [...groups.entries()].sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  }, [openEvents]);
  const editing = useMemo(() => students.find((s) => s.id === editingId) || null, [students, editingId]);
  const newest = useMemo(
    () => [...students].sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id),
    [students]
  );
  const needle = q.trim().toLowerCase();
  const found = useMemo(
    () => newest.filter((s) => (only === 'all' || !s.registrations.length) && (!needle || matches(s, needle))),
    [newest, only, needle]
  );
  const listed = needle || only !== 'all' || showAll ? found : found.slice(0, RECENT);
  // Events and this college's entries in each category, in the fest's order
  const byCat = useMemo(() => {
    const keys = [...new Set([...CATEGORY_ORDER, ...events.map((e) => e.category)])];
    return keys.map((k) => {
      const list = events.filter((e) => e.category === k);
      return { key: k, label: catLabel(k), color: CATEGORIES[k]?.color || 'crystal', list, entries: list.reduce((n, e) => n + Number(e.registered), 0) };
    }).filter((c) => c.list.length);
  }, [events]);

  // Open a page of the dashboard. It goes in the address, so the browser's Back button works.
  const go = useCallback((id) => {
    setError('');
    setNotice('');
    navigate({ hash: id === 'overview' ? '' : id });
  }, [navigate]);

  const handleError = useCallback(
    (err) => {
      if (err.status === 401) {
        navigate('/signin', { replace: true });
        return;
      }
      setNotice('');
      setError(err.message);
    },
    [navigate]
  );

  const load = useCallback(async () => {
    try {
      // Check the college login first: /auth/me answers "not signed in" without an error
      const who = await collegeApi('/auth/me');
      if (!who?.account) {
        navigate('/signin', { replace: true });
        return;
      }
      if (who.mode === 'temporary') {
        setMe({ account: who.account, college: who.college });
        setPaused(true);
        return;
      }
      setPaused(false);
      const [ov, list] = await Promise.all([collegeApi('/overview'), collegeApi('/students')]);
      setMe({ account: ov.account, college: ov.college });
      setTotals(ov.totals);
      setEvents(ov.events);
      setRegsOpen(ov.event_registrations_open !== false);
      if (ov.required_docs) setNeedDocs(ov.required_docs);
      setStudents(list);
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  }, [handleError, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const signOut = useCallback(async () => {
    try {
      await collegeApi('/auth/logout', { method: 'POST' });
    } catch {
      /* signed out anyway */
    }
    navigate('/signin', { replace: true });
  }, [navigate]);

  // Sign out after a period without activity (same setting as the rest of the site).
  useEffect(() => {
    const minutes = Number(SITE?.idleLogoutMinutes) || 20;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(signOut, minutes * 60 * 1000);
    };
    const kinds = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    kinds.forEach((k) => window.addEventListener(k, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      kinds.forEach((k) => window.removeEventListener(k, reset));
    };
  }, [signOut]);

  async function act(task, success) {
    setError('');
    setNotice('');
    setNextForms([]);
    try {
      const result = await task();
      setNotice(typeof success === 'function' ? success(result) : success);
      await load();
      return true;
    } catch (err) {
      handleError(err);
      await load(); // part of a change may have been saved
      return false;
    }
  }

  function pickFile(kind) {
    return (e) => {
      const f = e.target.files?.[0] || null;
      if (f && !FILE_TYPES.includes(f.type)) {
        setError(`${DOC_LABEL[kind]} must be a JPG, PNG or PDF.`);
        e.target.value = '';
        return;
      }
      if (f && f.size > MAX_FILE_MB * 1024 * 1024) {
        setError(`${DOC_LABEL[kind]} must be ${MAX_FILE_MB} MB or smaller.`);
        e.target.value = '';
        return;
      }
      setError('');
      setFiles((x) => ({ ...x, [kind]: f }));
    };
  }

  function togglePick(id) {
    setPicks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetForm() {
    setForm(EMPTY);
    setPicks(new Set());
    setEditingId(null);
    setFiles(NO_FILES);
    setFileKey((k) => k + 1);
  }

  async function saveStudent(e) {
    e.preventDefault();
    if (form.full_name.trim().length < 2) {
      setError("Enter the student's full name.");
      return;
    }
    // every detail is required (the server checks the same)
    const missing = [['phone', 'phone number'], ['email', 'email'], ['department', 'department'], ['year', 'year'], ['age', 'age']]
      .find(([k]) => !String(form[k] ?? '').trim());
    if (missing) {
      setError(`Enter the student's ${missing[1]}.`);
      return;
    }
    if (!/^\+?[0-9]{10,15}$/.test(String(form.phone).replace(/[\s-]/g, ''))) {
      setError('Enter a valid phone number (10 to 15 digits, optional + at the start).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(form.email).trim())) {
      setError('Enter a valid email address.');
      return;
    }
    const age = Number(form.age);
    if (!Number.isInteger(age) || age < 10 || age > 100) {
      setError("Enter the student's age (a whole number from 10 to 100).");
      return;
    }
    if (!editingId) {
      for (const kind of Object.keys(DOC_LABEL)) {
        if (needDocs[kind] !== false && !files[kind]) {
          setError(`Upload the student's ${DOC_LABEL[kind]}.`);
          return;
        }
      }
      if (openEvents.length && !picks.size) {
        setError('Tick at least one event for the student in the Events box.');
        return;
      }
    }
    setSaving(true);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, String(v ?? '')));
    if (files.aadhaar) fd.append('aadhaar', files.aadhaar);
    if (files.college_id) fd.append('college_id', files.college_id);

    let ok;
    let joined = [...picks]; // events the student is newly in
    if (editingId) {
      // Details first, then the events that were ticked or unticked (only open events can change)
      const before = new Set((editing?.registrations || []).map((r) => String(r.event_id)));
      const added = [...picks].filter((id) => !before.has(id));
      const removed = [...before].filter((id) => openIds.has(id) && !picks.has(id));
      joined = added;
      ok = await act(async () => {
        await collegeApi(`/students/${editingId}`, { method: 'PUT', form: fd });
        for (const id of added) await collegeApi(`/students/${editingId}/registrations`, { method: 'POST', body: { event_id: id } });
        for (const id of removed) await collegeApi(`/students/${editingId}/registrations/${id}`, { method: 'DELETE' });
      }, 'Saved. The changes are in.');
    } else {
      fd.append('event_ids', [...picks].join(','));
      const name = form.full_name.trim();
      ok = await act(
        () => collegeApi('/students', { method: 'POST', form: fd }),
        (r) => (r?.events?.length ? `Done! ${name} is registered for ${r.events.join(', ')}.` : `Done! ${name} is added.`)
      );
    }
    setSaving(false);
    if (!ok) return;
    setNextForms(events.filter((ev) => ev.form_url && joined.includes(String(ev.id))));
    if (editingId) navigate({ hash: 'students' }); // back to the list; its message says what was saved
    resetForm();
  }

  function startEdit(s) {
    setEditingId(s.id);
    setForm({
      full_name: s.full_name || '',
      phone: s.phone || '',
      email: s.email || '',
      department: s.department || '',
      year: s.year || '',
      age: s.age ?? ''
    });
    setPicks(new Set(s.registrations.map((r) => String(r.event_id))));
    setFiles(NO_FILES);
    setFileKey((k) => k + 1);
    go('register');
  }

  function removeStudent(s) {
    if (!window.confirm(`Remove ${s.full_name} and all their event registrations?`)) return;
    if (editingId === s.id) resetForm();
    act(() => collegeApi(`/students/${s.id}`, { method: 'DELETE' }), `${s.full_name} removed.`);
  }

  function unregister(s, reg) {
    if (!window.confirm(`Remove ${s.full_name} from ${reg.event_name}?`)) return;
    act(
      () => collegeApi(`/students/${s.id}/registrations/${reg.event_id}`, { method: 'DELETE' }),
      `${s.full_name} removed from ${reg.event_name}.`
    );
  }

  async function saveTeam(ev, team, ids) {
    const ok = await act(
      () => collegeApi('/teams', { method: 'PUT', body: { event_id: ev.id, team: team || null, student_ids: ids } }),
      (r) => `Done! Team ${r.team} is in ${r.event} with ${r.students} ${r.students === 1 ? 'student' : 'students'}.`
    );
    if (ok && ev.form_url) setNextForms([ev]);
    return ok;
  }

  function removeTeam(ev, team, n) {
    if (!window.confirm(`Take Team ${team} out of ${ev.name}?\n\n${n === 1 ? 'The student leaves' : `All ${n} students leave`} this event. They stay in your student list.`)) return false;
    return act(() => collegeApi(`/teams/${ev.id}/${team}`, { method: 'DELETE' }), `Team ${team} is out of ${ev.name}.`);
  }

  // Name, department and year are written in capitals (email and phone stay exactly as typed)
  const CAPS = ['full_name', 'department', 'year'];
  const setField = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: CAPS.includes(key) ? e.target.value.toUpperCase() : e.target.value }));

  if (loading) {
    return (
      <section className="page-shell">
        <div className="page-inner">
          <p className="status">Loading your contingent…</p>
        </div>
      </section>
    );
  }
  if (paused && me) {
    return (
      <section className="page-shell">
        <div className="page-inner">
          <header className="page-hero">
            <p className="eyebrow">Registered</p>
            <h1>You are registered</h1>
            <p className="lead">
              {me.college.name} · Signed in as {me.account.name} ({me.account.role.toUpperCase()})
            </p>
          </header>
          <div className="cx-auth-card cx-paused">
            <p className="cx-congrats-label">{me.college.cc_code ? 'Your CC code' : 'Your temporary code'}</p>
            <strong className="cx-congrats-code">{me.college.cc_code || me.college.temp_code}</strong>
            <p className="muted">
              The student and event registration is not open yet. Keep this code safe. We will announce when you can add your
              students.
            </p>
            <button type="button" className="btn" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </section>
    );
  }
  if (!me || !totals) {
    return (
      <section className="page-shell">
        <div className="page-inner">
          <p className="error">{error || 'Could not load your dashboard. Please sign in again.'}</p>
        </div>
      </section>
    );
  }

  const formEvents = events.filter((e) => e.form_url); // Google Forms for the online round, while staff have them on
  // Events this student is in that can't be changed here right now (closed, or registrations off)
  const fixedRegs = editing ? editing.registrations.filter((r) => !openIds.has(String(r.event_id))) : [];

  const teamCount = new Set(students.flatMap((s) => s.registrations.filter((r) => r.team).map((r) => `${r.event_id}/${r.team}`))).size;
  const teamEvents = events.map((e) => ({ ...e, categoryLabel: catLabel(e.category), color: CATEGORIES[e.category]?.color || 'crystal' }));

  const items = [
    { id: 'overview', label: 'Dashboard', short: 'Home', icon: 'home' },
    { id: 'register', label: 'Register a student', short: 'Register', icon: 'add' },
    { id: 'students', label: 'Students', icon: 'students', count: totals.students },
    { id: 'teams', label: 'Teams', icon: 'teams', count: teamCount },
    { id: 'events', label: 'Events', icon: 'events', count: events.length },
    ...(formEvents.length ? [{ id: 'forms', label: 'Google Forms', icon: 'forms', count: formEvents.length }] : [])
  ];
  const view = items.some((it) => it.id === hash.slice(1)) ? hash.slice(1) : 'overview';
  // Buttons to the Google Forms of these events (Round 1 of the Cultural events is online)
  const formButtons = (list) => (
    <div className="cd-r1-forms">
      {list.map((ev) => (
        <a key={ev.id} className="cd-btn" href={ev.form_url} target="_blank" rel="noopener noreferrer"
          aria-label={`${ev.name}: go to Google Form for Round 1, in a new tab`}>
          {ev.name}: Go to Google Form
        </a>
      ))}
    </div>
  );
  const message = (error || notice) && (
    <div className={`cd-msg${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>
      {error || notice}
      {!error && nextForms.length > 0 && (
        <>
          <p className="cd-r1-next"><b>Next: go to the Google Form for Round 1.</b></p>
          {formButtons(nextForms)}
        </>
      )}
    </div>
  );
  const without = totals.students - totals.students_in_events;
  const percent = totals.students ? Math.round((totals.students_in_events / totals.students) * 100) : 0;
  // Where the contingent stands, in one sentence
  const n = totals.students;
  const standing = n === 0 ? 'No students added yet. Start with the first one, it only takes a minute.'
    : without === 0 ? (n === 1 ? 'Your one student is in an event. Who’s next?' : `All ${n} of your students are in an event. Nicely done.`)
      : without === n ? (n === 1 ? 'You’ve added 1 student. Now pick an event for them.' : `You’ve added ${n} students. Now pick events for them.`)
        : `You’ve added ${n} students. ${without} still ${without === 1 ? 'needs' : 'need'} an event.`;
  const mostEntries = Math.max(1, ...byCat.map((c) => c.entries));

  // Typing in the top bar opens the Students page with the matches
  const search = (value) => {
    setQ(value);
    setOnly('all');
    if (view !== 'students' && value.trim()) go('students');
  };
  // "Register a student" always starts with an empty form
  const registerNew = () => {
    if (editingId) resetForm();
    go('register');
  };
  const openPage = (id) => (id === 'register' ? registerNew() : go(id));

  const formLinks = (
    <ul className="cd-forms">
      {formEvents.map((ev) => (
        <li key={ev.id}>
          <b>{ev.name}</b>
          <a className="cd-btn" href={ev.form_url} target="_blank" rel="noopener noreferrer"
            aria-label={`Go to Google Form for ${ev.name}, in a new tab`}>
            Go to Google Form
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <PortalShell items={items} view={view} go={openPage} me={me} excelUrl={EXCEL_URL} onSignOut={signOut}
      search={q} onSearch={search} regsOpen={regsOpen}>
      {view !== 'register' && view !== 'teams' && message}

      {view === 'overview' && (
        <>
          <header className="cd-head">
            <div>
              <h1>{greeting()}, {firstName(me.account.name)}</h1>
              <p className="cd-standing">{standing}</p>
            </div>
            <div className="cd-actions">
              <a className="cd-btn" href={EXCEL_URL}>Download Excel</a>
              <button type="button" className="cd-btn is-main" onClick={registerNew}>Register a student</button>
            </div>
          </header>

          {!regsOpen && (
            <p className="cd-msg is-warn">Event registrations are closed right now. Everything you’ve already added is safe, and Team Tremor will tell you when they open again.</p>
          )}

          <dl className="cd-stats">
            {[
              ['Students you’ve added', totals.students, 'students', ''],
              ['Already in an event', totals.students_in_events, 'check', totals.students ? `of ${totals.students}` : ''],
              ['Event entries in all', totals.registrations, 'forms', ''],
              ['Events you’re taking part in', totals.events_entered, 'events', `of ${events.length}`]
            ].map(([label, n, icon, of]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{n}{of && <small> {of}</small>}</dd>
                <Icon name={icon} />
              </div>
            ))}
          </dl>

          <div className="cd-row cd-row-3">
            <section className="cd-panel">
              <div className="cd-panel-head">
                <h2>Last added</h2>
                {students.length > 0 && <button type="button" className="cd-link" onClick={() => go('students')}>See everyone</button>}
              </div>
              {newest.length === 0 ? (
                <p className="cd-hint">Nobody here yet. The students you add will show up here.</p>
              ) : (
                <ul className="cd-people">
                  {newest.slice(0, 4).map((s) => (
                    <li key={s.id}>
                      <i aria-hidden="true">{initials(s.full_name)}</i>
                      <div>
                        <b>{s.full_name}</b>
                        <span>{s.registrations.length ? s.registrations.map((r) => r.event_name).join(', ') : 'Not in an event yet'}</span>
                      </div>
                      <time dateTime={s.created_at}>{dayName(s.created_at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="cd-panel cd-progress">
              <div className="cd-panel-head"><h2>Is everyone in an event?</h2></div>
              <Eclipse percent={percent} label={`${percent} percent of your students are in an event`} />
              {totals.students > 0 && <p className="cd-progress-n"><b>{totals.students_in_events}</b> of {totals.students}</p>}
              {totals.students === 0 ? (
                <p className="cd-hint">The moon covers the sun as your students join events.</p>
              ) : without > 0 ? (
                <>
                  <p className="cd-hint">{without} {without === 1 ? 'student hasn’t' : 'students haven’t'} picked an event yet.</p>
                  <button type="button" className="cd-btn" onClick={() => { setQ(''); setOnly('none'); go('students'); }}>See who</button>
                </>
              ) : (
                <p className="cd-hint">Total eclipse! Everyone is in.</p>
              )}
            </section>

            <section className="cd-panel">
              <div className="cd-panel-head">
                <h2>Where your students are</h2>
                <button type="button" className="cd-link" onClick={() => go('events')}>See all</button>
              </div>
              <ul className="cd-bars">
                {byCat.map((c) => (
                  <li key={c.key} className={`cd-c-${c.color}`}>
                    <span>{c.label}</span><b>{c.entries}</b>
                    <i aria-hidden="true"><em style={{ width: `${(c.entries / mostEntries) * 100}%` }} /></i>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className={`cd-row${formEvents.length ? ' cd-row-2' : ''}`}>
            <section className="cd-panel">
              <div className="cd-panel-head"><h2>What do you want to do?</h2></div>
              <div className="cd-quick">
                <button type="button" onClick={registerNew}><Icon name="add" />Register a student</button>
                <button type="button" onClick={() => go('students')}><Icon name="students" />Change a student’s details</button>
                <button type="button" onClick={() => go('teams')}><Icon name="teams" />Make a team</button>
                <a href={EXCEL_URL}><Icon name="excel" />Get the full list in Excel</a>
                <Link to="/events"><Icon name="rules" />Read the event rules</Link>
                <Link to="/contact"><Icon name="help" />Ask Team Tremor</Link>
              </div>
            </section>
            {formEvents.length > 0 && (
              <section className="cd-panel">
                <div className="cd-panel-head"><h2>Round 1: Google Forms</h2></div>
                {formLinks}
              </section>
            )}
          </div>
        </>
      )}

      {/* Stays in the page while another one is open, so a half-filled form keeps its details and files */}
      <div className="cd-register" hidden={view !== 'register'}>
        <header className="cd-head">
          <div>
            <h1>{editing ? `Edit ${editing.full_name}` : 'Register a student'}</h1>
            <p>{editing ? 'Change whatever you need, then save.' : 'Tell us who they are, then tick the events they’re joining.'}</p>
          </div>
        </header>
        <form className="cd-panel cd-form" onSubmit={saveStudent} noValidate>
          <div className="cd-fields">
            <label>
              Full name *
              <input value={form.full_name} onChange={setField('full_name')} maxLength={100} required />
            </label>
            <label>
              Phone *
              <input type="tel" inputMode="tel" value={form.phone} onChange={setField('phone')} maxLength={20} required />
            </label>
            <label>
              Email *
              <input type="email" value={form.email} onChange={setField('email')} maxLength={254} required />
            </label>
            <label>
              Department *
              <input value={form.department} onChange={setField('department')} maxLength={80} placeholder="e.g. BMS" required />
            </label>
            <label>
              Year *
              <input value={form.year} onChange={setField('year')} maxLength={20} placeholder="e.g. SY" required />
            </label>
            <label>
              Age *
              <input type="number" min={10} max={100} value={form.age} onChange={setField('age')} required />
            </label>
            {needDocs.aadhaar !== false && (
              <label>
                Aadhaar card {editingId ? '(attach only to replace)' : '*'}
                <input key={`a${fileKey}`} type="file" accept="image/jpeg,image/png,application/pdf" onChange={pickFile('aadhaar')} />
              </label>
            )}
            {needDocs.college_id !== false && (
              <label>
                College ID card {editingId ? '(attach only to replace)' : '*'}
                <input key={`c${fileKey}`} type="file" accept="image/jpeg,image/png,application/pdf" onChange={pickFile('college_id')} />
              </label>
            )}
          </div>
          {(needDocs.aadhaar !== false || needDocs.college_id !== false) && (
            <p className="cd-hint">A clear photo (JPG or PNG) or a PDF, up to {MAX_FILE_MB} MB each. Only your college and the organising committee can see these.</p>
          )}

          {/* The Events box: tick every event this student takes part in */}
          <fieldset className="cd-evbox">
            <legend>Events {editingId || !openEvents.length ? '' : '*'}</legend>
            {openEvents.length === 0 ? (
              <p className="cd-hint">
                {regsOpen
                  ? 'Event registration has not opened yet. You can add your students now and pick their events once events open.'
                  : 'Event registrations are closed right now. Everything you’ve already added is safe, and Team Tremor will tell you when they open again.'}
              </p>
            ) : (
              <>
                <p className="cd-hint">Which events are they joining? {picks.size ? `${picks.size} ticked so far.` : 'Tick as many as you like.'} For a team event, you can also add the whole team at once on the <button type="button" className="cd-link" onClick={() => go('teams')}>Teams page</button>.</p>
                {openByCat.map(([cat, list]) => (
                  <div className="cd-evgroup" key={cat}>
                    <span className="cd-evgroup-name">{cat}</span>
                    <div className="cd-evlist">
                      {list.map((ev) => {
                        const id = String(ev.id);
                        // Full: no new entries. A college already in it can still fill up its own team.
                        const full = ev.full && !Number(ev.registered) && !picks.has(id);
                        return (
                          <label key={id} className={`cd-evpick${full ? ' is-full' : ''}${picks.has(id) ? ' is-on' : ''}`}>
                            <input type="checkbox" checked={picks.has(id)} disabled={full} onChange={() => togglePick(id)} />
                            {ev.name}
                            {ev.tier && <small className="cd-tier">{ev.tier}</small>}
                            {ev.full && <small className="cd-tier">Full</small>}
                          </label>
                        );
                      })}
                    </div>
                    {list.some((ev) => ev.form_url) && (
                      <div className="cd-r1" role="status">
                        {list.some((ev) => ev.form_url && picks.has(String(ev.id))) && (
                          <div className="cd-r1-box">
                            <p><b>Round 1 is online: go to the Google Form for Round 1.</b> Register the student here as well.</p>
                            {formButtons(list.filter((ev) => ev.form_url && picks.has(String(ev.id))))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
            {fixedRegs.length > 0 && (
              <p className="cd-hint">
                Also in (can&rsquo;t be changed right now): {fixedRegs.map((r) => r.event_name).join(', ')}
              </p>
            )}
          </fieldset>

          <div className="cd-actions">
            <button className="cd-btn is-main" type="submit" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Register student'}
            </button>
            {editingId && (
              <button type="button" className="cd-btn" onClick={() => { resetForm(); go('students'); }}>
                Cancel
              </button>
            )}
          </div>
          {message}
        </form>
      </div>

      {view === 'students' && (
        <>
          <header className="cd-head">
            <div>
              <h1>Students</h1>
              <p>{needle || only !== 'all' ? `${found.length} of ${students.length} shown` : listed.length < students.length ? `Latest ${listed.length} of ${students.length}` : students.length === 1 ? '1 student in your contingent' : `${students.length} students in your contingent`}</p>
            </div>
            <div className="cd-actions">
              <a className="cd-btn" href={EXCEL_URL}>Download Excel</a>
              <button type="button" className="cd-btn is-main" onClick={registerNew}>Register a student</button>
            </div>
          </header>

          <div className="cd-filter" role="group" aria-label="Show students">
            {[['all', 'Everyone', students.length], ['none', 'Not in an event', without]].map(([id, label, n]) => (
              <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(id)}>{label} <b>{n}</b></button>
            ))}
          </div>

          {listed.length === 0 ? (
            <div className="cd-panel cd-empty">
              <p>{students.length === 0 ? 'No students yet. Add your first one to get going.' : needle ? `Nobody matches “${q.trim()}”. Check the spelling, or try a phone number.` : 'Everyone is in an event. Nothing left to do here.'}</p>
              {students.length === 0
                ? <button type="button" className="cd-btn is-main" onClick={registerNew}>Register a student</button>
                : <button type="button" className="cd-btn" onClick={() => { setQ(''); setOnly('all'); }}>Show everyone</button>}
            </div>
          ) : (
            <ul className="cd-students">
              {listed.map((s) => (
                <li key={s.id} className="cd-panel">
                  <div className="cd-st-who">
                    <i aria-hidden="true">{initials(s.full_name)}</i>
                    <div>
                      <b>{s.full_name}</b>
                      <span>{[s.department, s.year].filter(Boolean).join(', ') || 'No department added'}</span>
                    </div>
                  </div>
                  <div className="cd-st-contact">
                    <span>{s.phone || 'No phone'}</span>
                    <span>{s.email || 'No email'}</span>
                    <span>Added {formatDate(s.created_at)}</span>
                  </div>
                  <div className="cd-st-events">
                    {s.registrations.length === 0 ? <span className="cd-hint">Not in an event yet</span> : s.registrations.map((r) => (
                      <span key={r.event_id} className="cd-tag">
                        {r.event_name}{r.team ? `, Team ${r.team}` : ''}
                        {openIds.has(String(r.event_id)) && (
                          <button type="button" aria-label={`Remove ${s.full_name} from ${r.event_name}`} onClick={() => unregister(s, r)}>×</button>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="cd-st-docs"><StudentDocs baseUrl={`/api/college/students/${s.id}/docs`} student={s} /></div>
                  <div className="cd-actions">
                    <button type="button" className="cd-btn" onClick={() => startEdit(s)}>Edit</button>
                    <button type="button" className="cd-btn is-danger" onClick={() => removeStudent(s)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {listed.length < found.length && (
            <button type="button" className="cd-btn cd-more" onClick={() => setShowAll(true)}>Show all {found.length} students</button>
          )}
        </>
      )}

      {view === 'teams' && (
        <TeamsView events={teamEvents} students={students} openIds={openIds} regsOpen={regsOpen} message={message}
          onStart={() => { setError(''); setNotice(''); }} onSave={saveTeam} onRemove={removeTeam} onAddStudent={registerNew} />
      )}

      {view === 'events' && (
        <>
          <header className="cd-head">
            <div>
              <h1>Events</h1>
              <p>The number on the right is how many of your students are in that event.</p>
            </div>
            <div className="cd-actions"><Link className="cd-btn" to="/events">Read the rules</Link></div>
          </header>
          <div className="cd-evcats">
            {byCat.map((c) => (
              <section key={c.key} className={`cd-panel cd-c-${c.color}`}>
                <div className="cd-panel-head"><h2>{c.label}</h2><span className="cd-hint">{c.entries ? `${c.entries} ${c.entries === 1 ? 'entry' : 'entries'}` : 'No entries yet'}</span></div>
                <ul className="cd-evs">
                  {c.list.map((ev) => (
                    <li key={ev.id} className={Number(ev.registered) ? 'has-some' : ''}>
                      <div>
                        <b>{ev.name}</b>
                        {(ev.tier || ev.event_date) && (
                          <span>{[ev.tier, ev.event_date && formatDate(ev.event_date)].filter(Boolean).join(', ')}</span>
                        )}
                        {ev.form_url && (
                          <a className="cd-evform" href={ev.form_url} target="_blank" rel="noopener noreferrer"
                            aria-label={`${ev.name}: go to Google Form for Round 1, in a new tab`}>
                            Go to Google Form for Round 1
                          </a>
                        )}
                      </div>
                      <span className={`cd-pill is-${ev.status === 'open' && ev.full ? 'full' : ev.status}`}>{ev.status === 'open' && ev.full ? 'Full' : STATUS_LABEL[ev.status] || ev.status}</span>
                      <strong aria-label={`${ev.registered} of your students`}>{ev.registered}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}

      {view === 'forms' && (
        <>
          <header className="cd-head">
            <div>
              <h1>Round 1: Google Forms</h1>
              <p>Round 1 of these events happens online. Register your students here first, then send each team&rsquo;s entry through its form.</p>
            </div>
          </header>
          <section className="cd-panel">{formLinks}</section>
        </>
      )}
    </PortalShell>
  );
}
