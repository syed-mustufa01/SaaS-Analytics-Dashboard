import 'dotenv/config';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    mongo: string;
  }
}

/** The tests run on a real MongoDB: the one in TEST_MONGODB_URI, or a temporary one that is downloaded once. */
export default async function setup(project: TestProject) {
  const given = process.env.TEST_MONGODB_URI;
  if (given) {
    project.provide('mongo', given);
    return;
  }
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  project.provide('mongo', server.getUri());
  return () => server.stop();
}
