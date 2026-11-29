// Set a new password for a staff login (CP, HODs, media, PR HOD).
// Run from the server folder:   node src/scripts/resetStaffPassword.js cp@yourcollege.edu
// It asks for the new password in the terminal, so the password is never saved in a file.
import 'dotenv/config';
import readline from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: node src/scripts/resetStaffPassword.js <staff email>');
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false
});
await client.connect();

try {
  const user = (await client.query('SELECT id, email, role FROM users WHERE lower(email) = $1', [email])).rows[0];
  if (!user) {
    console.error(`No staff login with the email ${email}.`);
    process.exitCode = 1;
  } else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const pw = await rl.question(`New password for ${user.email} (${user.role}), at least 8 characters: `);
    const again = await rl.question('Type it again: ');
    rl.close();
    if (pw.length < 8 || pw.length > 128) {
      console.error('The password must be 8 to 128 characters. Nothing changed.');
      process.exitCode = 1;
    } else if (pw !== again) {
      console.error('The two passwords do not match. Nothing changed.');
      process.exitCode = 1;
    } else {
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(pw, 12), user.id]);
      console.log(`Password changed for ${user.email}. Sign in at /staff-login with the new password.`);
    }
  }
} finally {
  await client.end();
}
