/* Fills the database with demo data:  npm run seed            (only an empty database)
 *                                    npm run seed -- --reset  (deletes everything first) */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { UserModel } from '../models/index.js';
import { seedDemo } from './demo.js';
import { ORGANIZATIONS, SUPER_ADMIN } from './fixtures.js';
import { ensureIndexes } from './indexes.js';

const reset = process.argv.includes('--reset');
if (env.NODE_ENV === 'production') {
  console.error('The demo data is for development. It is not loaded in production.');
  process.exit(1);
}
await connectDatabase();
try {
  if (reset) {
    console.log(`Deleting the database "${mongoose.connection.name}" ...`);
    await mongoose.connection.dropDatabase();
  } else if (await UserModel.exists({})) {
    console.error('The database already has users, so nothing was changed. Use "npm run seed -- --reset" to delete everything and start again.');
    process.exitCode = 1;
  }
  if (!process.exitCode) {
    await ensureIndexes();
    const password = env.SEED_DEMO_PASSWORD || `demo-${randomBytes(4).toString('hex')}-1`;
    const summary = await seedDemo({ password });
    console.log(Object.entries(summary).map(([k, v]) => `  ${k.padEnd(14)} ${v}`).join('\n'));
    const demo = ORGANIZATIONS[0]!.team;
    console.log(`\nDemo accounts, all with the password  ${password}\n`);
    for (const [role, email] of [['Super admin', SUPER_ADMIN.email], ['Organization admin', demo[0]!.email], ['Analyst', demo[1]!.email], ['Viewer', demo[2]!.email]]) console.log(`  ${role!.padEnd(20)} ${email}`);
  }
} finally {
  await disconnectDatabase();
}
