import type { RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { env } from '../config/env.js';
import type { LimiterName } from '../utils/endpoint.js';

const minutes = (n: number) => n * 60_000;
const limiter = (options: Partial<Options>): RequestHandler =>
  env.DISABLE_RATE_LIMITS
    ? (_req, _res, next) => next()
    : rateLimit({
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, res) => {
          res.status(429).json({ success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please wait a little and try again.' } });
        },
        ...options,
      });

/** Counters live in the memory of one server. Several servers would need a shared store, as docs/DEPLOYMENT.md explains. */
export function createLimiters(): Record<LimiterName | 'api', RequestHandler[]> {
  return {
    api: [limiter({ windowMs: minutes(1), limit: 400 })],
    login: [
      /** Failed sign-ins per address and account together, then per address over all accounts. */
      limiter({
        windowMs: minutes(15),
        limit: 8,
        skipSuccessfulRequests: true,
        keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254)}`,
      }),
      limiter({ windowMs: minutes(15), limit: 40, skipSuccessfulRequests: true }),
    ],
    register: [limiter({ windowMs: minutes(60), limit: 20 })],
    email: [limiter({ windowMs: minutes(60), limit: 20 })],
    password: [limiter({ windowMs: minutes(15), limit: 10, skipSuccessfulRequests: true })],
    export: [limiter({ windowMs: minutes(5), limit: 40 })],
  };
}
