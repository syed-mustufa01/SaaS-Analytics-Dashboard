import mongoose, { type ClientSession } from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);
mongoose.set('runValidators', true);

export async function connectDatabase(uri = env.MONGODB_URI) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 20 });
}

export const disconnectDatabase = () => mongoose.disconnect();

/** Runs work atomically. MongoDB needs a replica set for this, which Atlas and the bundled setups provide. */
export function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  return mongoose.connection.transaction(work) as Promise<T>;
}

export async function pingDatabase(): Promise<number> {
  const started = performance.now();
  await mongoose.connection.db!.admin().ping();
  return Math.round((performance.now() - started) * 10) / 10;
}

export async function databaseStats() {
  const stats = await mongoose.connection.db!.stats();
  return { collections: stats.collections as number, documents: stats.objects as number, sizeBytes: (stats.dataSize + stats.indexSize) as number };
}
