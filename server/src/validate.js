import fs from 'node:fs';

export const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);

export const isEmail = (v) =>
  typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export const strs = (v, max = 20, len = 200) =>
  Array.isArray(v) ? v.slice(0, max).map((x) => clean(x, len)).filter(Boolean) : [];

function head(filePath, n = 12) {
  const buf = Buffer.alloc(n);
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fd, buf, 0, n, 0);
  } finally {
    fs.closeSync(fd);
  }
  return buf;
}

// Checks the real file signature (not just the file name) for JPEG, PNG and PDF
export function magicOk(filePath) {
  const hex = head(filePath, 8).toString('hex');
  return hex.startsWith('ffd8ff') || hex.startsWith('89504e47') || hex.startsWith('25504446');
}

// Same idea for public media uploads; the signature must match the claimed type
export function mediaMagicOk(filePath, mimetype) {
  const b = head(filePath, 12);
  const hex = b.toString('hex');
  switch (mimetype) {
    case 'image/jpeg': return hex.startsWith('ffd8ff');
    case 'image/png': return hex.startsWith('89504e470d0a1a0a');
    case 'image/webp': return b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
    case 'video/mp4': return b.toString('latin1', 4, 8) === 'ftyp';
    case 'video/webm': return hex.startsWith('1a45dfa3');
    default: return false;
  }
}
