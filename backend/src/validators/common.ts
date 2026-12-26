import { z } from 'zod';
import { COUNTRY_CODES } from '../utils/countries.js';

export const id = z.string().regex(/^[a-f\d]{24}$/i, 'This id is not valid.');
export const idParams = z.object({ id });
export const text = (max: number, min = 0) => z.string().trim().min(min, min ? 'This is required.' : undefined).max(max, `Use at most ${max} characters.`);
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
/** bcrypt reads 72 bytes at most, so longer passwords are refused instead of silently cut. */
export const password = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Use at most 72 characters.')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use at least one letter and one number.');
export const country = z.string().refine((v) => COUNTRY_CODES.includes(v), 'Choose a country.');
/** Whole minor units, up to 10 million in the main unit. */
export const amount = z.number('Enter an amount.').int().min(0).max(1_000_000_000);
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-01-31.').refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), 'This date does not exist.');
export const instant = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
export const search = z.string().trim().max(100).default('');

export const paging = (sizes = 20) => ({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(sizes),
});
export const sorting = <const K extends string>(keys: readonly K[], initial: K | `-${K}`) =>
  z.enum([...keys, ...keys.map((k) => `-${k}` as const)] as [K | `-${K}`, ...(K | `-${K}`)[]]).default(initial as never);

export const PRESETS = ['today', '7d', '30d', '90d', 'month', 'year', 'custom'] as const;
export type Preset = (typeof PRESETS)[number];
export const rangeFields = {
  range: z.enum(PRESETS).default('30d'),
  from: day.optional(),
  to: day.optional(),
};
export const rangeQuery = z.object(rangeFields);
export type RangeInput = z.output<typeof rangeQuery>;

/** A small picture as a data URL. The first bytes must match the type it claims, so no SVG or script gets in. */
const SIGNATURES: Record<string, string> = { png: 'iVBORw0KGgo', jpeg: '/9j/', webp: 'UklGR' };
export const picture = z
  .string()
  .max(400_000, 'The picture is too large. Use one below 280 KB.')
  .refine((v) => {
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(v);
    return Boolean(match && match[2]!.startsWith(SIGNATURES[match[1]!]!));
  }, 'Use a PNG, JPEG or WebP picture.')
  .nullable();
