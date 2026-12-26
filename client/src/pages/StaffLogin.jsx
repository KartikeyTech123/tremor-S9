import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageShell from '../components/PageShell.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { api } from '../lib/api.js';
import { useAuth, STAFF_ROLES as STAFF } from '../lib/auth.jsx';

// Never linked anywhere. Its address is the secret SITE.staffLoginPath (see config.js).
// It opens only in trusted browsers (server/src/staffSecurity.js). Two steps:
//   1. email + password
//   2. the 6-digit code from Google Authenticator. The first time, the page shows a setup key to add
//      Tremor Core to the app (on a phone, "Add to Authenticator" does it in one tap), then asks for a code.

const sixDigits = (v) => v.replace(/\D/g, '').slice(0, 6);

export default function StaffLogin() {
  const { setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [step, setStep] = useState(null); // null = password, then { kind: 'code' | 'setup', ticket, secret?, otpauth? }
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const enter = async (user) => {
    if (!STAFF.includes(user.role)) {
      await logout();
      setMsg('This login is for the Tremor team only.');
      return;
    }
    setUser(user);
    navigate('/dashboard');
  };

  const run = async (task) => {
    setBusy(true);
    setMsg('');
    try {
      await task();
    } catch (err) {
      setMsg(err.message);
      if (/email and password again/i.test(err.message)) { // the server ended this sign-in: back to step 1
        setStep(null);
        setCode('');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/auth/login', { method: 'POST', body: f });
      setF((x) => ({ ...x, password: '' }));
      setCode('');
      if (r.user) return enter(r.user); // local testing with two-factor off (server/.env STAFF_2FA=off)
      setStep({ kind: r.step, ticket: r.ticket, secret: r.secret, otpauth: r.otpauth });
    });
  };

  const submitCode = (e) => {
    e.preventDefault();
    run(async () => {
      if (code.length !== 6) throw new Error('Enter the 6-digit code from Google Authenticator.');
      const path = step.kind === 'setup' ? '/auth/login/setup' : '/auth/login/code';
      const r = await api(path, { method: 'POST', body: { ticket: step.ticket, code } });
      await enter(r.user);
    });
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(step.secret.replace(/\s/g, ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the key is on screen to type in */
    }
  };

  const back = () => {
    setStep(null);
    setCode('');
    setMsg('');
  };

  return (
    <PageShell className="staff">
      <section className="page-hero">
        <p className="eyebrow">Tremor team</p>
        <h1 className="chrome-text">Core Login</h1>
      </section>

      {!step && (
        <form className="glass form narrow" onSubmit={submitPassword}>
          <label>Team email<input required type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label>Password<PasswordInput required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
          <button className="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Next'}</button>
          {msg && <p className="error" role="alert">{msg}</p>}
        </form>
      )}

      {step && (
        <form className="glass form narrow staff-2fa" onSubmit={submitCode}>
          {step.kind === 'setup' ? (
            <>
              <h2 className="staff-2fa-title">Set up two-factor sign-in</h2>
              <p className="muted small">This is needed once. From now on you sign in with your password and a code from your phone.</p>
              <ol className="staff-2fa-steps">
                <li>Install <b>Google Authenticator</b> on your phone (App Store or Play Store).</li>
                <li>
                  In the app, tap <b>+</b>, then <b>Enter a setup key</b>. Name it <b>Tremor Core</b>, and type this key
                  (time based):
                  <code className="staff-2fa-key">{step.secret}</code>
                  <span className="staff-2fa-actions">
                    <button type="button" className="btn" onClick={copyKey}>{copied ? 'Copied' : 'Copy key'}</button>
                    <a className="btn" href={step.otpauth}>Add to Authenticator</a>
                  </span>
                  <span className="muted small">&ldquo;Add to Authenticator&rdquo; works when this page is open on the same phone.</span>
                </li>
                <li>Type the 6-digit code the app now shows for Tremor Core.</li>
              </ol>
            </>
          ) : (
            <>
              <h2 className="staff-2fa-title">Enter your code</h2>
              <p className="muted small">Open Google Authenticator on your phone and type the 6-digit code shown for <b>Tremor Core</b>.</p>
            </>
          )}
          <label>
            6-digit code
            <input
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(sixDigits(e.target.value))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              className="staff-2fa-code"
            />
          </label>
          <button className="btn primary" disabled={busy}>{busy ? 'Checking…' : step.kind === 'setup' ? 'Turn on and enter dashboard' : 'Enter dashboard'}</button>
          {msg && <p className="error" role="alert">{msg}</p>}
          <p className="muted small">
            Lost your phone? Ask the CP to reset your two-factor sign-in.{' '}
            <button type="button" className="cx-textlink" onClick={back}>Start again</button>
          </p>
        </form>
      )}
    </PageShell>
  );
}
