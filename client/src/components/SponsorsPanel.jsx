// client/src/components/SponsorsPanel.jsx
// Staff dashboard tab "Sponsors" (CP and Marketing): add a sponsor with its logo, change its tier, name, partner title, position
// or logo, take the logo away, delete it. Everything shows on the Sponsors page (pages/Sponsors.jsx) at once.
// Logos: JPG, PNG or WEBP up to 2 MB (the server checks; no SVG). A wide logo on a clear background looks best.
// Server side: "/sponsors" in server/src/routes/staff.js (uploads/sponsors).

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { SPONSOR_TIERS } from '../sponsorTiers.js';

const LOGO_MB = 2;
const LOGO_TYPES = 'image/png,image/jpeg,image/webp';

// A chosen logo file: checked here first so the person hears at once what is wrong
function checkLogo(file) {
  if (!file) return '';
  if (!LOGO_TYPES.split(',').includes(file.type)) return 'Choose a PNG, JPG or WEBP logo.';
  if (file.size > LOGO_MB * 1024 * 1024) return `The logo must be ${LOGO_MB} MB or smaller.`;
  return '';
}

// A preview address for a chosen file, freed again when it changes
function usePreview(file) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

function LogoBox({ src, name }) {
  return (
    <span className="sp-logo-box">
      {src ? <img src={src} alt="" /> : <span className="sp-logo-none">{(name || '?').charAt(0)}</span>}
    </span>
  );
}

// ---------- Add a sponsor ----------
function AddSponsor({ onDone }) {
  const [f, setF] = useState({ tier: SPONSOR_TIERS[0], name: '', role: '', sort: '' });
  const [file, setFile] = useState(null);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(0); // clears the file box after adding
  const preview = usePreview(file);

  const add = async (e) => {
    e.preventDefault();
    const bad = checkLogo(file);
    if (bad) return setMsg({ ok: false, text: bad });
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('tier', f.tier);
      fd.append('name', f.name.trim());
      fd.append('role', f.role.trim());
      fd.append('sort', f.sort);
      if (file) fd.append('logo', file, file.name);
      await api('/staff/sponsors', { method: 'POST', form: fd });
      setMsg({ ok: true, text: `${f.name.trim()} added. It is on the Sponsors page now.` });
      setF({ ...f, name: '', role: '', sort: '' });
      setFile(null);
      setKey((k) => k + 1);
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="item form sp-add" onSubmit={add}>
      <h3 className="sp-add-title">Add a sponsor</h3>
      <div className="sp-add-grid">
        <LogoBox src={preview} name={f.name} />
        <div className="grid2">
          <label>Tier
            <select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })} disabled={busy}>
              {SPONSOR_TIERS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>Company name
            <input required maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} disabled={busy} />
          </label>
          <label>Partner title <span className="muted small">(optional, e.g. Snack Partner)</span>
            <input maxLength={60} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} disabled={busy} />
          </label>
          <label>Logo (PNG, JPG or WEBP, up to {LOGO_MB} MB)
            <input key={key} type="file" accept={LOGO_TYPES} disabled={busy}
              onChange={(e) => { const x = e.target.files[0] || null; setFile(x); setMsg(checkLogo(x) ? { ok: false, text: checkLogo(x) } : null); }} />
          </label>
          <label>Position <span className="muted small">(optional: 1 comes first in its tier)</span>
            <input type="number" min="0" max="999" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} disabled={busy} />
          </label>
        </div>
      </div>
      <button className="btn primary" disabled={busy}>{busy ? 'Adding…' : 'Add sponsor'}</button>
      {msg && <p className={msg.ok ? 'status' : 'error'} role="status">{msg.text}</p>}
    </form>
  );
}

