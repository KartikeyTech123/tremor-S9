// Make a one-time link that turns a browser into a trusted staff device (staffSecurity.js).
// For the very first device, and whenever you can't reach the dashboard yourself.
// Run from the server folder:   node src/scripts/newDeviceLink.js "Kartikey's laptop"
// Open the printed link within 15 minutes in the browser you want to trust. It works once.
// The tables are made when the server starts, so start the server once after updating first.
import 'dotenv/config';
import { pool } from '../db.js';
import { createDeviceLink, LINK_MINUTES } from '../staffSecurity.js';

const label = String(process.argv[2] || '').trim();
if (label.length < 2) {
  console.error('Usage: node src/scripts/newDeviceLink.js "<name of the device>"');
  process.exit(1);
}

try {
  const { token } = await createDeviceLink(label, null);
  const site = String(process.env.SITE_URL || 'https://hindujatremor.com').replace(/\/+$/, '');
  console.log(`\nLink for "${label}" (works once, for ${LINK_MINUTES} minutes):\n\n  ${site}/device/${token}\n`);
  console.log('Open it in the browser you want to trust. It then goes to the Core login page.');
} catch (err) {
  console.error('Could not make the link:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
