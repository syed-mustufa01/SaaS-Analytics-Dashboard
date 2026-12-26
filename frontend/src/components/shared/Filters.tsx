import { CalendarDays, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOrg } from '@/hooks/useAuth';
import type { ListState } from '@/hooks/useListState';
import { PRESETS, rangeOf } from '@/hooks/useRange';
import { dayIn, formatDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Field } from './Field';

/** Waits until the typing stops before it asks the server. */
export function SearchBox({ list, placeholder, label, name = 'q', className }: { list: ListState; placeholder: string; label: string; name?: string; className?: string }) {
  const current = list.get(name);
  const [text, setText] = useState(current);
  const [seen, setSeen] = useState(current);
  const [written, setWritten] = useState(current);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The address can also change from outside, with Back or a "clear" button.
  if (current !== seen) {
    setSeen(current);
    if (current !== written) {
      setWritten(current);
      setText(current);
    }
  }
  const type = (value: string, wait = 300) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setWritten(value);
      list.set({ [name]: value });
    }, wait);
  };
  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
      <Input type="search" aria-label={label} placeholder={placeholder} value={text} onChange={(e) => type(e.target.value)} className="h-9 pl-9 [&::-webkit-search-cancel-button]:hidden" />
      {text && (
        <button type="button" aria-label="Clear search" onClick={() => type('', 0)} className="text-muted-foreground hover:text-foreground focus-ring absolute inset-y-0 right-0 grid w-9 place-items-center rounded-md">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** The period of a page: a preset, or two days of your own. */
export function RangePicker({ list, allTime }: { list: ListState; allTime?: boolean }) {
  const { has, zone, format } = useOrg();
  const [open, setOpen] = useState(false);
  const range = rangeOf(list);
  const today = dayIn(zone, new Date());
  const [from, setFrom] = useState(range.from ?? '');
  const [to, setTo] = useState(range.to ?? today);
  const everything = allTime && !list.get('range');
  const label = everything ? 'All time' : range.range === 'custom' ? `${formatDay(range.from, format)} – ${formatDay(range.to, format)}` : PRESETS[range.range];
  const wrong = from && to && from > to;
  const choose = (value: string | null) => {
    list.set({ range: value, from: null, to: null });
    setOpen(false);
  };
  const option = (key: string, text: string, active: boolean, value: string | null) => (
    <button
      key={key}
      type="button"
      aria-pressed={active}
      onClick={() => choose(value)}
      className={cn('hover:bg-accent focus-ring rounded-sm px-2.5 py-2 text-left text-sm', active && 'bg-accent text-primary font-semibold')}
    >
      {text}
    </button>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="font-medium max-sm:flex-1">
          <CalendarDays className="text-muted-foreground" />
          <span className="sr-only">Period: </span>
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="grid w-72 gap-3 p-3">
        <div className="grid grid-cols-2 gap-0.5">
          {allTime && option('all', 'All time', Boolean(everything), null)}
          {Object.entries(PRESETS).map(([key, text]) => option(key, text, !everything && range.range === key, key === '30d' && !allTime ? null : key))}
        </div>
        <form
          className="grid gap-3 border-t pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            list.set({ range: 'custom', from, to });
            setOpen(false);
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <Field label="From">
              <Input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} disabled={!has('advanced_filtering')} className="px-2" />
            </Field>
            <Field label="To">
              <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} disabled={!has('advanced_filtering')} className="px-2" />
            </Field>
          </div>
          {has('advanced_filtering') ? (
            <Button type="submit" size="sm" disabled={!from || !to || Boolean(wrong)}>
              Apply dates
            </Button>
          ) : (
            <p className="text-muted-foreground text-xs">Your own dates come with the Professional plan.</p>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}

export const ClearFilters = ({ list, keys }: { list: ListState; keys: string[] }) =>
  keys.some((k) => list.get(k)) ? (
    <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => list.set(Object.fromEntries(keys.map((k) => [k, null])))}>
      <X /> Clear filters
    </Button>
  ) : null;
