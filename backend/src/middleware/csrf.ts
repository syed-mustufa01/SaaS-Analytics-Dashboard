import type { NextFunction, Request, Response } from 'express';
import { allowedOrigins } from '../config/env.js';
import { forbidden } from '../utils/errors.js';

/**
 * Cookies identify the user, so another site must not be able to make their
 * browser send a request. Three independent layers prevent it: SameSite cookies;
 * a custom header, which a form cannot set and a cross-site script cannot send
 * without passing the CORS check; and the browser's own Origin header.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'tessaly') return next(forbidden('The request is missing its security header.', 'CSRF'));
  const origin = req.get('origin');
  if (origin && !allowedOrigins.includes(origin) && URL.parse(origin)?.host !== req.get('host')) {
    return next(forbidden('Requests from this site are not allowed.', 'CSRF'));
  }
  next();
}