// ---------- One sponsor: change or delete ----------
function SponsorRow({ s, readOnly, onDone }) {
  const [f, setF] = useState({ tier: s.tier, name: s.name, role: s.role || '', sort: s.sort ?? '' });
  const [file, setFile] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(0);
  const preview = usePreview(file);

  const changed = f.tier !== s.tier || f.name.trim() !== s.name || f.role.trim() !== (s.role || '') || String(f.sort) !== String(s.sort ?? '') || Boolean(file) || removeLogo;
  const tiers = SPONSOR_TIERS.includes(s.tier) ? SPONSOR_TIERS : [s.tier, ...SPONSOR_TIERS];
  const shownLogo = preview || (removeLogo ? '' : s.logo_url);

  const save = async () => {
    const bad = checkLogo(file);
    if (bad) return setMsg({ ok: false, text: bad });
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('tier', f.tier);
      fd.append('name', f.name.trim());
      fd.append('role', f.role.trim());
      fd.append('sort', String(f.sort));
      if (file) fd.append('logo', file, file.name);
      else if (removeLogo) fd.append('remove_logo', '1');
      await api(`/staff/sponsors/${s.id}`, { method: 'PUT', form: fd });
      setFile(null);
      setRemoveLogo(false);
      setKey((k) => k + 1);
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Remove ${s.name} from the Sponsors page? Its logo is deleted too.`)) return;
    setBusy(true);
    try {
      await api(`/staff/sponsors/${s.id}`, { method: 'DELETE' });
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
      setBusy(false);
    }
  };

  return (
    <div className={`item sp-row${changed ? ' is-changed' : ''}`}>
      <LogoBox src={shownLogo} name={f.name} />
      <fieldset className="sp-row-fields" disabled={readOnly || busy}>
        <div className="sp-row-grid">
          <label>Tier
            <select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}>
              {tiers.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>Company name
            <input maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </label>
          <label>Partner title
            <input maxLength={60} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} />
          </label>
          <label>Position
            <input type="number" min="0" max="999" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} />
          </label>
        </div>
        {!readOnly && (
          <div className="sp-row-actions">
            <label className="btn sp-file">
              {s.logo_url || file ? 'Change logo' : 'Add logo'}
              <input key={key} type="file" accept={LOGO_TYPES}
                onChange={(e) => { const x = e.target.files[0] || null; setFile(x); setRemoveLogo(false); setMsg(checkLogo(x) ? { ok: false, text: checkLogo(x) } : null); }} />
            </label>
            {(s.logo_url || file) && !removeLogo && (
              <button type="button" className="btn" onClick={() => { setFile(null); setKey((k) => k + 1); setRemoveLogo(Boolean(s.logo_url)); }}>
                Remove logo
              </button>
            )}
            <button type="button" className="btn primary" disabled={!changed || !f.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn sp-delete" onClick={remove}>Delete</button>
          </div>
        )}
        {changed && !msg && <p className="muted small">Not saved yet.</p>}
        {msg && <p className={msg.ok ? 'status' : 'error'} role="status">{msg.text}</p>}
      </fieldset>
    </div>
  );
}

export default function SponsorsPanel({ readOnly }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/staff/sponsors').then((r) => { setRows(r); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  if (!rows) return err ? <p className="error">{err}</p> : <p className="muted">Loading…</p>;
  const tiers = [...SPONSOR_TIERS, ...new Set(rows.map((r) => r.tier).filter((t) => !SPONSOR_TIERS.includes(t)))];

  return (
    <div className="list sp-panel">
      <p className="muted small">
        Sponsors show on the <Link to="/sponsors" target="_blank">Sponsors page</Link> in tiers. A tier with nobody in it
        shows &ldquo;Coming soon&rdquo; (Title Sponsor and Partners stay hidden until they have someone). Logos look best wide, on a clear (transparent) background.
      </p>
      {!readOnly && <AddSponsor onDone={load} />}
      {err && <p className="error">{err}</p>}
      {tiers.map((t) => {
        const list = rows.filter((r) => r.tier === t);
        return (
          <section key={t} className="sp-tier-group" aria-label={t}>
            <h3 className="sp-tier-name">{t} <span className="muted small">{list.length || 'none yet'}</span></h3>
            {list.map((s) => <SponsorRow key={`${s.id}:${s.tier}:${s.name}:${s.role}:${s.sort}:${s.logo_url}`} s={s} readOnly={readOnly} onDone={load} />)}
          </section>
        );
      })}
    </div>
  );
}
