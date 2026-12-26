import { CounterModel } from '../models/index.js';
import type { Id } from '../utils/ids.js';

/** Hands out consecutive numbers atomically. `count` reserves several at once and returns the first. */
export async function nextNumber(orgId: Id, name: 'sale' | 'charge' | 'refund', count = 1): Promise<number> {
  const row = await CounterModel.findOneAndUpdate({ _id: `${String(orgId)}:${name}` }, { $inc: { value: count } }, { upsert: true, returnDocument: 'after' }).lean();
  return 1000 + row!.value - count + 1;
}
