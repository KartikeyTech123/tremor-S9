// client/src/pages/SignIn.jsx
// CL / ACL sign-in and registration (staff have their own, separate login).
//   /signin    sign in with email + password
//   /register  register as CL or ACL
// Normal mode: the college types the CC code Team Tremor gave it (one code = one CL + one ACL).
// Temporary mode (switched by staff): no CC code is asked. After registering, a "Congratulations"
// pop-up shows the college's CC code (given in order: CC-01, CC-02 ...). Then the CL / ACL goes to /college.

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collegeApi } from '../lib/api.js';
import PasswordInput from '../components/PasswordInput.jsx';
import { useBackground } from '../lib/background.jsx';
import { MEDIA } from '../config.js';

const EMPTY = { role: 'cl', cc_code: '', college_name: '', name: '', email: '', phone: '', password: '', confirm: '' };

// Works on /signin alone: the Sign in / Register switch is local state, so no extra route is needed.
// /signin#register opens the Register tab directly. (/register also works if you added that route.)
export default function SignIn({ mode = 'login' }) {
  const navigate = useNavigate();
  // Background video for this page (videos/contact.mp4)
  const { setVideo } = useBackground();
  useEffect(() => {
    setVideo(MEDIA.signin || null);
    return () => setVideo(null);
  }, [setVideo]);
  const [tab, setTab] = useState(
    mode === 'register' || (typeof window !== 'undefined' && window.location.hash === '#register') ? 'register' : 'login'
  );
  const isRegister = tab === 'register';
  const [forgot, setForgot] = useState(false); // the "Forgot password" steps, in place of the sign-in form
  const switchTab = (next) => {
    setTab(next);
    setForgot(false);
    window.history.replaceState(null, '', next === 'register' ? '#register' : window.location.pathname);
  };
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [signupMode, setSignupMode] = useState('classic'); // 'temporary' = no CC code asked
  const [congrats, setCongrats] = useState(null);          // { code, college, role } after registering
  const needsCode = signupMode !== 'temporary';
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Names are written in capitals (email, phone and password stay exactly as typed)
  const setCaps = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value.toUpperCase() }));

  // Already signed in? Go straight to the dashboard.
  useEffect(() => {
    let alive = true;
    collegeApi('/auth/me')
      .then((d) => {
        if (alive && d?.account) navigate('/college', { replace: true });
      })
      .catch(() => {})
      .finally(() => alive && setChecking(false));
    return () => {
      alive = false;
    };
  }, [navigate]);

  // Which sign-up mode is on? (staff flip it in the dashboard)
  useEffect(() => {
    let alive = true;
    collegeApi('/auth/mode')
      .then((d) => alive && d?.mode && setSignupMode(d.mode))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setError('');
  }, [tab]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!form.email.trim() || !form.password) {
      setError('Enter your email and password.');
      return;
    }
    if (isRegister) {
      if (needsCode && !form.cc_code.trim()) return setError('Enter your CC code.');
      if (form.college_name.trim().length < 3) return setError('Enter your college name.');
      if (form.name.trim().length < 2) return setError(`Enter the ${form.role === 'acl' ? 'ACL' : 'CL'}'s full name.`);
      if (!/^\+?[0-9]{10,15}$/.test(form.phone.replace(/[\s-]/g, ''))) return setError('Enter a valid phone number (10 to 15 digits).');
      if (form.password.length < 8) return setError('Password must be at least 8 characters.');
      if (form.password !== form.confirm) return setError('The two passwords do not match.');
    }
    setBusy(true);
    try {
      if (isRegister) {
        const body = { role: form.role, college_name: form.college_name.trim(), name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password };
        if (needsCode) body.cc_code = form.cc_code.trim();
        const done = await collegeApi('/auth/register', { method: 'POST', body });
        setForm(EMPTY);
        if (done?.congratulations) {
          // Temporary login gives a temporary code (TC-01 ...), unless the college already has a real CC code
          const real = done.college?.cc_code;
          setCongrats({ code: real || done.college?.temp_code, temp: !real, college: done.college?.name, role: done.account?.role });
          return; // the pop-up's button goes on to /college
        }
      } else {
        await collegeApi('/auth/login', { method: 'POST', body: { email: form.email.trim(), password: form.password } });
        setForm(EMPTY);
      }
      navigate('/college', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page-shell">
      <div className="page-inner cx-auth">
        <header className="page-hero">
          <p className="eyebrow">Contingent {isRegister ? 'registration' : 'login'}</p>
          <h1>{isRegister ? 'Register your college' : forgot ? 'Reset your password' : 'CL / ACL Sign In'}</h1>
          <p className="lead">
            {isRegister
              ? needsCode
                ? 'For Contingent Leaders (CL) and Assistant Contingent Leaders (ACL). You need the CC code Team Tremor gave your college. One CC code allows one CL and one ACL.'
                : 'For Contingent Leaders (CL) and Assistant Contingent Leaders (ACL). Register and you will get your college’s CC code For CL MEET straight away. One college has one CL and one ACL.'
              : 'For Contingent Leaders (CL) and Assistant Contingent Leaders (ACL) only.'}
          </p>
        </header>

        <div className="cx-auth-tabs" role="tablist" aria-label="Sign in or register">
          <button type="button" role="tab" aria-selected={!isRegister} className={!isRegister ? 'is-on' : ''} onClick={() => switchTab('login')}>Sign in</button>
          <button type="button" role="tab" aria-selected={isRegister} className={isRegister ? 'is-on' : ''} onClick={() => switchTab('register')}>Register</button>
        </div>

        {forgot && !isRegister ? (
          <ForgotPassword
            startEmail={form.email}
            onBack={() => setForgot(false)}
            onDone={() => navigate('/college', { replace: true })}
          />
        ) : (
        <form className="cx-auth-card" onSubmit={submit} noValidate>
          {isRegister && (
            <>
              <fieldset className="cx-role">
                <legend>I am the</legend>
                {[['cl', 'CL', 'Contingent Leader'], ['acl', 'ACL', 'Assistant Contingent Leader']].map(([id, short, long]) => (
                  <label key={id} className={form.role === id ? 'is-on' : ''}>
                    <input type="radio" name="role" value={id} checked={form.role === id} onChange={set('role')} />
                    <b>{short}</b>
                    <span>{long}</span>
                  </label>
                ))}
              </fieldset>
              {needsCode && (
              <label>
                CC code
                <input
                  value={form.cc_code}
                  onChange={(e) => setForm((f) => ({ ...f, cc_code: e.target.value.toUpperCase() }))}
                  maxLength={12}
                  placeholder="CODE"
                  autoComplete="off"
                  required
                />
              </label>
              )}
              <label>
                College name
                <input value={form.college_name} onChange={setCaps('college_name')} maxLength={150} autoComplete="organization" required />
              </label>
              <label>
                {form.role === 'acl' ? 'ACL' : 'CL'} full name
                <input value={form.name} onChange={setCaps('name')} maxLength={100} autoComplete="name" placeholder="As it should appear on records" required />
              </label>
            </>
          )}
          <label>
            Email
            <input type="email" autoComplete="username" value={form.email} onChange={set('email')} maxLength={254} required />
          </label>
          {isRegister && (
            <label>
              Phone number
              <input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} maxLength={20} placeholder="e.g. 9876543210" required />
            </label>
          )}
          <label>
            Password{isRegister ? ' (at least 8 characters)' : ''}
            <PasswordInput
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={form.password}
              onChange={set('password')}
              maxLength={128}
              required
            />
          </label>
          {!isRegister && (
            <button type="button" className="cx-textlink cx-forgot" onClick={() => setForgot(true)}>Forgot password?</button>
          )}
          {isRegister && (
            <label>
              Confirm password
              <PasswordInput label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} maxLength={128} required />
            </label>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="cx-pill primary block" disabled={busy || checking}>
            {busy ? (isRegister ? 'Registering…' : 'Signing in…') : isRegister ? 'Register' : 'Sign in'}
          </button>

          <p className="muted small">
            {isRegister ? (
              <>Already registered? <button type="button" className="cx-textlink" onClick={() => switchTab('login')}>Sign in</button>. {needsCode ? 'No CC code yet, or a code problem? ' : 'Problem registering? '}Write to us on the <Link to="/contact">Contact</Link> page.</>
            ) : (
              <>New here? <button type="button" className="cx-textlink" onClick={() => switchTab('register')}>Register{needsCode ? ' with your CC code' : ''}</button>. Other problems? Write to us on the <Link to="/contact">Contact</Link> page.</>
            )}
          </p>
        </form>
        )}
      </div>

      {congrats && (
        <div className="cx-congrats" role="dialog" aria-modal="true" aria-labelledby="cx-congrats-title">
          <div className="cx-congrats-card">
            <img className="cx-congrats-butterfly" src="/images/butterfly.webp" alt="" aria-hidden="true" draggable="false" />
            <h2 id="cx-congrats-title">Congratulations!</h2>
            <p>You are registered{congrats.role ? ` as ${congrats.role.toUpperCase()}` : ''}{congrats.college ? ` for ${congrats.college}` : ''}.</p>
            <p className="cx-congrats-label">{congrats.temp ? 'Your temporary code' : 'Your CC code'}</p>
            <strong className="cx-congrats-code">{congrats.code}</strong>
            <p className="cx-congrats-note">Note it down and share it with your {congrats.role === 'acl' ? 'CL' : 'ACL'}. Team Tremor will use it for your college.</p>
            <button type="button" className="cx-pill primary block" onClick={() => navigate('/college', { replace: true })}>Continue</button>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Forgot password, in three steps: the registered email -> the 6-digit code from the email -> a new password.
 * Server: /api/college/auth/forgot, /forgot/verify, /forgot/reset (routes/college.js). After the new
 * password is saved the CL / ACL is signed in and goes to their dashboard.
 */
function ForgotPassword({ startEmail, onBack, onDone }) {
  const [step, setStep] = useState('email'); // email | code | password
  const [email, setEmail] = useState(startEmail || '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [minutes, setMinutes] = useState(15);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(task) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await task();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () => run(async () => {
    if (!email.trim()) throw new Error('Enter the email address you registered with.');
    const d = await collegeApi('/auth/forgot', { method: 'POST', body: { email: email.trim() } });
    setMinutes(d?.minutes || 15);
    setCode('');
    setStep('code');
  });

  async function submit(e) {
    e.preventDefault();
    if (step === 'email') return sendCode();
    if (step === 'code') {
      return run(async () => {
        if (!/^\d{6}$/.test(code.trim())) throw new Error('Enter the 6-digit code from the email.');
        await collegeApi('/auth/forgot/verify', { method: 'POST', body: { email: email.trim(), code: code.trim() } });
        setStep('password');
      });
    }
    return run(async () => {
      if (password.length < 8) throw new Error('Password must be at least 8 characters.');
      if (password !== confirm) throw new Error('The two passwords do not match.');
      await collegeApi('/auth/forgot/reset', { method: 'POST', body: { email: email.trim(), code: code.trim(), password } });
      onDone();
    });
  }

  return (
    <form className="cx-auth-card" onSubmit={submit} noValidate>
      <ol className="cx-steps" aria-label="Steps">
        {[['email', 'Email'], ['code', 'Code'], ['password', 'New password']].map(([id, label], i) => (
          <li key={id} className={step === id ? 'is-on' : ''} aria-current={step === id ? 'step' : undefined}>{i + 1}. {label}</li>
        ))}
      </ol>

      {step === 'email' && (
        <>
          <p className="muted small">Type the email you registered with. We will email you a 6-digit code.</p>
          <label>
            Email
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required autoFocus />
          </label>
        </>
      )}

      {step === 'code' && (
        <>
          <p className="muted small">
            If <b>{email.trim()}</b> is registered, a 6-digit code is on its way. It works for {minutes} minutes. Check your spam folder too.
          </p>
          <label>
            6-digit code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              required
              autoFocus
            />
          </label>
        </>
      )}

      {step === 'password' && (
        <>
          <p className="muted small">Code checked. Choose a new password.</p>
          <label>
            New password (at least 8 characters)
            <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128} required />
          </label>
          <label>
            Confirm new password
            <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} maxLength={128} required />
          </label>
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="muted small" role="status">{notice}</p>}

      <button type="submit" className="cx-pill primary block" disabled={busy}>
        {busy ? 'Please wait…' : step === 'email' ? 'Send code' : step === 'code' ? 'Check code' : 'Save new password'}
      </button>

      <p className="muted small">
        {step === 'code' && (
          <>
            No email? <button type="button" className="cx-textlink" disabled={busy}
              onClick={() => sendCode().then((ok) => ok && setNotice('A new code is on its way. Only the newest code works.'))}>Send a new code</button>
            {' · '}
            <button type="button" className="cx-textlink" onClick={() => { setStep('email'); setError(''); }}>Change email</button>
            {' · '}
          </>
        )}
        <button type="button" className="cx-textlink" onClick={onBack}>Back to sign in</button>
      </p>
    </form>
  );
}
