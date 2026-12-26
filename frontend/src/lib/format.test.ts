import { describe, expect, it } from 'vitest';
import { ago, dayIn, formatDay, fromMinor, money, moneyRound, percent, plural, toMinor } from './format';

describe('amounts', () => {
  it.each([
    ['49.90', 4990],
    ['1,234.5', 123450],
    ['0.07', 7],
    ['1.1', 110],
    [' 12 ', 1200],
  ])('reads %s without rounding errors', (text, minor) => expect(toMinor(text)).toBe(minor));
  it.each(['', '-5', '1.234', 'ten', '1e5', '999999999'])('refuses "%s"', (text) => expect(toMinor(text)).toBeNull());
  it('goes back to the same text', () => expect(fromMinor(toMinor('19.99'))).toBe('19.99'));
  it('shows currencies and missing values', () => {
    expect(money(123456, 'USD')).toBe('$1,234.56');
    expect(moneyRound(123456, 'EUR')).toBe('€1,235');
    expect(money(null, 'USD')).toBe('–');
    expect(percent(null)).toBe('–');
    expect(percent(0.0456)).toBe('4.6%');
  });
});

describe('dates', () => {
  it('uses the day of the organization, not of the browser', () => {
    expect(dayIn('America/New_York', '2026-01-01T03:00:00Z')).toBe('2025-12-31');
    expect(dayIn('Asia/Karachi', '2025-12-31T20:00:00Z')).toBe('2026-01-01');
  });
  it('follows the chosen format', () => {
    expect(formatDay('2026-03-09', 'MMM D, YYYY')).toBe('Mar 9, 2026');
    expect(formatDay('2026-03-09', 'DD/MM/YYYY')).toBe('09/03/2026');
    expect(formatDay('2026-03-09', 'MM/DD/YYYY')).toBe('03/09/2026');
  });
  it('says how long ago something was', () => {
    const now = Date.parse('2026-03-10T12:00:00Z');
    expect(ago('2026-03-10T11:59:50Z', now)).toBe('just now');
    expect(ago('2026-03-09T12:00:00Z', now)).toBe('yesterday');
    expect(ago('2025-03-09T12:00:00Z', now)).toBe('1 y ago');
  });
  it('counts with the right word', () => expect([plural(1, 'seat'), plural(1200, 'person', 'people')]).toEqual(['1 seat', '1,200 people']));
});
