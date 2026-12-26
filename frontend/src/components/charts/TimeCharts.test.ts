import { describe, expect, it } from 'vitest';
import { axisTicks } from './TimeCharts';

describe('axisTicks', () => {
  it('encloses the data with round steps', () => {
    expect(axisTicks([0, 762_000])).toEqual([0, 200_000, 400_000, 600_000, 800_000]);
    expect(axisTicks([3])).toEqual([0, 1, 2, 3]);
  });
  it('goes below zero for refunds', () => expect(axisTicks([-40, 100])).toEqual([-50, 0, 50, 100]));
  it('has a scale without data', () => expect(axisTicks([])).toEqual([0, 1]));
  it('ends shares at the given maximum', () => {
    const ticks = axisTicks([0.82, 0.97], 1);
    expect(ticks.at(-1)).toBe(1);
    expect(ticks[0]).toBeLessThanOrEqual(0.82);
    expect(axisTicks([1, 1], 1)).toEqual([0.95, 1]);
  });
});
