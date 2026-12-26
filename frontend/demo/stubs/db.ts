import { stats, transaction } from '../database';

export const inTransaction = transaction;
export const pingDatabase = async () => {
  const started = performance.now();
  stats();
  return Math.round((performance.now() - started) * 10) / 10;
};
export const databaseStats = async () => stats();
