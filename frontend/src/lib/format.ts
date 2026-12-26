export const DATE_FORMATS = ['MMM D, YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
export const CURRENCIES = { USD: 'US dollar', EUR: 'Euro', GBP: 'British pound', CAD: 'Canadian dollar', AUD: 'Australian dollar', PKR: 'Pakistani rupee', INR: 'Indian rupee', AED: 'UAE dirham' } as const;

const cache = new Map<string, Intl.NumberFormat>();
function numberFormat(key: string, options: Intl.NumberFormatOptions) {
  let format = cache.get(key);
  if (!format) cache.set(key, (format = new Intl.NumberFormat('en-US', options)));
  return format;
}

/** Amounts arrive in minor units (cents). null means that there is nothing to divide by, shown as a dash. */
export const money = (minor: number | null | undefined, currency: string) => (minor === null || minor === undefined ? '–' : numberFormat(currency, { style: 'currency', currency }).format(minor / 100));
/** Without cents, for large figures in tiles. */
export const moneyRound = (minor: number | null | undefined, currency: string) =>
  minor === null || minor === undefined ? '–' : numberFormat(`${currency}0`, { style: 'currency', currency, maximumFractionDigits: 0 }).format(minor / 100);
/** For axes: $12.5K. */
export const moneyShort = (minor: number, currency: string) => numberFormat(`${currency}s`, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(minor / 100);
export const count = (value: number | null | undefined) => (value === null || value === undefined ? '–' : numberFormat('n', { maximumFractionDigits: 2 }).format(value));
export const percent = (value: number | null | undefined, digits = 1) => (value === null || value === undefined ? '–' : numberFormat(`p${digits}`, { style: 'percent', maximumFractionDigits: digits }).format(value));
export const bytes = (value: number) => (value < 1024 ** 2 ? `${Math.round(value / 1024)} KB` : `${(value / 1024 ** 2).toFixed(1)} MB`);

export const currencySymbol = (currency: string) => numberFormat(currency, { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
/** "1,234.5" as 123450, without a floating point amount in between. Null when it is not an amount. */
export function toMinor(text: string): number | null {
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(text.trim().replaceAll(',', ''));
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}
export const fromMinor = (minor: number | null | undefined) => (minor === null || minor === undefined ? '' : (minor / 100).toFixed(2));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The calendar day of an instant in a time zone, as YYYY-MM-DD. */
export const dayIn = (zone: string, at: string | Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));

export function formatDay(day: string, format: DateFormat) {
  const [year, month, date] = day.split('-') as [string, string, string];
  switch (format) {
    case 'DD/MM/YYYY':
      return `${date}/${month}/${year}`;
    case 'MM/DD/YYYY':
      return `${month}/${date}/${year}`;
    case 'YYYY-MM-DD':
      return day;
    default:
      return `${MONTHS[Number(month) - 1]} ${Number(date)}, ${year}`;
  }
}
export const formatDate = (at: string | null | undefined, zone: string, format: DateFormat) => (at ? formatDay(dayIn(zone, at), format) : '–');
export const formatTime = (at: string, zone: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(at));

/** Short labels for chart axes. */
export const axisDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
export const axisMonth = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ’${day.slice(2, 4)}`;
export const monthName = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

export function ago(at: string, now = Date.now()) {
  const minutes = Math.round((now - Date.parse(at)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 31) return days === 1 ? 'yesterday' : `${days} days ago`;
  const months = Math.round(days / 30.4);
  return months < 12 ? `${months} ${months === 1 ? 'month' : 'months'} ago` : `${Math.round(days / 365)} y ago`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
