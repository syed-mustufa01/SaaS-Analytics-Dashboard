import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { ensureDefaults } from './seed/defaults.js';
import { ensureIndexes } from './seed/indexes.js';
import { billingProvider } from './services/billing/gateway.js';
import { startJobs } from './services/jobs.service.js';
import { logger } from './utils/logger.js';

await connectDatabase();
await ensureIndexes();
await ensureDefaults();
const stopJobs = startJobs();
const server = createApp().listen(env.PORT, () => logger.info(`Tessaly API on port ${env.PORT}, billing: ${billingProvider}`));

function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  stopJobs();
  server.close(() => void disconnectDatabase().then(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
