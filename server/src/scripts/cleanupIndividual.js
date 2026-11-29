// server/src/scripts/cleanupIndividual.js
// ONE-TIME cleanup: removes the old individual (student self-registration) data.
//
//   1. Back up the database first:   pg_dump "$DATABASE_URL" > before-cleanup.sql
//   2. Deploy the new code (the old student routes must already be removed).
//   3. Dry run (changes nothing, shows what would go):
//        cd server
//        node --env-file=.env src/scripts/cleanupIndividual.js
//   4. Do it:
//        node --env-file=.env src/scripts/cleanupIndividual.js --confirm
//   5. Optional, after checking nothing in your code still uses these columns:
//        node --env-file=.env src/scripts/cleanupIndividual.js --confirm --drop-columns
//
// What it removes:
//   - the old "registrations" table (student self-registrations)
//   - every user with role 'student'
//   - every file in server/private/id-proofs/ (student ID uploads)
//   - with --drop-columns: users.google_sub, age, department, college, id_proof_path, verified

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { one, exec } from '../db.js';

const confirm = process.argv.includes('--confirm');
const dropColumns = process.argv.includes('--drop-columns');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ID_DIR = path.resolve(__dirname, '../../private/id-proofs');
const STUDENT_COLUMNS = ['google_sub', 'age', 'department', 'college', 'id_proof_path', 'verified'];

async function tableExists(name) {
  const row = await one(`SELECT to_regclass($1) IS NOT NULL AS ok`, [name]);
  return Boolean(row?.ok);
}

async function columnExists(table, column) {
  const row = await one(
    `SELECT 1 AS ok FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2`,
    [table, column]
  );
  return Boolean(row);
}

async function countFiles(dir) {
  try {
    return (await fs.readdir(dir)).length;
  } catch {
    return 0;
  }
}

async function main() {
  const hasOldRegs = await tableExists('registrations');
  const oldRegs = hasOldRegs ? (await one(`SELECT count(*)::int AS n FROM registrations`)).n : 0;
  const students = (await one(`SELECT count(*)::int AS n FROM users WHERE role = 'student'`)).n;
  const files = await countFiles(ID_DIR);
  const presentCols = [];
  for (const c of STUDENT_COLUMNS) if (await columnExists('users', c)) presentCols.push(c);

  console.log('Old individual-registration data found:');
  console.log(`  registrations table : ${hasOldRegs ? `${oldRegs} rows` : 'not present'}`);
  console.log(`  student users       : ${students}`);
  console.log(`  ID proof files      : ${files}  (${ID_DIR})`);
  console.log(`  student columns     : ${presentCols.join(', ') || 'none'}${dropColumns ? '' : '  (kept; add --drop-columns to remove)'}`);

  if (!confirm) {
    console.log('\nDry run only. Nothing was changed. Add --confirm to delete.');
    return;
  }

  if (hasOldRegs) {
    await exec(`DROP TABLE registrations`);
    console.log('Dropped the old registrations table.');
  }

  // Activity logs may point at student users; keep the log rows, remove the link.
  if (await columnExists('activity_logs', 'user_id')) {
    await exec(`UPDATE activity_logs SET user_id = NULL
                 WHERE user_id IN (SELECT id FROM users WHERE role = 'student')`);
  }
  await exec(`DELETE FROM users WHERE role = 'student'`);
  console.log(`Deleted ${students} student users.`);

  await fs.rm(ID_DIR, { recursive: true, force: true });
  await fs.mkdir(ID_DIR, { recursive: true });
  console.log(`Deleted ${files} ID proof files.`);

  if (dropColumns) {
    for (const c of presentCols) await exec(`ALTER TABLE users DROP COLUMN IF EXISTS ${c}`);
    console.log(`Dropped users columns: ${presentCols.join(', ') || 'none'}.`);
  }
  console.log('\nCleanup finished.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(`Cleanup stopped: ${err.message}`);
    process.exit(1);
  });
