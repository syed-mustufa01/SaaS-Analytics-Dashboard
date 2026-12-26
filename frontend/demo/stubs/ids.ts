import { newId as create } from '../database';

export type Id = string;
export const oid = (value: string): Id => value;
export const newId = create;
export const sameId = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b && a === b);
