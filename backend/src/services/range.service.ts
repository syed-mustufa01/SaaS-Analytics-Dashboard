import type { Entitlements } from '../config/entitlements.js';
import { addDays, addMonths, dayIn, daysBetween, firstOfMonth, firstOfYear, startOfDay, type DayString, type Granularity } from '../utils/dates.js';
import { invalid } from '../utils/errors.js';
import type { RangeInput } from '../validators/common.js';
import { requireFeature } from './context.service.js';

export interface Period {
  /** Calendar days in the organization's time zone, both included. */
  from: DayString;
  to: DayString;
  /** The same as instants: start included, end not. */
  start: Date;
  end: Date;
  days: number;
}
export interface Range extends Period {
  previous: Period;
  granularity: Granularity;
  timezone: string;
}

const period = (from: DayString, to: DayString, zone: string): Period => ({
  from,
  to,
  start: startOfDay(from, zone),
  end: startOfDay(addDays(to, 1), zone),
  days: daysBetween(from, to) + 1,
});

const granularityFor = (days: number): Granularity => (days <= 45 ? 'day' : days <= 180 ? 'week' : 'month');

export function resolveRange(input: RangeInput, zone: string, entitlements?: Entitlements, now = new Date()): Range {
  const today = dayIn(zone, now);
  let from = today;
  let to = today;
  let previousFrom: DayString;
  let previousTo: DayString;
  if (input.range === 'custom') {
    if (entitlements) requireFeature(entitlements, 'advanced_filtering');
    if (!input.from || !input.to) throw invalid('from', 'Choose a start and an end date.');
    if (input.from > input.to) throw invalid('to', 'The end date is before the start date.');
    if (daysBetween(input.from, input.to) > 1830) throw invalid('from', 'Choose at most five years.');
    ({ from, to } = input as { from: string; to: string });
  }
  if (input.range === '7d' || input.range === '30d' || input.range === '90d') from = addDays(today, 1 - Number.parseInt(input.range));
  if (input.range === 'month') from = firstOfMonth(today);
  if (input.range === 'year') from = firstOfYear(today);

  if (input.range === 'month' || input.range === 'year') {
    // Compared with the same part of the month or year before: 1-12 May with 1-12 April.
    const back = input.range === 'month' ? -1 : -12;
    previousFrom = addMonths(from, back);
    previousTo = addMonths(to, back);
  } else {
    previousTo = addDays(from, -1);
    previousFrom = addDays(from, -(daysBetween(from, to) + 1));
  }
  const main = period(from, to, zone);
  return { ...main, previous: period(previousFrom, previousTo, zone), granularity: granularityFor(main.days), timezone: zone };
}

/** The last `count` calendar months, the one containing `to` included. */
export function trailingMonths(to: DayString, count: number, zone: string): Range {
  const from = addMonths(firstOfMonth(to), 1 - count);
  return { ...period(from, to, zone), previous: period(addMonths(from, -count), addDays(from, -1), zone), granularity: 'month', timezone: zone };
}

export const publicRange = (r: Range) => ({
  from: r.from,
  to: r.to,
  previousFrom: r.previous.from,
  previousTo: r.previous.to,
  granularity: r.granularity,
  timezone: r.timezone,
});
