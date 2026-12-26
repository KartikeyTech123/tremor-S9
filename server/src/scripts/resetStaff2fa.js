// Turn off two-factor sign-in for one staff login (lost phone, new phone, or the CP's own login).
// They set up Google Authenticator again at their next sign-in, and every open session of theirs ends.
// Run from the server folder:   node src/scripts/resetStaff2fa.js cp@yourcollege.edu
import 'dotenv/config';
import { pool, one } from '../db.js';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: node src/scripts/resetStaff2fa.js <staff email>');
  process.exit(1);
}

try {
  const user = await one(
    `UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled = false, totp_last_step = 0,
            token_version = token_version + 1
      WHERE lower(email) = $1 AND role <> 'student' RETURNING email, role`,
    [email]
  );
  if (!user) {
    console.error(`No staff login with the email ${email}.`);
    process.exitCode = 1;
  } else {
    console.log(`Two-factor turned off for ${user.email} (${user.role}). They set it up again at their next sign-in.`);
  }
} catch (err) {
  console.error('Could not reset:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
