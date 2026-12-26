/* Creates the first super admin:  ADMIN_EMAIL=you@example.com npm run admin:create
 * An account that exists already becomes a super admin and keeps its password. */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { UserModel } from '../models/index.js';
import { hashPassword } from '../utils/password.js';
import { ensureIndexes } from './indexes.js';

const email = z.email().safeParse(process.env.ADMIN_EMAIL?.trim().toLowerCase());
if (!email.success) {
  console.error('Set ADMIN_EMAIL to the email address of the super admin.');
  process.exit(1);
}
await connectDatabase();
try {
  await ensureIndexes();
  const existing = await UserModel.findOneAndUpdate({ email: email.data }, { $set: { platformRole: 'super_admin' } });
  if (existing) console.log(`${email.data} is a super admin now. The password did not change.`);
  else {
    const password = randomBytes(12).toString('base64url');
    await UserModel.create({ name: 'Super admin', email: email.data, passwordHash: await hashPassword(password), platformRole: 'super_admin', emailVerifiedAt: new Date() });
    console.log(`Created the super admin ${email.data}\nPassword: ${password}\nIt is shown only once. Change it after the first login, under Profile.`);
  }
} finally {
  await disconnectDatabase();
}
