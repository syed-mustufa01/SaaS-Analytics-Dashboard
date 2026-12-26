import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError, messageOf } from './api';
import { toMinor } from './format';

/** These mirror the rules of the API, so most mistakes show before anything is sent. The API checks again. */
export const required = (message = 'This is required.', max = 200) => z.string().trim().min(1, message).max(max, `Use at most ${max} characters.`);
export const emailField = z.string().trim().min(1, 'Enter an email address.').pipe(z.email('Enter a valid email address.'));
export const passwordField = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 characters.')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use at least one letter and one number.');
export const amountField = z.string().refine((v) => toMinor(v) !== null, 'Enter an amount like 49.90.');
export const optionalAmount = z.string().refine((v) => !v.trim() || toMinor(v) !== null, 'Enter an amount like 49.90, or leave it empty.');

/** Shows the messages of the API next to their fields, and anything else as a toast. */
export function showFormError<T extends FieldValues>(form: UseFormReturn<T, unknown, never> | UseFormReturn<T>, error: unknown) {
  const target = form as UseFormReturn<T>;
  const values = target.getValues();
  const known = error instanceof ApiError ? error.fields.filter((d) => d.path.split('.')[0]! in values) : [];
  known.forEach((d, i) => target.setError(d.path as Path<T>, { message: d.message }, { shouldFocus: i === 0 }));
  if (!known.length) toast.error(messageOf(error));
}
