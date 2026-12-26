import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const claims = { issuer: 'tessaly-api', audience: 'tessaly-app' } as const;

export const signAccessToken = (userId: string, sessionId: string, expiresIn = env.ACCESS_TOKEN_MINUTES * 60) =>
  jwt.sign({ sid: sessionId }, env.JWT_ACCESS_SECRET, { ...claims, subject: userId, algorithm: 'HS256', expiresIn });

export function verifyAccessToken(token: string): { userId: string; sessionId: string } | null {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { ...claims, algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub || typeof payload.sid !== 'string') return null;
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return null;
  }
}
