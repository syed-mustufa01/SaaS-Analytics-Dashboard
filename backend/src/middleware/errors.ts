import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AppError, conflict, isDuplicateKey, notFound } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  if (isDuplicateKey(error)) return conflict('This already exists.', 'DUPLICATE');
  if (error instanceof mongoose.Error.ValidationError) {
    return new AppError(422, 'VALIDATION_ERROR', 'Some of the information is not valid.', Object.values(error.errors).map((e) => ({ path: e.path, message: e.message })));
  }
  const type = (error as { type?: string } | null)?.type;
  if (type === 'entity.parse.failed') return new AppError(400, 'INVALID_JSON', 'The request is not valid JSON.');
  if (type === 'entity.too.large') return new AppError(413, 'TOO_LARGE', 'The request is too large.');
  return null;
}

export const unknownRoute = (_req: Request, _res: Response, next: NextFunction) => next(notFound('Endpoint'));

/** Every failure leaves through here, in one shape. Unexpected ones are logged and never described to the client. */
export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(error);
  const known = toAppError(error);
  if (!known) logger.error({ err: error, method: req.method, path: req.path }, 'Unexpected error');
  const { status, code, message, details } = known ?? new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
  res.status(status).json({ success: false, error: { code, message, ...(details === undefined ? {} : { details }) } });
}
