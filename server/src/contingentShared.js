// server/src/contingentShared.js
// Small helpers shared by the contingent routes: errors, async wrapper, input cleaning.

/** An error whose message is safe to show to the user. */
export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  return err;
}

/** Lets async route handlers throw; errors go to Express's error handling. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Put at the end of a router: sends httpError messages, passes everything else on. */
export function exposeErrors(err, req, res, next) {
  if (err && err.expose) return res.status(err.status).json({ error: err.message });
  if (err && err.code === '23505') {
    return res.status(409).json({ error: 'That entry already exists.' });
  }
  return next(err);
}

/** Trim, remove control characters, collapse spaces, cap length. */
export function text(value, max) {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Our own tables use SERIAL ids. */
export function intId(value, label = 'id') {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw httpError(400, `Invalid ${label}.`);
  return n;
}

/** events.id / users.id may be integers or UUIDs: accept either shape. */
export function refId(value, label = 'id') {
  const v = String(value ?? '').trim();
  if (/^[0-9]{1,18}$/.test(v)) return v;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) return v;
  throw httpError(400, `Invalid ${label}.`);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function cleanEmail(value, { required = false } = {}) {
  const email = text(value, 254).toLowerCase();
  if (!email) {
    if (required) throw httpError(400, 'Email is required.');
    return null;
  }
  if (!EMAIL_RE.test(email)) throw httpError(400, 'Enter a valid email address.');
  return email;
}

/**
 * Cleans the student details a CL / ACL sends. Every field is required:
 * full name, phone, email, department, year and age.
 */
export function cleanParticipant(body = {}) {
  const fullName = text(body.full_name, 100);
  if (fullName.length < 2) throw httpError(400, "Enter the student's full name.");

  const phone = text(body.phone, 20).replace(/[\s-]/g, '');
  if (!phone) throw httpError(400, "Enter the student's phone number.");
  if (!/^\+?[0-9]{10,15}$/.test(phone)) {
    throw httpError(400, 'Enter a valid phone number (10 to 15 digits, optional + at the start).');
  }

  const email = cleanEmail(body.email);
  if (!email) throw httpError(400, "Enter the student's email.");

  const department = text(body.department, 80).toUpperCase();
  if (!department) throw httpError(400, "Enter the student's department.");
  const year = text(body.year, 20).toUpperCase();
  if (!year) throw httpError(400, "Enter the student's year.");

  const age = Number(String(body.age ?? '').trim() || NaN);
  if (!Number.isInteger(age) || age < 10 || age > 100) {
    throw httpError(400, "Enter the student's age (a whole number from 10 to 100).");
  }

  // Name, department and year are saved in capitals; email and phone exactly as typed
  return { full_name: fullName.toUpperCase(), phone, email, department, year, age };
}
