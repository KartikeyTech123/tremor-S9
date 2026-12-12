// Every request goes through here: it sends the CSRF token on writes and never stores secrets in JavaScript.
// Used by the staff dashboard (api), the CL / ACL portal (collegeApi) and the Colleges tab (staffCollegesApi).

const CSRF_COOKIE = 'tremor_csrf';
let csrf = null;

export function resetCsrf() {
  csrf = null;
}

// The CSRF cookie is readable on purpose (double-submit check); prefer it so the header always matches.
function csrfFromCookie() {
  const pair = document.cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${CSRF_COOKIE}=`));
  return pair ? decodeURIComponent(pair.slice(CSRF_COOKIE.length + 1)) : null;
}

async function loadCsrf() {
  const res = await fetch('/api/csrf', { credentials: 'same-origin' });
  const data = await res.json();
  csrf = csrfFromCookie() || data.token;
  return csrf;
}

export async function api(path, { method = 'GET', body, form } = {}, retried = false) {
  const headers = {};
  const isWrite = method !== 'GET' && method !== 'HEAD';
  if (isWrite) {
    csrf = csrfFromCookie() || csrf || (await loadCsrf());
    headers['X-CSRF-Token'] = csrf;
  }
  const opts = { method, credentials: 'same-origin', headers };
  if (form) {
    opts.body = form; // browser sets the multipart boundary itself
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`/api${path}`, opts);
  } catch {
    const err = new Error('Network problem. Check your connection and try again.');
    err.status = 0;
    throw err;
  }
  const data = await res.json().catch(() => ({}));

  // Token went stale (for example after signing out): get a fresh one and try once more
  if (res.status === 403 && /Security check/.test(data.error || '')) {
    resetCsrf();
    if (isWrite && !retried) {
      await loadCsrf();
      return api(path, { method, body, form }, true);
    }
  }
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong.');
    err.status = res.status;
    throw err;
  }
  return data;
}

/** CL / ACL portal (/api/college). Uses the college login only. */
export const collegeApi = (path, options) => api(`/college${path}`, options);

/** Staff Colleges tab (/api/staff/contingent). Uses the staff login. */
export const staffCollegesApi = (path, options) => api(`/staff/contingent${path}`, options);

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const STATUS_LABEL = { open: 'Open', coming_soon: 'Coming soon', closed: 'Closed', google_form: 'Google Form (Events page)' };