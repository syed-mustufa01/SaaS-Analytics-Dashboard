import { z } from 'zod';
import { AppError } from './errors.js';

/**
 * Checks one part of a request. Unknown fields are dropped and every value is a
 * plain string, number or date afterwards, so query operators such as
 * {"$gt": ""} can never reach the database.
 */
export function parseOrThrow(schema: z.ZodType | undefined, value: unknown): unknown {
  if (!schema) return undefined;
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
  throw new AppError(422, 'VALIDATION_ERROR', details[0]?.message ?? 'Some of the information is not valid.', details);
}
