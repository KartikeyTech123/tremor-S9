// Google Tag Manager and / or Google Analytics 4. Loads when:
//   1. a container ID (SITE.gtmId, GTM-XXXXXXX) or a GA4 ID (VITE_GA_MEASUREMENT_ID, G-XXXXXXXXXX) is set, and
//   2. the page is not a login page.
// It starts on its own (no cookie notice); the Privacy page says so.
// No inline script is used, so the site's Content Security Policy stays strict.
// Login areas (staff dashboard, college portal) are never reported.
//
// Page views (this is a single-page app, so the browser never reloads between pages):
//   every page change pushes { event: 'virtual_page_view', page_path, page_location, page_title }
//   to the dataLayer, the first page included. In Tag Manager, fire the GA4 page-view on a
//   Custom Event trigger named "virtual_page_view", and in the GA4 data stream turn OFF
//   "Page changes based on browser history events" so pages are not counted twice and the
//   login pages stay out.
import { SITE } from '../config.js';

const PRIVATE = ['/dashboard', SITE.staffLoginPath, '/college', '/signin', '/register'].filter(Boolean);
let loaded = false;
let lastPath = ''; // one page view per page, even if React runs the effect twice (StrictMode in dev)

const gtmId = () => (/^GTM-[A-Z0-9]{4,12}$/.test(SITE.gtmId || '') ? SITE.gtmId : '');
const gaId = () => (/^G-[A-Z0-9]{4,20}$/.test(SITE.gaMeasurementId || '') ? SITE.gaMeasurementId : '');
const isPrivate = (pathname) => PRIVATE.some((p) => pathname.startsWith(p));

export const analyticsEnabled = () => Boolean(gtmId() || gaId());

// Google's script is heavy on phones, so it is fetched only once the page itself has finished loading
// and the browser has a free moment. Page views before that wait in the dataLayer and are still counted.
function addScript(src) {
  const add = () => {
    const s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  };
  const whenFree = () => setTimeout(() => {
    if (window.requestIdleCallback) window.requestIdleCallback(add, { timeout: 2000 });
    else add();
  }, 2500);
  if (document.readyState === 'complete') whenFree();
  else window.addEventListener('load', whenFree, { once: true });
}

export function loadAnalytics() {
  if (loaded || !analyticsEnabled()) return;
  // Never start Google on a login page; it starts on the next public page instead
  if (isPrivate(window.location.pathname)) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  // gtag must push the real `arguments` object
  window.gtag = function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date());

  const gtm = gtmId();
  if (gtm) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
  }
  const ga = gaId();
  if (ga) {
    // Page views are sent by pageView() on every route change
    window.gtag('config', ga, { send_page_view: false, anonymize_ip: true });
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`);
  }
}

export function pageView(pathname) {
  if (!loaded) loadAnalytics(); // e.g. the visitor accepted on a login page, then came back
  if (!loaded || pathname === lastPath) return;
  lastPath = pathname;
  if (isPrivate(pathname)) return;
  const page = {
    page_path: pathname,
    page_location: window.location.origin + pathname, // no query string: it can hold personal data
    page_title: document.title
  };
  if (gtmId()) window.dataLayer.push({ event: 'virtual_page_view', ...page });
  if (gaId()) window.gtag('event', 'page_view', page);
}
