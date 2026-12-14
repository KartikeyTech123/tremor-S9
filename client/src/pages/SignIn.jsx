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
  const switchTab = (next) => {
    setTab(next);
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
          <h1>{isRegister ? 'Register your college' : 'CL / ACL Sign In'}</h1>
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
                  placeholder="e.g. CC-07"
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
              <>New here? <button type="button" className="cx-textlink" onClick={() => switchTab('register')}>Register{needsCode ? ' with your CC code' : ''}</button>. Forgot your password? Write to us on the <Link to="/contact">Contact</Link> page.</>
            )}
          </p>
        </form>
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