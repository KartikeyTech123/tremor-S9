// client/src/components/GoogleFormsPanel.jsx
// Staff dashboard tab "Google Forms" for the CP and the PR HOD.
// Round 1 of the Cultural events is online: one switch turns the website's own registration off for
// those events and shows a button to each event's Google Form instead. The links are saved here.
// Server side: "/google-forms" in server/src/routes/Students.js.
//
// In Dashboard.jsx:  <GoogleFormsPanel />  (tab shown to 'cp' and 'pr')

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';

const BASE = '/staff/students/google-forms';

/* One event: its link, Save, and a way to check that the form opens */
function FormRow({ ev, on, readOnly, onSaved }) {
  const [url, setUrl] = useState(ev.form_url);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);
  useEffect(() => { setUrl(ev.form_url); }, [ev.form_url]);
  const changed = url.trim() !== ev.form_url;

  const save = async (value) => {
    setBusy(true);
    setMsg(null);
    try {
      onSaved(await api(`${BASE}/${ev.id}`, { method: 'PUT', body: { form_url: value } }));
      setMsg({ ok: true, text: value.trim() ? 'Link saved.' : 'Link removed.' });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (on && !window.confirm(`Remove the Google Form link for ${ev.name}?\n\nStudents can't enter this event until you add a new link.`)) return;
    save('');
  };

  const state = !ev.form_url ? ['coming_soon', 'No link yet']
    : ev.status !== 'open' ? ['closed', 'Event closed']
      : on ? ['open', 'Live'] : ['coming_soon', 'Ready'];

  return (
    <form className="item gf-row" onSubmit={(e) => { e.preventDefault(); save(url); }}>
      <div className="gf-row-head">
        <h3 className="gf-name">{ev.name}{ev.kind && <small>{ev.kind}</small>}</h3>
        <span className={`pill dash-st-${state[0]}`}>{state[1]}</span>
      </div>
      <label>
        Google Form link
        <input type="text" inputMode="url" value={url} maxLength={1000} placeholder="https://forms.gle/…" autoComplete="off" spellCheck={false}
          onChange={(e) => { setUrl(e.target.value); setMsg(null); }} aria-invalid={msg && !msg.ok ? 'true' : undefined} disabled={readOnly} />
      </label>
      {ev.status !== 'open' && (
        <p className="muted small">This event is not open in the Events &amp; rules tab, so its form is hidden. Set its status to Open there.</p>
      )}
      <div className="gf-actions">
        {!readOnly && <button type="submit" className="btn primary" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save link'}</button>}
        {ev.form_url && !changed && <a className="btn" href={ev.form_url} target="_blank" rel="noopener noreferrer">Open the form</a>}
        {ev.form_url && !readOnly && <button type="button" className="btn" onClick={remove} disabled={busy}>Remove</button>}
        <span className={msg && !msg.ok ? 'error' : 'sx-msg'} role="status">{msg?.text}</span>
      </div>
    </form>
  );
}

export default function GoogleFormsPanel({ readOnly = false }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api(BASE).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading Google Forms…</p>;
  const missing = d.events.filter((e) => !e.form_url);

  const flip = async () => {
    const next = !d.on;
    const ask = next
      ? `Switch Google Forms on for ${d.category} events?\n\nNormal registration for these events goes off, on the Events page and in the CL / ACL portal. Students get a button to the Google Form instead. Everyone already registered is kept.`
        + (missing.length ? `\n\nNo link yet, so nobody can enter: ${missing.map((e) => e.name).join(', ')}.` : '')
      : `Switch Google Forms off?\n\nThe Google Form buttons go away and normal registration for ${d.category} events comes back (unless you closed ${d.category} in the Student registrations tab). The links stay saved.`;
    if (!window.confirm(ask)) return;
    try {
      setD(await api(BASE, { method: 'PUT', body: { on: next } }));
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div className="sx">
      <div className="sx-head gf-head">
        <div>
          <h2 className="sx-title">Google Forms for Round 1</h2>
          <p className="muted small">
            {d.category} events start with an online round. While this is on, students enter through the Google Forms below,
            not through the website. <Link to={`/events?c=${d.cat}`} target="_blank" rel="noopener">See the Events page</Link>
          </p>
        </div>
        <button type="button" className={`sx-switch${d.on ? ' is-on' : ''}`} onClick={flip} aria-pressed={d.on} disabled={readOnly}>
          <span className="sx-knob" aria-hidden="true" />
          {d.on ? 'Google Forms on' : 'Google Forms off'}
        </button>
      </div>

      <p className="gf-state">
        {d.on
          ? `Students see a Google Form button on ${d.category} events. Normal registration for them is off.`
          : `${d.category} events use the website’s normal registration. Add the links first, then switch Google Forms on.`}
      </p>
      {d.on && missing.length > 0 && (
        <p className="alert">No link yet, so students see “opens soon”: {missing.map((e) => e.name).join(', ')}.</p>
      )}
      {err && <p className="error" role="alert">{err}</p>}

      <div className="list">
        {d.events.map((ev) => <FormRow key={ev.id} ev={ev} on={d.on} readOnly={readOnly} onSaved={setD} />)}
      </div>
      <p className="muted small">
        Copy the link students use (Send or Share in Google Forms), not the address of the page where you edit the form.
        Answers are saved in Google, so they don&rsquo;t show in the Student registrations tab.
      </p>
    </div>
  );
}
