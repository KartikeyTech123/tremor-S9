// client/src/pages/CollegePortal.jsx
// Contingent dashboard for a signed-in CL / ACL (route: /college).
// Shows totals and students per event, lets them add / edit / remove students,
// register students for open events (one by one or many at once), and download
// their college's Excel file in one click. Uses only the college login, never staff.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collegeApi, formatDate, STATUS_LABEL } from '../lib/api.js';
import { SITE } from '../config.js';
import StudentDocs from '../components/StudentDocs.jsx';

const EMPTY = { full_name: '', phone: '', email: '', department: '', year: '', age: '' };
const NO_FILES = { aadhaar: null, college_id: null };
const MAX_FILE_MB = 5;
const FILE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const DOC_LABEL = { aadhaar: 'Aadhaar card', college_id: 'College ID card' };
const chip = { display: 'inline-flex', alignItems: 'center', gap: 6, margin: '0 6px 4px 0' };
const chipX = { background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: 0, fontSize: '1rem' };
const cellRow = { display: 'flex', gap: 6, alignItems: 'center' };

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
  const [editingId, setEditingId] = useState(null);
  const [files, setFiles] = useState(NO_FILES);
  const [fileKey, setFileKey] = useState(0); // changing it clears the file boxes
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [bulk, setBulk] = useState({ eventId: '' });
  const [rowReg, setRowReg] = useState({});
  const formRef = useRef(null);
  const listRef = useRef(null);

  const [regsOpen, setRegsOpen] = useState(true); // staff can turn all event registrations off
  const [needDocs, setNeedDocs] = useState({ aadhaar: true, college_id: true }); // which uploads staff ask for
  const openEvents = useMemo(() => (regsOpen ? events.filter((e) => e.status === 'open') : []), [events, regsOpen]);
  const eventById = useMemo(() => new Map(events.map((e) => [String(e.id), e])), [events]);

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
      setSelected((prev) => new Set([...prev].filter((id) => list.some((s) => s.id === id))));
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

  function resetForm() {
    setForm(EMPTY);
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
    }
    setSaving(true);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, String(v ?? '')));
    if (files.aadhaar) fd.append('aadhaar', files.aadhaar);
    if (files.college_id) fd.append('college_id', files.college_id);
    const ok = await act(
      () =>
        editingId
          ? collegeApi(`/students/${editingId}`, { method: 'PUT', form: fd })
          : collegeApi('/students', { method: 'POST', form: fd }),
      editingId ? 'Student updated.' : `${form.full_name.trim()} added.`
    );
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
    setFiles(NO_FILES);
    setFileKey((k) => k + 1);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function cancelEdit() {
    resetForm();
  }

  function removeStudent(s) {
    if (!window.confirm(`Remove ${s.full_name} and all their event registrations?`)) return;
    act(() => collegeApi(`/students/${s.id}`, { method: 'DELETE' }), `${s.full_name} removed.`);
  }

  async function registerOne(s) {
    const pick = rowReg[s.id] || {};
    const ev = eventById.get(String(pick.eventId));
    if (!ev) {
      setError('Choose an event first.');
      return;
    }
    const ok = await act(
      () =>
        collegeApi(`/students/${s.id}/registrations`, {
          method: 'POST',
          body: { event_id: ev.id }
        }),
      `${s.full_name} registered for ${ev.name}.`
    );
    if (ok) setRowReg((r) => ({ ...r, [s.id]: {} }));
  }

  function unregister(s, reg) {
    if (!window.confirm(`Remove ${s.full_name} from ${reg.event_name}?`)) return;
    act(
      () => collegeApi(`/students/${s.id}/registrations/${reg.event_id}`, { method: 'DELETE' }),
      `${s.full_name} removed from ${reg.event_name}.`
    );
  }

  async function registerSelected() {
    const ev = eventById.get(String(bulk.eventId));
    if (!selected.size) {
      setError('Tick the students you want to register.');
      return;
    }
    if (!ev) {
      setError('Choose an event.');
      return;
    }
    const ok = await act(
      () =>
        collegeApi('/registrations/bulk', {
          method: 'POST',
          body: { event_id: ev.id, student_ids: [...selected] }
        }),
      (r) =>
        `${r.added} registered for ${r.event}.` +
        (r.already_registered ? ` ${r.already_registered} were already registered.` : '')
    );
    if (ok) setSelected(new Set());
  }

  function showEvent(eventId) {
    setEventFilter(String(eventId));
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (eventFilter && !s.registrations.some((r) => String(r.event_id) === eventFilter)) return false;
      if (!q) return true;
      return [s.full_name, s.phone, s.email, s.department, s.year].some(
        (v) => v && String(v).toLowerCase().includes(q)
      );
    });
  }, [students, search, eventFilter]);

  const allVisibleSelected = visible.length > 0 && visible.every((s) => selected.has(s.id));

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((s) => next.delete(s.id));
      else visible.forEach((s) => next.add(s.id));
      return next;
    });
  }

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const setField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));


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

  return (
    <section className="page-shell">
      <div className="page-inner">
        <header className="page-hero">
          <p className="eyebrow">
            {me.college.cc_code ? `CC code: ${me.college.cc_code}` : me.college.name}
          </p>
          <h1>Contingent Dashboard</h1>
          <p className="lead">
            Signed in as {me.account.name} ({me.account.role.toUpperCase()})
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn primary" href="/api/college/export.xlsx">
              Download Excel
            </a>
            <button type="button" className="btn" onClick={signOut}>
              Sign out
            </button>
          </div>
        </header>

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
                  <th>Your students</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td>{ev.name}</td>
                    <td>{ev.category || '—'}</td>
                    <td>{formatDate(ev.event_date)}</td>
                    <td>
                      <span className="pill">{STATUS_LABEL[ev.status] || ev.status}</span>
                    </td>
                    <td>{ev.registered}</td>
                    <td>
                      {ev.registered > 0 && (
                        <button type="button" className="btn" onClick={() => showEvent(ev.id)}>
                          Show names
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass panel" ref={formRef}>
          <h3>{editingId ? 'Edit student' : 'Add a student'}</h3>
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
            <div className="row">
              <button className="btn primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add student'}
              </button>
              {editingId && (
                <button type="button" className="btn" onClick={cancelEdit}>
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

        <div className="glass panel" ref={listRef}>
          <h3>Your students ({students.length})</h3>

          <div className="search">
            <input
              type="search"
              placeholder="Search name, phone, email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} style={{ maxWidth: 260 }}>
              <option value="">All students</option>
              {events.map((ev) => (
                <option key={ev.id} value={String(ev.id)}>
                  In {ev.name}
                </option>
              ))}
            </select>
          </div>

          {openEvents.length === 0 ? (
            <p className="muted small">
              {regsOpen
                ? 'Event registration has not opened yet. You can add your students now and register them once events open.'
                : 'Event registrations are closed right now. Your students and the registrations already made are saved. Team Tremor will let you know when they open again.'}
            </p>
          ) : (
            <div className="row" style={{ alignItems: 'center', marginBottom: 14 }}>
              <span className="small">{selected.size} selected</span>
              <select
                value={bulk.eventId}
                onChange={(e) => setBulk({ eventId: e.target.value })}
                style={{ maxWidth: 260 }}
              >
                <option value="">Choose event…</option>
                {openEvents.map((ev) => (
                  <option key={ev.id} value={String(ev.id)}>
                    {ev.name}
                  </option>
                ))}
              </select>
              <button type="button" className="btn primary" onClick={registerSelected} disabled={!selected.size}>
                Register selected
              </button>
            </div>
          )}

          {visible.length === 0 ? (
            <p className="muted">{students.length ? 'No students match.' : 'No students yet. Add your first student above.'}</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all students shown"
                        checked={allVisibleSelected}
                        onChange={toggleAll}
                        style={{ width: 'auto' }}
                      />
                    </th>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Dept</th>
                    <th>Year</th>
                    <th>Age</th>
                    <th>Documents</th>
                    <th>Events</th>
                    <th>Register for</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((s) => {
                    const pick = rowReg[s.id] || {};
                    const available = openEvents.filter(
                      (ev) => !s.registrations.some((r) => String(r.event_id) === String(ev.id))
                    );
                    return (
                      <tr key={s.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Select ${s.full_name}`}
                            checked={selected.has(s.id)}
                            onChange={() => toggleOne(s.id)}
                            style={{ width: 'auto' }}
                          />
                        </td>
                        <td>{s.full_name}</td>
                        <td>{s.phone || '—'}</td>
                        <td>{s.email || '—'}</td>
                        <td>{s.department || '—'}</td>
                        <td>{s.year || '—'}</td>
                        <td>{s.age ?? '—'}</td>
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
                                {regsOpen && (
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
                        <td>
                          {available.length === 0 ? (
                            <span className="muted small">—</span>
                          ) : (
                            <div style={cellRow}>
                              <select
                                value={pick.eventId || ''}
                                onChange={(e) =>
                                  setRowReg((r) => ({ ...r, [s.id]: { eventId: e.target.value } }))
                                }
                                style={{ minWidth: 150 }}
                                aria-label={`Event for ${s.full_name}`}
                              >
                                <option value="">Event…</option>
                                {available.map((ev) => (
                                  <option key={ev.id} value={String(ev.id)}>
                                    {ev.name}
                                  </option>
                                ))}
                              </select>
                              <button type="button" className="btn" onClick={() => registerOne(s)}>
                                Add
                              </button>
                            </div>
                          )}
                        </td>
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}