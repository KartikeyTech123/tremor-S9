// server/src/staffSecurity.js
// Two extra locks on the staff (Core) side, on top of the password:
//
// 1. Trusted devices. The Core login page, the dashboard and every staff API open only in browsers
//    the CP has approved. Any other browser gets the same 404 as an address that doesn't exist, even
//    with the right password. A browser is approved by opening a one-time link (15 minutes, used
//    once) made in the dashboard (Trusted devices tab) or on the server:
//        node src/scripts/newDeviceLink.js "Riya's phone"
//    The browser then keeps a random cookie (tremor_device); only its hash is in the database.
//    The lock is ON once at least one device is trusted, so nobody is locked out before the first
//    device is added. The dashboard never removes the last device.
//
// 2. Two-factor sign-in with Google Authenticator (or any authenticator app): after the password,
//    a 6-digit code that changes every 30 seconds (TOTP, RFC 6238). Each staff login sets it up at
//    its next sign-in. The secrets are stored encrypted with a key made from JWT_SECRET, so if
//    JWT_SECRET ever changes, every staff login has to set up two-factor again:
//        node src/scripts/resetStaff2fa.js someone@example.com

import crypto from 'node:crypto';
import { one, many, exec } from './db.js';
import { deriveKey, isProd, staffIpAllowed } from './security.js';

// ---------------- two-factor codes (TOTP) ----------------

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(text) {
  const clean = String(text).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new secret for an authenticator app (160 bits, the usual size). */
export const newTotpSecret = () => base32Encode(crypto.randomBytes(20));

function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const n = (mac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(n).padStart(6, '0');
}

/**
 * Checks a 6-digit code. One step either side is allowed (a phone clock a little off).
 * Returns the step it matched (save it as totp_last_step), or 0. A step at or before lastStep
 * is refused, so the same code can't be used twice.
 */
export function checkTotp(secret, rawCode, lastStep = 0) {
  const code = String(rawCode ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code) || !secret) return 0;
  const now = Math.floor(Date.now() / 1000 / STEP_SECONDS);
  for (const step of [now - 1, now, now + 1]) {
    if (step <= Number(lastStep)) continue;
    const want = codeAt(secret, step);
    if (crypto.timingSafeEqual(Buffer.from(want), Buffer.from(code))) return step;
  }
  return 0;
}

