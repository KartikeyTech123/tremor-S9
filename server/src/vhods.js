// server/src/vhods.js
// What staff set for the Vice Heads of Department on /members: names (table "vhods") and the order of the
// photos (site_settings). The photos are listed in client/src/vhods.js; a photo missing from the order comes last.

import { exec, many, one } from './db.js';

const ORDER_KEY = 'vhod_order';

/** { names: { "events-09312": "Full name" }, order: ["events-09363", ...] } */
export async function getVhods() {
  const rows = await many('SELECT photo, name FROM vhods');
  const saved = await one('SELECT value FROM site_settings WHERE key = $1', [ORDER_KEY]);
  return {
    names: Object.fromEntries(rows.map((r) => [r.photo, r.name])),
    order: saved?.value ? saved.value.split(',') : []
  };
}

export const saveVhodOrder = (ids) => exec(
  `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
  [ORDER_KEY, ids.join(',')]
);
