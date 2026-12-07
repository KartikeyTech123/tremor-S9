// server/src/studentDocs.js
// Aadhaar card and college ID card uploads for each student (added by the CL / ACL).
//
// These are sensitive identity documents, so:
//   - they are saved in server/private/student-docs, which is never served as a public folder;
//   - each file gets a random name; the database only keeps that name;
//   - only JPG, PNG and PDF are accepted, checked by the real file signature,
//     max 5 MB each from the CL / ACL portal, max 2 MB each from the Events page sign-up;
//   - they can only be opened through a signed-in route: the student's own CL / ACL,
//     or the CP / PR HOD. Every view is written to the activity log.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { magicOk } from './validate.js';
import { httpError } from './contingentShared.js';

export const DOCS_DIR = path.resolve('private/student-docs');
fs.mkdirSync(DOCS_DIR, { recursive: true });

export const DOC_KINDS = {
  aadhaar: { column: 'aadhaar_file', label: 'Aadhaar card' },
  college_id: { column: 'college_id_file', label: 'College ID card' }
};

const MAX_MB = 5;            // CL / ACL portal (docUpload)
export const STUDENT_MAX_MB = 2; // Events page sign-up (studentDocUpload)
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' };
const TYPE = { '.jpg': 'image/jpeg', '.png': 'image/png', '.pdf': 'application/pdf' };
const NAME_RE = /^[a-f0-9]{48}\.(jpg|png|pdf)$/;

const uploader = (maxMb) => multer({
  storage: multer.diskStorage({
    destination: DOCS_DIR,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(24).toString('hex') + EXT[file.mimetype])
  }),
  limits: { fileSize: maxMb * 1024 * 1024, files: 2, fields: 20 },
  fileFilter: (_req, file, cb) => {
    if (!DOC_KINDS[file.fieldname]) return cb(httpError(400, 'Unexpected file.'));
    if (!EXT[file.mimetype]) return cb(httpError(400, `${DOC_KINDS[file.fieldname].label} must be a JPG, PNG or PDF.`));
    cb(null, true);
  }
}).fields(Object.keys(DOC_KINDS).map((name) => ({ name, maxCount: 1 })));

export function removeDoc(name) {
  if (name && NAME_RE.test(name)) fs.rm(path.join(DOCS_DIR, name), { force: true }, () => {});
}

export function removeUploaded(req) {
  for (const list of Object.values(req.files || {})) for (const f of list) removeDoc(f.filename);
}

/** Middleware maker: reads the multipart form (fields + files). Plain JSON requests pass straight through. */
function makeDocUpload(maxMb) {
  const upload = uploader(maxMb);
  return (req, res, next) => upload(req, res, (err) => {
    if (!err) return next();
    removeUploaded(req);
    if (err instanceof multer.MulterError) {
      return next(httpError(400, err.code === 'LIMIT_FILE_SIZE'
        ? `Each file must be under ${maxMb} MB.`
        : 'Attach one Aadhaar card file and one college ID card file.'));
    }
    next(err);
  });
}

export const docUpload = makeDocUpload(MAX_MB);                 // CL / ACL portal
export const studentDocUpload = makeDocUpload(STUDENT_MAX_MB);  // Events page sign-up

/**
 * Returns { aadhaar, college_id } stored names for the files in this request.
 * required = true: both files must be attached (adding a new student).
 */
// required: true / false for both documents, or one for each: { aadhaar: true, college_id: false }
export function uploadedDocs(req, { required = false } = {}) {
  const out = {};
  for (const [kind, { label }] of Object.entries(DOC_KINDS)) {
    const f = req.files?.[kind]?.[0];
    const mustHave = typeof required === 'object' ? required[kind] !== false : required;
    if (f) {
      if (!magicOk(f.path)) {
        removeUploaded(req);
        throw httpError(400, `The ${label} file is not a real JPG, PNG or PDF.`);
      }
      out[kind] = f.filename;
    } else if (mustHave) {
      removeUploaded(req);
      throw httpError(400, `Attach the student's ${label} (photo or PDF).`);
    }
  }
  return out;
}

export function docKind(raw) {
  const kind = String(raw || '');
  if (!DOC_KINDS[kind]) throw httpError(404, 'Unknown document.');
  return kind;
}

/** SQL fragment: tells the page which files exist and their type, without revealing file names. */
export const DOC_COLUMNS_SQL = `
  substring(p.aadhaar_file from '\\.([a-z]+)$')    AS aadhaar_type,
  substring(p.college_id_file from '\\.([a-z]+)$') AS college_id_type`;

/** Streams one stored document to a signed-in viewer. */
export function sendDoc(res, storedName, downloadName) {
  if (!storedName || !NAME_RE.test(storedName)) throw httpError(404, 'This file has not been uploaded.');
  const file = path.join(DOCS_DIR, storedName);
  if (!fs.existsSync(file)) throw httpError(404, 'File not found.');
  const ext = path.extname(storedName);
  const safe = String(downloadName).replace(/[^\w.-]+/g, '_').slice(0, 80) || 'document';
  res.setHeader('Content-Type', TYPE[ext]);
  res.setHeader('Content-Disposition', `inline; filename="${safe}${ext}"`);
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(file);
}