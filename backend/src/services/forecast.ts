import { addMonths } from '../utils/dates.js';

export interface ForecastPoint {
  date: string;
  value: number;
  low: number;
  high: number;
}
export const FORECAST_MIN_MONTHS = 4;

/**
 * Continues a straight line fitted by least squares through the net revenue of
 * complete months. The range is one standard deviation of how far past months
 * were from that line. It knows nothing about seasons or plans: an estimate.
 */
export function forecast(months: { date: string; net: number }[], ahead = 3): ForecastPoint[] {
  const firstWithData = months.findIndex((m) => m.net !== 0);
  const known = firstWithData < 0 ? [] : months.slice(firstWithData);
  const n = known.length;
  if (n < FORECAST_MIN_MONTHS) return [];
  const meanX = (n - 1) / 2;
  const meanY = known.reduce((s, m) => s + m.net, 0) / n;
  let covariance = 0;
  let variance = 0;
  known.forEach((m, x) => {
    covariance += (x - meanX) * (m.net - meanY);
    variance += (x - meanX) ** 2;
  });
  const slope = covariance / variance;
  const at = (x: number) => meanY + slope * (x - meanX);
  const spread = Math.sqrt(known.reduce((s, m, x) => s + (m.net - at(x)) ** 2, 0) / Math.max(1, n - 2));
  const positive = (v: number) => Math.max(0, Math.round(v));
  return Array.from({ length: ahead }, (_, i) => {
    const value = at(n + i);
    return { date: addMonths(known[n - 1]!.date, i + 1), value: positive(value), low: positive(value - spread), high: positive(value + spread) };
  });
}
