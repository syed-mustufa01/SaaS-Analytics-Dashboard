import { randomBytes } from 'node:crypto';
import { inject } from 'vitest';

/** Runs before the test file and everything it imports. Every file gets a database of its own, so files can run at the same time. */
const uri = new URL(inject('mongo'));
uri.pathname = `/tessaly_test_${randomBytes(5).toString('hex')}`;
process.env.MONGODB_URI = uri.toString();
