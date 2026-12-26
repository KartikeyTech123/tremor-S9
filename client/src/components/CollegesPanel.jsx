// client/src/components/CollegesPanel.jsx
// Staff dashboard tab "Colleges & contingents" for the CP and the PR HOD.
//   Both see: totals, students per event, students per college, every registration
//             with full details (filter by college / event / search), Excel downloads.
//   CP also:  adds the CC codes (typed or pasted as text) (CL / ACL register themselves with one), renames / deletes colleges,
//             changes passwords and removes CL / ACL logins.
//
// In Dashboard.jsx:  <CollegesPanel role={user.role} />  (show the tab for 'cp' and 'pr')

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import StudentDocs from './StudentDocs.jsx';
import { staffCollegesApi, formatDate, STATUS_LABEL } from '../lib/api.js';
import { SITE } from '../config.js';

const EXPORT_URL = '/api/staff/contingent/export.xlsx';
const SIGNUPS_URL = '/api/staff/contingent/signups.xlsx';
// Staff are signed out after 20 idle minutes (1 hour at most). The server then answers 401.
const SESSION_ENDED = 'Your staff session ended. Sign in again to manage colleges.';
const loadError = (err) => (err.status === 401 ? SESSION_ENDED : err.message);
const MIN_PASSWORD = 8;
const cellRow = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' };

