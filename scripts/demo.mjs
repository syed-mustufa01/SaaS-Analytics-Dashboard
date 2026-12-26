/*
 * Runs the whole app with made-up data and nothing to set up: it brings its own
 * MongoDB, which keeps its files in .demo-data. For trying Tessaly out only.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import path from 'node:path';
import { backend, bin, frontend, installMissing, npm, root, runNode, startNode } from './shared.mjs';

const folder = path.join(root, '.demo-data');
const secretsFile = path.join(root, '.demo-secrets.json');
const url = (port) => `http://localhost:${port}`;

const freePort = (wanted) =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', () => (wanted ? resolve(freePort(0)) : reject(new Error('No free port was found.'))));
    server.listen(wanted, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

await installMissing();
console.log('Building the app ...');
await npm(['run', 'build'], { cwd: frontend, stdio: ['ignore', 'ignore', 'inherit'] });

// The secrets are written last, so an interrupted first start begins again.
const isNew = !existsSync(secretsFile);
if (isNew) rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
const secrets = isNew ? { jwt: randomBytes(48).toString('base64url'), demo: `demo-${randomBytes(4).toString('hex')}-1` } : JSON.parse(readFileSync(secretsFile, 'utf8'));

const { MongoMemoryReplSet } = createRequire(path.join(backend, 'package.json'))('mongodb-memory-server');
const databasePort = await freePort(27117);
const appPort = await freePort(4000);

console.log('Starting the database. The first time, MongoDB is downloaded ...');
let database;
try {
  // Transactions need a replica set, so this is one with a single member.
  database = await MongoMemoryReplSet.create({
    replSet: { name: 'tessaly', count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: databasePort, dbPath: folder }],
    binary: { downloadDir: path.join(root, 'node_modules', '.cache', 'mongodb') },
  });
} catch (error) {
  console.error(`\nThe bundled MongoDB did not start: ${error.message}\nUse Docker or your own MongoDB instead, as the README explains.`);
  process.exit(1);
}

let app;
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  app?.kill();
  await database.stop({ doCleanup: false }).catch(() => {});
  process.exit(code);
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

try {
  const env = {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(appPort),
    MONGODB_URI: database.getUri('tessaly'),
    JWT_ACCESS_SECRET: secrets.jwt,
    APP_URL: url(appPort),
    CORS_ORIGINS: '',
    TRUST_PROXY: '0',
    SMTP_HOST: '',
    SHOW_EMAIL_LINKS: 'true',
    BILLING_DRIVER: 'sandbox',
    STRIPE_SECRET_KEY: '',
    DISABLE_RATE_LIMITS: 'false',
    SEED_DEMO_PASSWORD: secrets.demo,
    SERVE_FRONTEND_DIR: path.join(frontend, 'dist'),
  };
  const options = { cwd: backend, env, stdio: ['ignore', 'ignore', 'inherit'] };
  const tsx = bin(backend, 'tsx/dist/cli.mjs');
  if (isNew) {
    console.log('Adding a year of sample data ...');
    await runNode([tsx, 'src/seed/run.ts'], options);
    writeFileSync(secretsFile, JSON.stringify(secrets), { mode: 0o600 });
  }
  app = startNode([tsx, 'src/server.ts'], options);
  app.on('exit', (code) => void stop(code ?? 0));
  for (let i = 0; ; i++) {
    if (await fetch(`${url(appPort)}/api/health`).then((r) => r.ok, () => false)) break;
    if (i > 100) throw new Error('The server did not start.');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  console.log(`
  Tessaly is running at ${url(appPort)}

    Organization admin   owner@halcyon.example
    Analyst              analyst@halcyon.example
    Viewer               viewer@halcyon.example
    Super admin          superadmin@tessaly.example
    Password for all     ${secrets.demo}

  API docs: ${url(appPort)}/api/docs
  Press Ctrl+C to stop. Your changes are kept in .demo-data; delete that folder
  and .demo-secrets.json to start again.
`);
} catch (error) {
  console.error(`\n${error.message}`);
  await stop(1);
}
