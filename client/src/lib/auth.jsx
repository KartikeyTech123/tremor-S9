import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, resetCsrf } from './api.js';
import { SITE } from '../config.js';

const AuthCtx = createContext(null);

// Staff logins (must match server/src/db.js). CL / ACL are NOT staff.
// role = the department (or 'cp'). Every department login is that department's HOD.
export const DEPARTMENTS = ['events', 'marketing', 'finance', 'media', 'pr'];
export const STAFF_ROLES = ['cp', ...DEPARTMENTS];

export const DEPARTMENT_NAME = { events: 'Events', marketing: 'Marketing', finance: 'Finance', media: 'Media', pr: 'PR' };

/** "Events Head of Department", "Chairperson (CP)" */
export const staffTitle = (u) => (!u ? '' : u.role === 'cp' ? 'Chairperson (CP)'
  : `${DEPARTMENT_NAME[u.role] || u.role} Head of Department`);

/** "Marketing HOD" (the name used by the server) -> "Marketing Head of Department" */
export const fullTitle = (role) => String(role).replace(/\bHOD$/, 'Head of Department');

/** The CP and every HOD can change what is in the tabs they open. */
export const canEdit = (u) => Boolean(u);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const userRef = useRef(null);
  userRef.current = user;

  const refresh = useCallback(async () => {
    try {
      const r = await api('/auth/me');
      setUser(r.user);
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* even if the request fails, clear the local state */
    }
    resetCsrf();
    setUser(null);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Idle logout: after the set number of minutes with no activity
  useEffect(() => {
    if (!user) return undefined;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(logout, SITE.idleLogoutMinutes * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [user, logout]);

  // Exit: when the tab or window is closed, tell the server to clear the cookies
  useEffect(() => {
    if (!SITE.logoutOnExit) return undefined;
    const onExit = () => {
      if (userRef.current) navigator.sendBeacon('/api/auth/beacon-logout');
    };
    window.addEventListener('pagehide', onExit);
    return () => window.removeEventListener('pagehide', onExit);
  }, []);

  return (
    <AuthCtx.Provider value={{ user, setUser, ready, refresh, logout }}>{children}</AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