// Small line icons (inline, so there is nothing to download)
const ICONS = {
  spark: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  key: 'M14 10a4 4 0 1 0-3.5 4L21 14v3h-3v3h-3v-3l-4-3M7.5 8.5h.01',
  building: 'M4 21V6l8-3 8 3v15M9 21v-5h6v5M8 9h.01M12 9h.01M16 9h.01M8 13h.01M12 13h.01M16 13h.01',
  users: 'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 20v-1a4 4 0 0 0-3-3.9M16 4.2a3.5 3.5 0 0 1 0 6.6',
  cap: 'M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  power: 'M12 3v9M6.4 6.4a8 8 0 1 0 11.2 0'
};
function Icon({ name }) {
  return (
    <svg className="cx-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

// readOnly: Member logins can look and download, but not switch the sign-up mode
export default function CollegesPanel({ role, readOnly = false }) {
  const isCp = role === 'cp';
  const [overview, setOverview] = useState(null);
  const [regs, setRegs] = useState({ rows: [], total: 0, page: 1, page_size: 100 });
  const [filters, setFilters] = useState({ collegeId: '', eventId: '', q: '' });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [codes, setCodes] = useState([]);
  const [mode, setMode] = useState(null); // 'classic' | 'temporary' (CL / ACL sign-up switch)
  const [regsOpen, setRegsOpen] = useState(null); // can CL / ACL add students to events right now?
  const [needDocs, setNeedDocs] = useState(null); // { aadhaar, college_id }: which uploads are asked for
  const [codeFilter, setCodeFilter] = useState('all');
  const [codeSearch, setCodeSearch] = useState('');
  const [pasted, setPasted] = useState('');
  const [uploading, setUploading] = useState(false);
  const stripRef = useRef(null);
  const regsRef = useRef(null);

  const loadOverview = useCallback(async () => {
    try {
      setOverview(await staffCollegesApi('/overview'));
    } catch (err) {
      setError(loadError(err));
    }
  }, []);

  const loadRegs = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page) });
    if (filters.collegeId) qs.set('college_id', filters.collegeId);
    if (filters.eventId) qs.set('event_id', filters.eventId);
    if (filters.q.trim()) qs.set('q', filters.q.trim());
    try {
      setRegs(await staffCollegesApi(`/registrations?${qs}`));
    } catch (err) {
      setError(loadError(err));
    }
  }, [filters, page]);

  const loadCodes = useCallback(async () => {
    try {
      setCodes((await staffCollegesApi('/cc-codes')).codes);
    } catch (err) {
      setError(loadError(err));
    }
  }, []);

  const loadMode = useCallback(async () => {
    try {
      const [m, r, d] = await Promise.all([
        staffCollegesApi('/signup-mode'), staffCollegesApi('/event-registrations'), staffCollegesApi('/required-docs')
      ]);
      setMode(m.mode);
      setRegsOpen(r.open);
      setNeedDocs(d);
    } catch (err) {
      setError(loadError(err));
    }
  }, []);

  useEffect(() => {
    loadOverview();
    loadCodes();
    loadMode();
  }, [loadOverview, loadCodes, loadMode]);

  useEffect(() => {
    const t = setTimeout(loadRegs, 300); // waits while typing in the search box
    return () => clearTimeout(t);
  }, [loadRegs]);

  async function act(task, success) {
    setError('');
    setNotice('');
    try {
      const result = await task();
      setNotice(typeof success === 'function' ? success(result) : success);
      await Promise.all([loadOverview(), loadRegs(), loadCodes()]);
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }

  // The two CL / ACL login types: pressing the one already on does nothing
  async function chooseMode(next) {
    if (!mode || next === mode) return;
    const ask = next === 'temporary'
      ? 'Turn on TEMPORARY login?\n\nCL / ACL will not be asked for a CC code. They get the next CC code in order and the student portal is paused.'
      : 'Turn on NORMAL login?\n\nCL / ACL will need a CC code again and the student portal comes back.';
    if (!window.confirm(ask)) return;
    const r = await act(() => staffCollegesApi('/signup-mode', { method: 'PUT', body: { mode: next } }), next === 'temporary' ? 'Temporary login is ON.' : 'Normal login (CC code) is ON.');
    if (r?.mode) setMode(r.mode);
  }

  async function flipDoc(kind) {
    const label = kind === 'aadhaar' ? 'Aadhaar card' : 'College ID card';
    const next = !needDocs[kind];
    const ask = next
      ? `Ask for the ${label} again?\n\nNew students added in the college portal will need it.`
      : `Stop asking for the ${label}?\n\nIts upload box is hidden in the college portal. Files already uploaded are kept.`;
    if (!window.confirm(ask)) return;
    const r = await act(() => staffCollegesApi('/required-docs', { method: 'PUT', body: { [kind]: next } }), `${label}: ${next ? 'required' : 'not asked for'}.`);
    if (r && typeof r[kind] === 'boolean') setNeedDocs(r);
  }

  async function flipRegs() {
    const next = !regsOpen;
    const ask = next
      ? 'Turn ON event registrations?\n\nCL / ACL can add their students to events again.'
      : 'Turn OFF event registrations?\n\nCL / ACL will not be able to add students to events or take them off. Students and registrations already made stay as they are.';
    if (!window.confirm(ask)) return;
    const r = await act(() => staffCollegesApi('/event-registrations', { method: 'PUT', body: { open: next } }), next ? 'Event registrations are ON.' : 'Event registrations are OFF.');
    if (r && typeof r.open === 'boolean') setRegsOpen(r.open);
  }

  function filterBy(change) {
    setFilters((f) => ({ ...f, ...change }));
    setPage(1);
    regsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- CP actions
  const uploadResult = (r) =>
    `${r.added} new CC code${r.added === 1 ? '' : 's'} added` +
    (r.already_there ? `, ${r.already_there} already there` : '') +
    (r.skipped_count ? `, ${r.skipped_count} skipped (${r.skipped.join(', ')}${r.skipped_count > r.skipped.length ? '…' : ''})` : '') +
    '.';

  async function addPasted(e) {
    e.preventDefault();
    if (!pasted.trim()) {
      setError('Paste at least one CC code.');
      return;
    }
    setUploading(true);
    const r = await act(() => staffCollegesApi('/cc-codes', { method: 'POST', body: { text: pasted } }), uploadResult);
    setUploading(false);
    if (r) setPasted('');
  }

  function deleteCode(code) {
    if (!window.confirm(`Delete the unused CC code ${code}?`)) return;
    act(() => staffCollegesApi(`/cc-codes/${encodeURIComponent(code)}`, { method: 'DELETE' }), `${code} deleted.`);
  }

  function renameCollege(c) {
    // A college from temporary login has only a temporary code: the CP can give it its real CC code here
    let cc_code = c.cc_code;
    if (!cc_code) {
      const given = window.prompt(`CC code for ${c.name}${c.temp_code ? ` (temporary code ${c.temp_code})` : ''}. Leave empty to set it later.`, '');
      if (given === null) return;
      cc_code = given.trim();
    }
    const name = window.prompt('College name', c.name);
    if (name === null) return;
    const city = window.prompt('City', c.city || '');
    if (city === null) return;
    act(() => staffCollegesApi(`/colleges/${c.id}`, { method: 'PUT', body: { cc_code, name, city } }), 'College updated.');
  }

  function deleteCollege(c) {
    const ok = window.confirm(
      `Delete ${c.name}?\n\nThis also deletes its CL / ACL logins, ${c.students} students and ${c.registrations} registrations. This cannot be undone.`
    );
    if (ok) act(() => staffCollegesApi(`/colleges/${c.id}`, { method: 'DELETE' }), `${c.name} deleted.`);
  }

  function resetPassword(acc, college) {
    const password = window.prompt(
      `New password for ${acc.email} (${acc.role.toUpperCase()}, ${college.name}). At least ${MIN_PASSWORD} characters.\nThey will be signed out everywhere.`
    );
    if (password === null) return;
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    act(
      () => staffCollegesApi(`/accounts/${acc.id}/reset-password`, { method: 'POST', body: { password } }),
      `Password changed for ${acc.email}. Share the new password privately.`
    );
  }

  function deleteAccount(acc) {
    if (!window.confirm(`Delete the login ${acc.email}? Their students stay with the college.`)) return;
    act(() => staffCollegesApi(`/accounts/${acc.id}`, { method: 'DELETE' }), 'Login deleted.');
  }

  if (!overview) {
    if (error === SESSION_ENDED) {
      return (
        <div className="glass panel narrow">
          <h3>Signed out</h3>
          <p>{error}</p>
          <a className="btn primary" href={SITE.staffLoginPath || '/'}>Sign in again</a>
        </div>
      );
    }
    return error ? <p className="error">{error}</p> : <p className="status">Loading colleges…</p>;
  }

  const { totals, events, colleges } = overview;
  const pages = Math.max(1, Math.ceil(regs.total / regs.page_size));

  const used = codes.filter((c) => c.college_id);
  // CL / ACL names per college (from the CC code list, so the PR HOD sees them too)
  const leaders = {};
  for (const c of used) {
    leaders[c.college_id] = {
      cl: c.accounts.find((a) => a.role === 'cl')?.name,
      acl: c.accounts.find((a) => a.role === 'acl')?.name
    };
  }
  const leaderPhone = (c, roleId) => c.accounts?.find((a) => a.role === roleId)?.phone || '—';
  const leaderName = (c, roleId) => leaders[c.id]?.[roleId] || c.accounts?.find((a) => a.role === roleId)?.name || '—';
  const stats = {
    codes: codes.length,
    colleges: used.length,
    logins: used.reduce((n, c) => n + c.accounts.length, 0),
    full: used.filter((c) => c.accounts.length >= 2).length
  };
  const temp = mode === 'temporary'; // Temporary login on: hide adding CC codes, show the sign-ups download
  const statusOf = (c) => (!c.college_id ? 'unused' : c.accounts.length >= 2 ? 'full' : 'open');
  const shown = codes.filter((c) => {
    if (temp && statusOf(c) === 'unused') return false; // Temporary login: only the codes given out
    const f = temp && codeFilter === 'unused' ? 'all' : codeFilter;
    if (f !== 'all' && statusOf(c) !== f) return false;
    const q = codeSearch.trim().toLowerCase();
    return !q || c.code.toLowerCase().includes(q) || (c.college || '').toLowerCase().includes(q);
  });
  const strip = (dir) => stripRef.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  const joinedPct = stats.codes ? Math.round((stats.colleges / stats.codes) * 100) : 0;
  const goTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="cx">
      <div className="cx-aurora" aria-hidden="true"><i /><i /><i /></div>

      <nav className="cx-nav" aria-label="Contingents">
        <span className="cx-brand"><Icon name="spark" />TREMOR</span>
        <div className="cx-nav-links">
          <button type="button" onClick={() => goTo('cx-hero')}>Overview</button>
          <button type="button" onClick={() => goTo('cx-codes')}>{temp ? 'Temp codes' : 'CC codes'}</button>
          <button type="button" onClick={() => goTo('cx-colleges')}>Colleges</button>
          <button type="button" onClick={() => goTo('cx-students')}>Students</button>
        </div>
        <a className="cx-btn primary" href={EXPORT_URL}>Excel <Icon name="arrow" /></a>
      </nav>

      <section className="cx-glass cx-mode" aria-label="CL and ACL login type">
        <div>
          <span className={`cx-chip ${mode === 'temporary' ? 'is-temp' : ''}`}>
            <Icon name="key" />{!mode ? 'CL / ACL login' : mode === 'temporary' ? 'Temporary login is ON' : 'Normal login is ON (CC code needed)'}
          </span>
          <p>
            {mode === 'temporary'
              ? 'CL / ACL are not asked for a CC code. Each college gets the next temporary code in order (TC-01, TC-02 …) in a congratulations pop-up. Temporary codes are separate from your CC codes and never use them up. The student portal is paused. Use “Download temporary sign-ups” below to get the list.'
              : 'CL / ACL register with the CC code Team Tremor gave them, then use the full portal: students, documents and event registrations. Use “Download CC code sign-ups” below to get the list.'}
          </p>
        </div>
        <div className="cx-mode-actions">
          <div className="cx-switch" role="group" aria-label="Choose the CL / ACL login">
            <button type="button" className={mode === 'temporary' ? 'on' : ''} aria-pressed={mode === 'temporary'}
              onClick={() => chooseMode('temporary')} disabled={!mode || readOnly}>Temporary login</button>
            <button type="button" className={mode === 'classic' ? 'on' : ''} aria-pressed={mode === 'classic'}
              onClick={() => chooseMode('classic')} disabled={!mode || readOnly}>Normal login (CC code)</button>
          </div>
        </div>
      </section>

      <section className="cx-glass cx-mode" aria-label="Event registrations by colleges">
        <div>
          <span className={`cx-chip ${regsOpen === false ? 'is-off' : ''}`}>
            <Icon name="power" />{regsOpen === null ? 'Event registrations' : regsOpen ? 'Event registrations are ON' : 'Event registrations are OFF'}
          </span>
          <p>
            {regsOpen === false
              ? 'CL / ACL cannot add students to events or take them off. Students and the registrations already made are kept.'
              : 'CL / ACL can add their students to any open event from their portal. Turn this off to stop all event registrations at once.'}
            {mode === 'temporary' && ' (The portal is paused anyway while Temporary login is on.)'}
          </p>
        </div>
        <div className="cx-mode-actions">
          <button type="button" className={`cx-btn ${regsOpen ? 'danger' : 'primary'}`} onClick={flipRegs} disabled={regsOpen === null || readOnly}>
            <Icon name="power" /> {regsOpen === false ? 'Turn on event registrations' : 'Turn off event registrations'}
          </button>
        </div>
      </section>

      <section className="cx-glass cx-mode" aria-label="Documents asked for">
        <div>
          <span className="cx-chip"><Icon name="cap" />Documents</span>
          <p>
            One switch for each document. They apply to every new student added in the college portal. Off = the upload box is hidden. Files already uploaded are kept.
          </p>
        </div>
        <div className="cx-mode-actions cx-docs-switches">
          {[['aadhaar', 'Aadhaar card'], ['college_id', 'College ID card']].map(([kind, label]) => {
            const on = needDocs?.[kind];
            return (
              <button key={kind} type="button" className={`cx-btn ${on === false ? 'danger' : 'primary'}`}
                onClick={() => flipDoc(kind)} disabled={!needDocs || readOnly} aria-pressed={on === true}>
                {label}: {needDocs ? (on ? 'Required' : 'Off') : '…'}
              </button>
            );
          })}
        </div>
      </section>

      <section className="cx-hero" id="cx-hero">
        <div className="cx-glass cx-headline">
          {temp ? (
            <>
              <span className="cx-chip is-temp"><Icon name="key" />Temporary login</span>
              <h2>NO CODE NEEDED.<br /><em>AUTO CODES.</em></h2>
              <p>
                CL / ACL register with their college name only. The first one from a college gets the next temporary
                code (TC-01, TC-02 …) and the second one joins the same code. These are separate from the CC codes:
                switch to Normal login to see and add CC codes.
              </p>
              <a className="cx-btn primary" href={`${SIGNUPS_URL}?kind=temp`}><Icon name="download" /> Download temporary sign-ups (Excel)</a>
            </>
          ) : (
            <>
              <span className="cx-chip"><Icon name="key" />CL &amp; ACL registration</span>
              <h2>ONE CODE.<br /><em>TWO LEADERS.</em></h2>
              <p>
                Add the CC codes here. A CL and an ACL register themselves with a code, and every code allows two logins only.
              </p>
              {/* Every college that registered with a CC code: college name, city, CL and ACL name / phone / email, students */}
              <a className="cx-btn primary" href={`${SIGNUPS_URL}?kind=cc`}><Icon name="download" /> Download CC code sign-ups (Excel)</a>
            </>
          )}
          {temp ? null : isCp ? (
            <form className="cx-add" onSubmit={addPasted}>
              <label htmlFor="cx-paste" className="sr-only">CC codes</label>
              <textarea
                id="cx-paste"
                rows={2}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="Type or paste CC codes: CC-01, CC-02, CC-03…"
              />
              <button type="submit" className="cx-btn primary" disabled={uploading}>
                {uploading ? 'Adding…' : 'Add codes'} <Icon name="arrow" />
              </button>
            </form>
          ) : (
            <p className="cx-note">Only the Chairperson adds CC codes. You can see every code and college here.</p>
          )}
          {error && <p className="cx-msg is-error" role="alert">{error}</p>}
          {notice && <p className="cx-msg" role="status">{notice}</p>}
          <svg className="cx-wave" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="cxw" x1="0" x2="1">
                <stop offset="0" stopColor="#234472" /><stop offset=".4" stopColor="#3E9FE5" />
                <stop offset=".7" stopColor="#8ECFE8" /><stop offset="1" stopColor="#2B6CB0" />
              </linearGradient>
            </defs>
            <path d="M0 80 C80 20 160 120 260 70 S440 10 600 60 V120 H0Z" fill="url(#cxw)" opacity=".55" />
            <path d="M0 95 C120 50 200 125 320 85 S500 40 600 90 V120 H0Z" fill="url(#cxw)" opacity=".35" />
          </svg>
        </div>

        <div className="cx-glass cx-ring-card">
          <h3>Colleges joined</h3>
          <div className="cx-ring" style={{ '--p': joinedPct }} role="img" aria-label={`${joinedPct} percent of CC codes are in use`}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <defs>
                <linearGradient id="cxr" x1="0" x2="1" y1="0" y2="1">
                  <stop offset="0" stopColor="#8ECFE8" /><stop offset="1" stopColor="#2B6CB0" />
                </linearGradient>
              </defs>
              <circle cx="60" cy="60" r="50" className="cx-ring-bg" />
              <circle cx="60" cy="60" r="50" className="cx-ring-fg" pathLength="100" />
            </svg>
            <b>{joinedPct}%</b>
            <span>in use</span>
          </div>
          <p>{stats.colleges} / {stats.codes} codes</p>
        </div>

        <div className="cx-glass cx-statbar" aria-label="Summary">
          <div><Icon name="key" /><span>{temp ? 'Temp codes' : 'CC codes'}</span><b>{stats.codes}</b></div>
          <div><Icon name="building" /><span>Colleges</span><b>{stats.colleges}</b></div>
          <div><Icon name="users" /><span>Logins</span><b>{stats.logins}</b></div>
          <div><Icon name="cap" /><span>Students</span><b>{totals.students}</b></div>
        </div>
      </section>

      <section className="cx-codes" id="cx-codes">
        <div className="cx-codes-head">
          <h3>{temp ? 'Temporary codes given out' : 'CC codes'} <small>{shown.length}</small></h3>
          <div className="cx-tags" role="group" aria-label="Filter codes">
            {[['all', 'All'], ...(temp ? [] : [['unused', 'Unused']]), ['open', '1 of 2'], ['full', 'Full']].map(([id, label]) => (
              <button key={id} type="button" className={codeFilter === id ? 'is-on' : ''} onClick={() => setCodeFilter(id)}>
                {label}
              </button>
            ))}
          </div>
          <label className="cx-search">
            <Icon name="search" />
            <input
              type="search"
              placeholder="Search a code or college"
              value={codeSearch}
              onChange={(e) => setCodeSearch(e.target.value)}
              aria-label="Search a code or college"
            />
          </label>
        </div>

        {codes.length === 0 ? (
          <p className="muted">
            {temp ? 'No college has signed up yet. Temporary codes appear here as CL / ACL register.' : `No CC codes yet.${isCp ? ' Add the first ones above.' : ''}`}
          </p>
        ) : shown.length === 0 ? (
          <p className="muted">No codes match.</p>
        ) : (
          <div className="cx-strip-wrap">
            <button type="button" className="cx-arrow" aria-label="Scroll left" onClick={() => strip(-1)}>‹</button>
            <div className="cx-strip" ref={stripRef}>
              {shown.slice(0, 60).map((c) => {
                const st = statusOf(c);
                const cl = c.accounts.find((a) => a.role === 'cl');
                const acl = c.accounts.find((a) => a.role === 'acl');
                return (
                  <article key={c.code} className={`cx-glass cx-code is-${st}`} tabIndex={0}>
                    <span className="cx-state">{st === 'unused' ? 'Unused' : st === 'full' ? 'Full' : '1 of 2'}</span>
                    <h4>{c.code}</h4>
                    <p className="cx-college">{c.college || 'Waiting for a CL / ACL'}</p>
                    <div className="cx-slots">
                      <span className={cl ? 'is-filled' : ''}>CL</span>
                      <span className={acl ? 'is-filled' : ''}>ACL</span>
                    </div>
                    {(cl || acl) && (
                      <dl className="cx-leaders">
                        <div><dt>CL</dt><dd>{cl?.name || '—'}{cl?.phone && <small>{cl.phone}</small>}</dd></div>
                        <div><dt>ACL</dt><dd>{acl?.name || '—'}{acl?.phone && <small>{acl.phone}</small>}</dd></div>
                      </dl>
                    )}
                    {c.college_id ? (
                      <button type="button" className="cx-link" onClick={() => filterBy({ collegeId: String(c.college_id), eventId: '' })}>
                        {c.students} student{c.students === 1 ? '' : 's'} <Icon name="arrow" />
                      </button>
                    ) : isCp && !temp ? (
                      <button type="button" className="cx-link" onClick={() => deleteCode(c.code)}>Delete code</button>
                    ) : null}
                  </article>
                );
              })}
            </div>
            <button type="button" className="cx-arrow" aria-label="Scroll right" onClick={() => strip(1)}>›</button>
          </div>
        )}
        {shown.length > 60 && <p className="muted small">Showing the first 60. Use the search to find a code.</p>}
      </section>

      <div className="glass panel cx-card">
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
                <th>Teams</th>
                <th>Colleges</th>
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
                  <td>{ev.teams || '—'}</td>
                  <td>{ev.colleges}</td>
                  <td>
                    {ev.registered > 0 && (
                      <button type="button" className="btn" onClick={() => filterBy({ eventId: String(ev.id), collegeId: '' })}>
                        View names
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="glass panel cx-card" id="cx-colleges">
        <h3>Registered colleges ({colleges.length})</h3>
        {colleges.length === 0 ? (
          <p className="muted">No college has registered yet. Colleges appear here once a CL or ACL registers with a CC code.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>CC code</th>
                  <th>College</th>
                  <th>City</th>
                  <th>CL name</th>
                  <th>ACL name</th>
                  {isCp && <th>CL phone</th>}
                  {isCp && <th>ACL phone</th>}
                  <th>Students</th>
                  <th>Registrations</th>
                  {isCp && <th>CL / ACL logins</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {colleges.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.cc_code ? <b>{c.cc_code}</b> : <span className="muted small">Not set · Edit</span>}
                      {c.temp_code && <div className="muted small" title="Temporary login code">Temp: {c.temp_code}</div>}
                    </td>
                    <td>{c.name}</td>
                    <td>{c.city || '—'}</td>
                    <td>{leaderName(c, 'cl')}</td>
                    <td>{leaderName(c, 'acl')}</td>
                    {isCp && <td>{leaderPhone(c, 'cl')}</td>}
                    {isCp && <td>{leaderPhone(c, 'acl')}</td>}
                    <td>{c.students}</td>
                    <td>{c.registrations}</td>
                    {isCp && (
                      <td>
                        {(c.accounts || []).length === 0 ? (
                          <span className="muted small">None yet</span>
                        ) : (
                          c.accounts.map((a) => (
                            <div key={a.id} style={{ ...cellRow, marginBottom: 6 }}>
                              <span className="pill">{a.role.toUpperCase()}</span>
                              <span className="small">
                                {a.name} · {a.email}{a.phone ? ` · ${a.phone}` : ''}
                                {a.last_login_at ? ` · last in ${formatDate(a.last_login_at)}` : ' · never signed in'}
                              </span>
                              <button type="button" className="btn" onClick={() => resetPassword(a, c)}>
                                Change password
                              </button>
                              <button type="button" className="btn" onClick={() => deleteAccount(a)}>
                                Delete
                              </button>
                            </div>
                          ))
                        )}
                      </td>
                    )}
                    <td>
                      <div style={cellRow}>
                        <button type="button" className="btn" onClick={() => filterBy({ collegeId: String(c.id), eventId: '' })}>
                          View students
                        </button>
                        <a className="btn" href={`${EXPORT_URL}?college_id=${c.id}`}>
                          Excel
                        </a>
                        {isCp && (
                          <>
                            <button type="button" className="btn" onClick={() => renameCollege(c)}>
                              Edit
                            </button>
                            <button type="button" className="btn" onClick={() => deleteCollege(c)}>
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="glass panel cx-card" id="cx-students" ref={regsRef}>
        <h3>Registered students ({regs.total})</h3>
        <div className="search">
          <select
            value={filters.collegeId}
            onChange={(e) => filterBy({ collegeId: e.target.value })}
            style={{ maxWidth: 260 }}
            aria-label="Filter by college"
          >
            <option value="">All colleges</option>
            {colleges.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.cc_code || c.temp_code ? `${c.cc_code || c.temp_code} · ${c.name}` : c.name}
              </option>
            ))}
          </select>
          <select
            value={filters.eventId}
            onChange={(e) => filterBy({ eventId: e.target.value })}
            style={{ maxWidth: 240 }}
            aria-label="Filter by event"
          >
            <option value="">All events</option>
            {events.map((ev) => (
              <option key={ev.id} value={String(ev.id)}>
                {ev.name}
              </option>
            ))}
          </select>
          <input
            type="search"
            placeholder="Search student, phone, email, college, CC code…"
            value={filters.q}
            onChange={(e) => {
              setFilters((f) => ({ ...f, q: e.target.value }));
              setPage(1);
            }}
          />
          {filters.collegeId && (
            <a className="btn" href={`${EXPORT_URL}?college_id=${filters.collegeId}`}>
              Excel for this college
            </a>
          )}
        </div>

        {regs.rows.length === 0 ? (
          <p className="muted">No registrations match.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>CC code</th>
                  <th>College</th>
                  <th>Event</th>
                  <th>Team</th>
                  <th>Student</th>
                  <th>Documents</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Dept</th>
                  <th>Year</th>
                  <th>Age</th>
                  <th>Registered by</th>
                  <th>On</th>
                </tr>
              </thead>
              <tbody>
                {regs.rows.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.cc_code || '—'}</b></td>
                    <td>{r.college}</td>
                    <td>{r.event}</td>
                    <td>{r.team ? `Team ${r.team}` : '—'}</td>
                    <td>{r.full_name}</td>
                    <td>
                      <StudentDocs baseUrl={`/api/staff/contingent/students/${r.student_id}/docs`} student={r} />
                    </td>
                    <td>{r.phone || '—'}</td>
                    <td>{r.email || '—'}</td>
                    <td>{r.department || '—'}</td>
                    <td>{r.year || '—'}</td>
                    <td>{r.age ?? '—'}</td>
                    <td>{r.added_by_name ? `${r.added_by_name} (${String(r.added_by_role).toUpperCase()})` : '—'}</td>
                    <td>{formatDate(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <div className="row" style={{ alignItems: 'center' }}>
            <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span className="small">
              Page {page} of {pages}
            </span>
            <button type="button" className="btn" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        )}
      </div>
      {createPortal(
        <nav className="cx-dock" aria-label="Jump to">
          <button type="button" onClick={() => goTo('cx-codes')}><Icon name="key" /><span>Codes</span></button>
          <button type="button" onClick={() => goTo('cx-colleges')}><Icon name="building" /><span>Colleges</span></button>
          <button type="button" className="cx-orb" aria-label="Back to top" onClick={() => goTo('cx-hero')}><Icon name="spark" /></button>
          <button type="button" onClick={() => goTo('cx-students')}><Icon name="cap" /><span>Students</span></button>
          <a href={EXPORT_URL}><Icon name="download" /><span>Excel</span></a>
        </nav>,
        document.body
      )}
    </div>
  );
}