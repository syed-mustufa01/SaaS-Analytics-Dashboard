/* Writes the .env files with fresh random secrets. It never changes a file that exists. */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { backend, root } from './shared.mjs';

const fill = (text, values) => Object.entries(values).reduce((out, [key, value]) => out.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`), text);

function write(file, values) {
  const name = path.relative(root, file);
  if (existsSync(file)) return console.log(`Kept     ${name} (it already exists)`);
  writeFileSync(file, fill(readFileSync(`${file}.example`, 'utf8'), values), { mode: 0o600 });
  console.log(`Created  ${name}`);
}
const secret = () => randomBytes(48).toString('base64url');
const password = `demo-${randomBytes(4).toString('hex')}-1`;

write(path.join(root, '.env'), { JWT_ACCESS_SECRET: secret(), SEED_DEMO_PASSWORD: password });
write(path.join(backend, '.env'), { JWT_ACCESS_SECRET: secret(), SEED_DEMO_PASSWORD: password });
console.log('\nThe demo accounts get the password in SEED_DEMO_PASSWORD. Using your own MongoDB? Change MONGODB_URI in backend/.env.');
