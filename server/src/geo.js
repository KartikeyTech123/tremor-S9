// server/src/geo.js
// Rough location of an IP address (city, state, country), looked up on this server only:
// the IP is never sent to another company. Uses the "geoip-lite" package (its own offline
// copy of MaxMind's free GeoLite list; the dashboard shows the credit MaxMind asks for). City level at best and often only the state or the
// internet provider's city, so it never points to a person or a home.
//
// The package is loaded the first time a location is asked for (it holds its list in memory).
// If it is not installed, every lookup gives null and the dashboard says so.

let lookup = null;
let loading = null;
let missing = false;

async function load() {
  if (lookup || missing) return;
  loading ||= import('geoip-lite')
    .then((m) => { lookup = (m.default || m).lookup; })
    .catch(() => { missing = true; });
  await loading;
}

let regionNames = null;
try {
  regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  regionNames = null;
}

const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80:)/i;

/** Is the location lookup installed? */
export async function geoAvailable() {
  await load();
  return !missing;
}

/** { city, region, country, text } or null when unknown. */
export async function locate(rawIp) {
  const ip = String(rawIp || '').replace(/^::ffff:/i, '');
  if (!ip || ip === 'unknown') return null;
  if (PRIVATE.test(ip)) return { city: '', region: '', country: '', text: 'Local network (same machine or office)' };
  await load();
  if (!lookup) return null;
  let g = null;
  try {
    g = lookup(ip);
  } catch {
    g = null;
  }
  if (!g || !g.country) return null;
  let country = g.country;
  try {
    country = regionNames?.of(g.country) || g.country;
  } catch {
    country = g.country;
  }
  const city = g.city || '';
  const region = g.region || '';
  const text = [city, region && region !== city ? region : '', country].filter(Boolean).join(', ');
  return { city, region, country, text };
}
