import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { api } from '../lib/api.js';
import { useAuth, STAFF_ROLES as STAFF } from '../lib/auth.jsx';

// Never linked anywhere. Its address is the secret SITE.staffLoginPath (see config.js).

export default function StaffLogin() {
  const { setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const r = await api('/auth/login', { method: 'POST', body: f });
      if (!STAFF.includes(r.user.role)) {
        await logout();
        setMsg('This login is for the Tremor team only.');
        return;
      }
      setUser(r.user);
      navigate('/dashboard');
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell className="staff">
      <section className="page-hero">
        <p className="eyebrow">Tremor team</p>
        <h1 className="chrome-text">Staff Login</h1>
      </section>
      <form className="glass form narrow" onSubmit={submit}>
        <label>Team email<input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label>Password<PasswordInput required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <button className="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Enter dashboard'}</button>
        {msg && <p className="error">{msg}</p>}
      </form>
    </PageShell>
  );
}