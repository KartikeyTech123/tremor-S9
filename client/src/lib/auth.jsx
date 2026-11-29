import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, resetCsrf } from './api.js';
import { SITE } from '../config.js';

const AuthCtx = createContext(null);

// Every staff role (must match STAFF_ROLES in server/src/db.js). CL / ACL are NOT staff.
export const STAFF_ROLES = ['cp', 'event_hod', 'marketing_hod', 'finance_hod', 'media', 'pr'];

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
