// server/src/ipBlock.js
// IP addresses the CP has blocked from the dashboard ("Blocked IPs" tab, routes/staff.js).
// A blocked address gets "403 Access blocked" for every page and every API call.
//
// The list is kept in memory (loaded at start and after every change), so checking a request
// never touches the database. How many times each blocked address tried again is counted in
// memory and saved once a minute, so a blocked attacker can't flood the database either.

import net from 'node:net';
import { many, exec } from './db.js';

let blocked = new Set();
const pendingHits = new Map();

/** "::ffff:1.2.3.4" -> "1.2.3.4", so the same visitor always has the same address. */
export const plainIp = (ip) => String(ip || '').trim().replace(/^::ffff:/i, '').toLowerCase();

/** A valid IPv4 or IPv6 address, cleaned; or '' when it is not one. */
export function cleanIp(raw) {
  const ip = plainIp(raw);
  return net.isIP(ip) ? ip : '';
}

export async function loadBlocked() {
  blocked = new Set((await many('SELECT ip FROM blocked_ips')).map((r) => r.ip));
  return blocked.size;
}

export const isBlocked = (ip) => blocked.has(plainIp(ip));

/** First middleware of the app: blocked addresses get nothing but a 403. */
export function ipBlocker(req, res, next) {
  const ip = plainIp(req.ip);
  if (!blocked.has(ip)) return next();
  pendingHits.set(ip, (pendingHits.get(ip) || 0) + 1);
  res.setHeader('Cache-Control', 'no-store');
  if (req.path.startsWith('/api/')) return res.status(403).json({ error: 'Access from your network has been blocked.' });
  return res.status(403).type('text/plain').send('Access from your network has been blocked.');
}

// Save the counts of blocked tries once a minute
setInterval(() => {
  for (const [ip, n] of pendingHits) {
    pendingHits.delete(ip);
    exec('UPDATE blocked_ips SET hits = hits + $2, last_seen = now() WHERE ip = $1', [ip, n])
      .catch((err) => console.error('Blocked IP count failed:', err.message));
  }
}, 60 * 1000).unref();
