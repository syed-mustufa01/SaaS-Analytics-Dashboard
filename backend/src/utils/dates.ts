/** Calendar arithmetic in the time zone of the organization, on top of Intl. */
export type DayString = string; // YYYY-MM-DD
export type Granularity = 'day' | 'week' | 'month';

export const isTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

const dayFormats = new Map<string, Intl.DateTimeFormat>();
export function dayIn(zone: string, at: Date): DayString {
  let format = dayFormats.get(zone);
  if (!format) dayFormats.set(zone, (format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })));
  return format.format(at);
}

const offsetFormats = new Map<string, Intl.DateTimeFormat>();
function offsetMs(zone: string, at: Date): number {
  let format = offsetFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    offsetFormats.set(zone, format);
  }
  const p = Object.fromEntries(format.formatToParts(at).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant a calendar day starts in the zone, also around daylight saving changes. */
export function startOfDay(day: DayString, zone: string): Date {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const first = utc - offsetMs(zone, new Date(utc));
  return new Date(utc - offsetMs(zone, new Date(first)));
}

const asUtc = (day: DayString) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date): DayString => date.toISOString().slice(0, 10);

export function addDays(day: DayString, days: number): DayString {
  const d = asUtc(day);
  d.setUTCDate(d.getUTCDate() + days);
  return toDay(d);
}

export function addMonths(day: DayString, months: number): DayString {
  const d = asUtc(day);
  const wanted = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(wanted, last));
  return toDay(d);
}

export const firstOfMonth = (day: DayString): DayString => `${day.slice(0, 7)}-01`;
export const firstOfYear = (day: DayString): DayString => `${day.slice(0, 4)}-01-01`;
export const daysBetween = (from: DayString, to: DayString) => Math.round((asUtc(to).getTime() - asUtc(from).getTime()) / 86_400_000);
/** Weeks start on Monday, as MongoDB's ISO weeks do. */
export const startOfWeek = (day: DayString) => addDays(day, -((asUtc(day).getUTCDay() + 6) % 7));

/** One billing period later, keeping the time of day. */
export function addPeriod(at: Date, interval: 'month' | 'year', count = 1): Date {
  const day = addMonths(toDay(at), interval === 'year' ? 12 * count : count);
  return new Date(`${day}T${at.toISOString().slice(11)}`);
}

export const bucketOf = (day: DayString, granularity: Granularity) =>
  granularity === 'day' ? day : granularity === 'week' ? startOfWeek(day) : firstOfMonth(day);

/** Every bucket between two days (both included), so charts show quiet periods as zero instead of leaving them out. */
export function bucketsBetween(from: DayString, to: DayString, granularity: Granularity): DayString[] {
  const out: DayString[] = [];
  for (let b = bucketOf(from, granularity); b <= to; b = granularity === 'month' ? addMonths(b, 1) : addDays(b, granularity === 'week' ? 7 : 1)) out.push(b);
  return out;
}
