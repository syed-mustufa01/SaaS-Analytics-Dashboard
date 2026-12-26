/**
 * Money is stored and added up as whole minor units (cents), never as fractions.
 * Rounding happens only where a division is unavoidable, in this file.
 */
const formatters = new Map<string, Intl.NumberFormat>();

/** Currencies with two decimals. Others would need their own minor unit and are not offered. */
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'PKR', 'INR', 'AED'] as const;
export type Currency = (typeof CURRENCIES)[number];

export function formatMoney(minor: number, currency: string): string {
  let format = formatters.get(currency);
  if (!format) formatters.set(currency, (format = new Intl.NumberFormat('en-US', { style: 'currency', currency })));
  return format.format(minor / 100);
}

/** For CSV files: 123456 -> "1234.56". */
export function toDecimal(minor: number): string {
  const abs = Math.abs(minor);
  return `${minor < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Reads "1,234.5" as 123450 without passing through a floating point amount. Null when it is not an amount. */
export function parseDecimal(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim().replaceAll(',', ''));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}

/** A price per year counts as a twelfth per month, rounded once to a whole minor unit. */
export const monthlyAmount = (amount: number, interval: 'month' | 'year', quantity = 1) =>
  interval === 'year' ? Math.round((amount * quantity) / 12) : amount * quantity;

/** null when there is nothing to divide by. The app shows that as a dash, never as 0% or infinity. */
export const ratio = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);
export const divideMoney = (amount: number, by: number): number | null => (by > 0 ? Math.round(amount / by) : null);
/** Change against an earlier value. There is no meaningful percentage from zero or from a negative base. */
export const growth = (now: number, before: number): number | null => (before > 0 ? (now - before) / before : null);
