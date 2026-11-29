// Google Analytics 4. Loads ONLY when:
//   1. VITE_GA_MEASUREMENT_ID is set in client/.env, and
//   2. the visitor pressed "Accept" on the cookie notice.
// No inline script is used, so the site's Content Security Policy stays strict.
// Login areas (staff dashboard, college portal) are never sent to Google.
import { SITE } from '../config.js';

const CONSENT_KEY = 'tremor_analytics_consent';
const PRIVATE = ['/dashboard', SITE.staffLoginPath, '/college', '/signin'];
let loaded = false;

export const analyticsEnabled = () => /^G-[A-Z0-9]{4,20}$/.test(SITE.gaMeasurementId);

export function getConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY); // 'granted' | 'denied' | null
  } catch {
    return null;
  }
}

export function setConsent(value) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
  if (value === 'granted') {
    loadAnalytics();
    pageView(window.location.pathname);
  }
}

export function loadAnalytics() {
  if (loaded || !analyticsEnabled() || getConsent() !== 'granted') return;
  loaded = true;
  const id = SITE.gaMeasurementId;
  window.dataLayer = window.dataLayer || [];
  // gtag must push the real `arguments` object
  window.gtag = function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date());
  // Page views are sent by pageView() on every route change (this is a single-page app)
  window.gtag('config', id, { send_page_view: false, anonymize_ip: true });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

export function pageView(pathname) {
  if (!loaded || PRIVATE.some((p) => pathname.startsWith(p))) return;
  window.gtag('event', 'page_view', {
    page_path: pathname,
    page_location: window.location.origin + pathname, // no query string: it can hold personal data
    page_title: document.title
  });
}
