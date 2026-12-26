import { Picker } from '@/components/shared/Field';
import type { ListState } from '@/hooks/useListState';
import { PRESETS } from '@/hooks/useRange';

export const AdminRange = ({ list }: { list: ListState }) => <Picker size="sm" className="w-40" aria-label="Period" value={list.get('range') || '30d'} onChange={(range) => list.set({ range: range === '30d' ? null : range })} options={Object.entries(PRESETS).map(([value, label]) => ({ value, label }))} />;
