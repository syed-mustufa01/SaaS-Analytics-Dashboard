import type { CookieOptions, NextFunction, Request, Response, Router } from 'express';
import { env, isHttps } from '../config/env.js';
import { createLimiters } from '../middleware/rateLimit.js';
import { authorize } from '../services/context.service.js';
import { Reply, type EndpointDefinition, type Tokens } from '../utils/endpoint.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { parseOrThrow } from '../utils/validate.js';

const ACCESS_COOKIE = 'tessaly_access';
const REFRESH_COOKIE = 'tessaly_refresh';
const base: CookieOptions = { httpOnly: true, secure: isHttps, sameSite: 'lax' };
const access: CookieOptions = { ...base, path: '/api' };
/** The refresh token is only ever sent to the endpoints that need it. */
const refresh: CookieOptions = { ...base, path: '/api/v1/auth' };

function setCookies(res: Response, tokens: Tokens) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...access, maxAge: env.ACCESS_TOKEN_MINUTES * 60_000 });
  if (tokens.refreshToken) res.cookie(REFRESH_COOKIE, tokens.refreshToken, { ...refresh, expires: tokens.refreshExpires });
}

function send(res: Response, result: unknown) {
  const reply = result instanceof Reply ? result : new Reply(result ?? null);
  const { status = 200, meta, signIn, signOut, file } = reply.options;
  if (signIn) setCookies(res, signIn);
  if (signOut) {
    res.clearCookie(ACCESS_COOKIE, access);
    res.clearCookie(REFRESH_COOKIE, refresh);
  }
  if (file) {
    res.type(file.type).attachment(file.name).send(file.content);
    return;
  }
  res.status(status).json({ success: true, data: reply.data, ...(meta ? { meta } : {}) });
}

/** Turns the endpoint definitions into Express routes: limit, authorize, validate, then run. */
export function mount(router: Router, endpoints: EndpointDefinition[]) {
  const limiters = createLimiters();
  router.use(...limiters.api);
  for (const def of endpoints) {
    router[def.method](def.path, ...(def.limiter ? limiters[def.limiter] : []), async (req: Request, res: Response, next: NextFunction) => {
      try {
        const token: unknown = req.cookies?.[ACCESS_COOKIE];
        const context = await authorize(def.access, typeof token === 'string' ? verifyAccessToken(token) : null);
        const refreshToken: unknown = req.cookies?.[REFRESH_COOKIE];
        const result = await def.handler({
          ...context,
          params: parseOrThrow(def.params, req.params),
          query: parseOrThrow(def.query, req.query),
          body: parseOrThrow(def.body, req.body),
          meta: { ip: req.ip ?? '', userAgent: (req.get('user-agent') ?? '').slice(0, 300), refreshToken: typeof refreshToken === 'string' ? refreshToken : null },
        } as never);
        send(res, result);
      } catch (error) {
        next(error);
      }
    });
  }
}
