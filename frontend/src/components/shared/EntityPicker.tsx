import { Command } from 'cmdk';
import { ChevronDown, Search } from 'lucide-react';
import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounced } from '@/hooks/useDebounced';
import { useRows } from '@/hooks/useData';
import type { Query } from '@/lib/api';
import { cn } from '@/lib/utils';

interface EntityPickerProps<T extends { id: string; name: string }> {
  /** The list to search, for example /customers. */
  path: string;
  query?: Query;
  value: { id: string; name: string } | null;
  onChange: (row: T) => void;
  detail: (row: T) => string;
  placeholder: string;
  noun: string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Chooses one record out of many. The server searches, so it works with thousands of them. */
export function EntityPicker<T extends { id: string; name: string }>({ path, query, value, onChange, detail, placeholder, noun, ...control }: EntityPickerProps<T>) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 200);
  const { data, isFetching } = useRows<T[]>(path, { ...query, q, pageSize: 20 }, open);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger
        {...control}
        type="button"
        role="combobox"
        aria-expanded={open}
        className="border-input bg-card focus-visible:border-ring aria-invalid:border-destructive focus-ring flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border px-3 text-left text-base md:text-sm"
      >
        <span className={cn('truncate', !value && 'text-muted-foreground')}>{value?.name ?? placeholder}</span>
        <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command shouldFilter={false} label={placeholder}>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="text-muted-foreground size-4" aria-hidden />
            <Command.Input value={text} onValueChange={setText} placeholder={`Search ${noun}`} className="placeholder:text-muted-foreground h-10 w-full bg-transparent text-base outline-none md:text-sm" />
          </div>
          <Command.List className="max-h-60 overflow-y-auto p-1">
            <Command.Empty className="text-muted-foreground py-6 text-center text-sm">{isFetching ? 'Searching…' : 'Nothing found.'}</Command.Empty>
            {data?.data.map((row) => (
              <Command.Item
                key={row.id}
                value={row.id}
                onSelect={() => {
                  onChange(row);
                  setOpen(false);
                }}
                className="data-[selected=true]:bg-accent flex min-h-9 cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 text-sm"
              >
                <span className="truncate font-medium">{row.name}</span>
                <span className="text-muted-foreground ml-auto truncate text-xs">{detail(row)}</span>
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
