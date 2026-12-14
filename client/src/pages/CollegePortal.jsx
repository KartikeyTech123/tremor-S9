// client/src/pages/CollegePortal.jsx
// Contingent dashboard for a signed-in CL / ACL (route: /college).
// Shows totals and students per event, and one form to register a student: their details,
// documents and the events they take part in (the "Events" box). Below it, the 10 students
// added most recently (edit, delete, take off an event); every student is in the Excel file.
// Uses only the college login, never staff.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collegeApi, formatDate, STATUS_LABEL } from '../lib/api.js';
import { SITE } from '../config.js';
import { CATEGORIES } from '../eventsData.js';
import StudentDocs from '../components/StudentDocs.jsx';

const EMPTY = { full_name: '', phone: '', email: '', department: '', year: '', age: '' };
const NO_FILES = { aadhaar: null, college_id: null };
const MAX_FILE_MB = 5;
const FILE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const DOC_LABEL = { aadhaar: 'Aadhaar card', college_id: 'College ID card' };
const RECENT = 10; // students shown on the page; the rest are in the Excel file
const EXCEL_URL = '/api/college/export.xlsx';
const chip = { display: 'inline-flex', alignItems: 'center', gap: 6, margin: '0 6px 4px 0' };
const chipX = { background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: 0, fontSize: '1rem' };
const cellRow = { display: 'flex', gap: 6, alignItems: 'center' };
const catLabel = (cat) => CATEGORIES[cat]?.label || cat || 'Other';

