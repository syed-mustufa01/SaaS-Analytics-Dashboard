import type { ListState } from './useListState';

export const PRESETS = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', month: 'This month', year: 'This year' } as const;
export type Preset = keyof typeof PRESETS | 'custom';

/** The period of a page. It is part of the address, like every other filter. */
export function rangeOf(list: ListState) {
  const from = list.get('from');
  const to = list.get('to');
  const range = list.get('range');
  if (range === 'custom' && from && to) return { range: 'custom' as const, from, to };
  return { range: range in PRESETS ? (range as keyof typeof PRESETS) : ('30d' as const) };
}
