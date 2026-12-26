import { Types } from 'mongoose';

export type Id = Types.ObjectId;
/** Aggregation pipelines do not cast, so ids are always turned into ObjectIds explicitly. */
export const oid = (value: string | Id): Id => (typeof value === 'string' ? new Types.ObjectId(value) : value);
export const newId = (): Id => new Types.ObjectId();
export const sameId = (a: string | Id | null | undefined, b: string | Id | null | undefined) => Boolean(a && b && String(a) === String(b));