/** The address an authenticator app understands (tapping it on a phone adds the account). */
export const otpauthUrl = (secret, email) =>
  `otpauth://totp/${encodeURIComponent(`Tremor Core:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('Tremor Core')}&digits=6&period=${STEP_SECONDS}`;

/** "JBSW Y3DP ..." groups of four, easier to type into the app. */
export const groupSecret = (secret) => secret.replace(/(.{4})/g, '$1 ').trim();

// Secrets in the database are encrypted (AES-256-GCM): "iv.tag.data", base64url
const KEY = () => deriveKey('staff-totp');
export function sealSecret(secret) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY(), iv);
  const data = Buffer.concat([c.update(secret, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}
export function openSecret(sealed) {
  if (!sealed) return null;
  try {
    const [iv, tag, data] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', KEY(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  } catch {
    return null; // JWT_SECRET changed, or the value was tampered with
  }
}

// ---------------- trusted devices ----------------

export const DEVICE_COOKIE = 'tremor_device';
export const LINK_MINUTES = 15;
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const goodToken = (t) => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t);
const newToken = () => crypto.randomBytes(32).toString('hex');

/** Is the lock on (at least one active device), and is this browser one of them? One query. */
export async function deviceStatus(req) {
  const token = req.cookies?.[DEVICE_COOKIE];
  const row = await one(
    `SELECT EXISTS (SELECT 1 FROM trusted_devices WHERE revoked_at IS NULL) AS lock_on,
            (SELECT id FROM trusted_devices WHERE token_hash = $1 AND revoked_at IS NULL) AS device_id`,
    [goodToken(token) ? hashToken(token) : '']
  );
  return { lockOn: row.lock_on, deviceId: row.device_id || null };
}

/** Staff area: the IP list (if set) and, while the lock is on, a trusted device. */
export async function staffAreaAllowed(req) {
  if (!staffIpAllowed(req)) return false;
  const { lockOn, deviceId } = await deviceStatus(req);
  if (deviceId) {
    req.deviceId = deviceId;
    // "Last used" in the dashboard, written at most every 10 minutes
    exec(
      `UPDATE trusted_devices SET last_seen = now(), last_ip = $2
        WHERE id = $1 AND (last_seen IS NULL OR last_seen < now() - interval '10 minutes')`,
      [deviceId, String(req.ip || '').slice(0, 64)]
    ).catch(() => {});
  }
  return !lockOn || Boolean(deviceId);
}

/** For /api/auth and /api/staff: anything else gets the same 404 as an address that doesn't exist. */
export function staffGate(req, res, next) {
  staffAreaAllowed(req)
    .then((ok) => (ok ? next() : res.status(404).json({ error: 'Not found' })))
    .catch(next);
}

/** A one-time link for a new device. Returns the token (put it in the address) and when it ends. */
export async function createDeviceLink(label, createdBy = null) {
  const token = newToken();
  const row = await one(
    `INSERT INTO device_links (token_hash, label, created_by, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(mins => $4)) RETURNING id, expires_at`,
    [hashToken(token), String(label).slice(0, 80), createdBy, LINK_MINUTES]
  );
  return { token, id: row.id, expiresAt: row.expires_at };
}

/** Is this link still usable? Only looks: the link is used up by redeemDeviceLink. Returns its label, or null. */
export async function peekDeviceLink(rawToken) {
  if (!goodToken(rawToken)) return null;
  const link = await one(
    `SELECT label FROM device_links
      WHERE token_hash = $1 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > now()`,
    [hashToken(rawToken)]
  );
  return link ? link.label : null;
}

/**
 * Opens a link: if it is unused, not cancelled and not expired, a new trusted device is saved and
 * its cookie set. Used once even if opened twice at the same moment. Returns the device's label, or null.
 */
export async function redeemDeviceLink(req, res, rawToken) {
  if (!goodToken(rawToken)) return null;
  const link = await one(
    `UPDATE device_links SET used_at = now()
      WHERE token_hash = $1 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > now()
      RETURNING id, label, created_by`,
    [hashToken(rawToken)]
  );
  if (!link) return null;
  const deviceToken = newToken();
  const device = await one(
    `INSERT INTO trusted_devices (token_hash, label, created_by, last_seen, last_ip, user_agent)
     VALUES ($1, $2, $3, now(), $4, $5) RETURNING id`,
    [hashToken(deviceToken), link.label, link.created_by, String(req.ip || '').slice(0, 64), String(req.get('user-agent') || '').slice(0, 300)]
  );
  await exec('UPDATE device_links SET device_id = $2 WHERE id = $1', [link.id, device.id]);
  res.cookie(DEVICE_COOKIE, deviceToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax', // sent when a staff member opens the dashboard from a link too
    path: '/',
    maxAge: 400 * 24 * 3600 * 1000 // the longest browsers keep a cookie
  });
  return link.label;
}

/** For the dashboard's Trusted devices tab. */
export async function listDevices() {
  const [devices, links] = await Promise.all([
    many(
      `SELECT d.id, d.label, d.created_at, d.last_seen, d.last_ip, d.user_agent, u.name AS added_by
         FROM trusted_devices d LEFT JOIN users u ON u.id = d.created_by
        WHERE d.revoked_at IS NULL ORDER BY d.created_at`
    ),
    many(
      `SELECT l.id, l.label, l.created_at, l.expires_at, u.name AS added_by
         FROM device_links l LEFT JOIN users u ON u.id = l.created_by
        WHERE l.used_at IS NULL AND l.cancelled_at IS NULL AND l.expires_at > now()
        ORDER BY l.created_at DESC`
    )
  ]);
  return { devices, links };
}
