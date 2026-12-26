import { createHash, randomBytes } from 'node:crypto';

export const randomToken = () => randomBytes(32).toString('base64url');
/** Tokens are long and random, so a fast one-way hash is enough. Only the hash is ever stored. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