export default function CollegePortal() {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [paused, setPaused] = useState(false); // temporary sign-up mode: only the CC code is shown
  const [totals, setTotals] = useState(null);
  const [events, setEvents] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [picks, setPicks] = useState(() => new Set()); // event ids ticked in the Events box
  const [editingId, setEditingId] = useState(null);
  const [files, setFiles] = useState(NO_FILES);
  const [fileKey, setFileKey] = useState(0); // changing it clears the file boxes
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);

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
    return [...groups.entries()];
  }, [openEvents]);
  const editing = useMemo(() => students.find((s) => s.id === editingId) || null, [students, editingId]);
  // Newest first; only the latest few are shown here
  const recent = useMemo(
    () => [...students].sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id).slice(0, RECENT),
    [students]
  );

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
    if (editingId) {
      // Details first, then the events that were ticked or unticked (only open events can change)
      const before = new Set((editing?.registrations || []).map((r) => String(r.event_id)));
      const added = [...picks].filter((id) => !before.has(id));
      const removed = [...before].filter((id) => openIds.has(id) && !picks.has(id));
      ok = await act(async () => {
        await collegeApi(`/students/${editingId}`, { method: 'PUT', form: fd });
        for (const id of added) await collegeApi(`/students/${editingId}/registrations`, { method: 'POST', body: { event_id: id } });
        for (const id of removed) await collegeApi(`/students/${editingId}/registrations/${id}`, { method: 'DELETE' });
      }, 'Student updated.');
    } else {
      fd.append('event_ids', [...picks].join(','));
      const name = form.full_name.trim();
      ok = await act(
        () => collegeApi('/students', { method: 'POST', form: fd }),
        (r) => (r?.events?.length ? `${name} registered for ${r.events.join(', ')}.` : `${name} added.`)
      );
    }
    setSaving(false);
    if (ok) resetForm();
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
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
              {me.college.name} · signed in as {me.account.name} ({me.account.role.toUpperCase()})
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

  return (
    <section className="page-shell">
      <div className="page-inner">
        <header className="page-hero">
          <p className="eyebrow">
            {me.college.cc_code ? `CC code: ${me.college.cc_code}` : me.college.name}
          </p>
          <h1>Contingent Dashboard</h1>
          <p className="lead">
            {me.college.name} · signed in as {me.account.name} ({me.account.role.toUpperCase()})
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn primary" href={EXCEL_URL}>
              Download Excel
            </a>
            <button type="button" className="btn" onClick={signOut}>
              Sign out
            </button>
          </div>
        </header>

        <div className="stat-grid">
          <div className="stat">
            <b>{totals.students}</b>
            <span>Students added</span>
          </div>
          <div className="stat">
            <b>{totals.students_in_events}</b>
            <span>Students in events</span>
          </div>
          <div className="stat">
            <b>{totals.registrations}</b>
            <span>Total registrations</span>
          </div>
          <div className="stat">
            <b>{totals.events_entered}</b>
            <span>Events entered</span>
          </div>
        </div>

        {formEvents.length > 0 && (
          <div className="glass panel">
            <h3>Round 1: Google Forms</h3>
            <p className="muted small">
              These events start with an online round. Register your students below, and send each team&rsquo;s entry through its form.
            </p>
            <div className="gf-links">
              {formEvents.map((ev) => (
                <div className="item" key={ev.id}>
                  <h4 className="gf-name">{ev.name}</h4>
                  <a className="btn" href={ev.form_url} target="_blank" rel="noopener noreferrer"
                    aria-label={`Open the Google Form for ${ev.name}, in a new tab`}>
                    Open the Google Form
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="glass panel">
          <h3>Students per event</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Category</th>
                  <th>Date</th>
                  <th>Registration</th>
                  <th>Students</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td>{ev.name}</td>
                    <td>{catLabel(ev.category)}</td>
                    <td>{formatDate(ev.event_date)}</td>
                    <td>
                      <span className="pill">{STATUS_LABEL[ev.status] || ev.status}</span>
                    </td>
                    <td>{ev.registered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass panel" ref={formRef}>
          <h3>{editing ? `Edit ${editing.full_name}` : 'Register a student'}</h3>
          <form className="form" onSubmit={saveStudent} noValidate>
            <div className="grid2">
              <label>
                Full name *
                <input value={form.full_name} onChange={setField('full_name')} maxLength={100} required />
              </label>
              <label>
                Phone
                <input type="tel" inputMode="tel" value={form.phone} onChange={setField('phone')} maxLength={20} />
              </label>
              <label>
                Email
                <input type="email" value={form.email} onChange={setField('email')} maxLength={254} />
              </label>
              <label>
                Department
                <input value={form.department} onChange={setField('department')} maxLength={80} placeholder="e.g. BMS" />
              </label>
              <label>
                Year
                <input value={form.year} onChange={setField('year')} maxLength={20} placeholder="e.g. SY" />
              </label>
              <label>
                Age
                <input type="number" min={10} max={100} value={form.age} onChange={setField('age')} />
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
              <p className="muted small">Photo (JPG or PNG) or PDF, up to {MAX_FILE_MB} MB each. Only your college and the organising committee can see these.</p>
            )}

            {/* The Events box: tick every event this student takes part in */}
            <fieldset className="cp-events">
              <legend>Events {editingId || !openEvents.length ? '' : '*'}</legend>
              {openEvents.length === 0 ? (
                <p className="muted small">
                  {regsOpen
                    ? 'Event registration has not opened yet. You can add your students now and pick their events once events open.'
                    : 'Event registrations are closed right now. Your students and the registrations already made are saved. Team Tremor will let you know when they open again.'}
                </p>
              ) : (
                <>
                  <p className="muted small">Tick every event this student takes part in ({picks.size} ticked).</p>
                  {openByCat.map(([cat, list]) => (
                    <div className="cp-events-group" key={cat}>
                      <span className="cp-events-cat">{cat}</span>
                      <div className="cp-events-list">
                        {list.map((ev) => {
                          const id = String(ev.id);
                          return (
                            <label key={id} className={`cp-event${picks.has(id) ? ' is-on' : ''}`}>
                              <input type="checkbox" checked={picks.has(id)} onChange={() => togglePick(id)} />
                              {ev.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {fixedRegs.length > 0 && (
                <p className="muted small">
                  Also in (can&rsquo;t be changed right now): {fixedRegs.map((r) => r.event_name).join(', ')}
                </p>
              )}
            </fieldset>

            <div className="row">
              <button className="btn primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Register student'}
              </button>
              {editingId && (
                <button type="button" className="btn" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="status" role="status">
                {notice}
              </p>
            )}
          </form>
        </div>

        <div className="glass panel">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>
              Recently registered {students.length > RECENT ? `(latest ${RECENT} of ${students.length})` : `(${students.length})`}
            </h3>
            <a className="btn" href={EXCEL_URL}>
              {students.length > RECENT ? `All ${students.length} students in Excel` : 'Download Excel'}
            </a>
          </div>
          {!editingId && (error || notice) && (
            <p className={error ? 'error' : 'status'} role={error ? 'alert' : 'status'}>{error || notice}</p>
          )}

          {recent.length === 0 ? (
            <p className="muted">No students yet. Register your first student above.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Dept / Year</th>
                    <th>Documents</th>
                    <th>Events</th>
                    <th>Added</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((s) => (
                    <tr key={s.id}>
                      <td>{s.full_name}</td>
                      <td>{s.phone || '—'}</td>
                      <td>{s.email || '—'}</td>
                      <td>{[s.department, s.year].filter(Boolean).join(' · ') || '—'}</td>
                      <td>
                        <StudentDocs baseUrl={`/api/college/students/${s.id}/docs`} student={s} />
                      </td>
                      <td>
                        {s.registrations.length === 0 ? (
                          <span className="muted">None</span>
                        ) : (
                          s.registrations.map((r) => (
                            <span key={r.event_id} className="pill" style={chip}>
                              {r.event_name}
                              {openIds.has(String(r.event_id)) && (
                                <button
                                  type="button"
                                  style={chipX}
                                  aria-label={`Remove ${s.full_name} from ${r.event_name}`}
                                  onClick={() => unregister(s, r)}
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))
                        )}
                      </td>
                      <td>{formatDate(s.created_at)}</td>
                      <td>
                        <div style={cellRow}>
                          <button type="button" className="btn" onClick={() => startEdit(s)}>
                            Edit
                          </button>
                          <button type="button" className="btn" onClick={() => removeStudent(s)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {students.length > RECENT && (
            <p className="muted small">
              Only the {RECENT} most recent students are shown here. The Excel file has every student and every event registration.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
