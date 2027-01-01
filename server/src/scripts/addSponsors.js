// Adds the Season 9 sponsors and partners to the Sponsors page. A name already there (any capitals) is not
// added twice; it only gets its logo below if it has none yet. Safe to run again.
// The other logos are added in Dashboard -> Sponsors (a logo changed there is kept).
// Run from the server folder (after the server has started once with the new code):
//   node src/scripts/addSponsors.js
import 'dotenv/config';
import { pool, one, exec } from '../db.js';

// [tier, name, partner title, logo in client/public/images/sponsors/] in the order they show
const SPONSORS = [
  ['Education', 'Zest Global Education', 'Study Abroad Partner', '/images/sponsors/zest-global-education.webp'],
  ['Education', 'Inglu', 'Official Youth Outreach Partner', '/images/sponsors/inglu.webp'],
  ['Media', 'Hush App', 'Social Media Partner', '/images/sponsors/hush.webp'],
  ['Media', 'PoliTechno', 'Startup News Media Partner', '/images/sponsors/politechno.webp'],
  ['Partners', 'Quill Cart', 'Gifting Partner'],
  ['Partners', 'Plum', 'Skincare Partner', '/images/sponsors/plum.webp'],
  ['Partners', 'Totes', 'Snack Partner', '/images/sponsors/totes.webp'],
  ['Partners', 'Zivaraa', 'Chocolate Partner'],
  ['Partners', 'Sharma G Snacks', 'Food Partner'],
  ['Partners', 'Itida', 'Beverage Partner'],
  ['Partners', 'Petals n Stitches', 'Stall Partner', '/images/sponsors/petals-n-stitches.webp'],
  ['Partners', 'Devel and Innovation', 'Stall Partner'],
  ['Partners', 'Bella Ruh', 'Fragrance Partner', '/images/sponsors/bella-ruh.webp'],
  ['Partners', 'Love and Flour', 'Chocolate Partner', '/images/sponsors/love-and-flour.webp'],
  ['Partners', 'Hindustan Perfume', 'Stall Partner'],
  ['Partners', 'Peppero India', null, '/images/sponsors/pepero.webp'],
  ['Partners', 'Cloud 9', 'Energy Partner', '/images/sponsors/cloud-9.webp'],
  // second list of logos (29 Dec): new names, partner titles still to set in the dashboard
  ['Partners', 'Lotte India', null, '/images/sponsors/lotte-india.webp'],
  ['Partners', 'Impact Mints', null, '/images/sponsors/impact-mints.webp'],
  ['Partners', 'Imagicaa', null, '/images/sponsors/imagicaa.webp'],
  ['Partners', 'Rio', null, '/images/sponsors/rio.webp'],
  ['Partners', 'Trendy Katta', null, '/images/sponsors/trendy-katta.webp'],
  ['Partners', 'Crochet by Geetanjali', 'Stall Partner', '/images/sponsors/crochet-by-geetanjali.webp'],
  ['Partners', 'Bake Nest', null, '/images/sponsors/bake-nest.webp'],
  ['Partners', 'Eat Fresh Cafe', null, '/images/sponsors/eat-fresh-cafe.webp'],
  ['Partners', 'Gatsby', null, '/images/sponsors/gatsby.webp']
];

try {
  // first list said "Inglue"; the logo says Inglu
  await exec("UPDATE sponsors SET name = 'Inglu' WHERE lower(name) = 'inglue'");
  let added = 0;
  for (const [i, [tier, name, role, logo = null]] of SPONSORS.entries()) {
    if (await one('SELECT 1 FROM sponsors WHERE lower(name) = lower($1)', [name])) {
      const got = logo && (await exec('UPDATE sponsors SET logo_url = $2 WHERE lower(name) = lower($1) AND logo_url IS NULL', [name, logo])).rowCount;
      console.log(`  already there: ${name}${got ? ' (logo added)' : ''}`);
      continue;
    }
    await exec('INSERT INTO sponsors (tier, name, role, sort, logo_url) VALUES ($1, $2, $3, $4, $5)', [tier, name, role, i + 1, logo]);
    added += 1;
    console.log(`  added: ${name} (${tier}${role ? `, ${role}` : ''})`);
  }
  console.log(`${added} added. Add their logos in Dashboard -> Sponsors.`);
} catch (err) {
  console.error('Could not add the sponsors:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
