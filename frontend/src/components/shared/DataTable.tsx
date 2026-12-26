import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ListState } from '@/hooks/useListState';
import type { PageMeta } from '@/lib/api';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ErrorState } from './States';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'right';
  /** The name the API sorts by. */
  sort?: string;
  /** Columns that can go when the screen is narrow. */
  hide?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}
const HIDE = { sm: 'max-sm:hidden', md: 'max-md:hidden', lg: 'max-lg:hidden', xl: 'max-xl:hidden' };

interface DataTableProps<T> {
  label: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  /** Old rows are shown while new ones load. */
  stale?: boolean;
  error?: unknown;
  onRetry?: () => void;
  empty: ReactNode;
  list?: ListState;
  defaultSort?: string;
  meta?: PageMeta;
  /** Opens the row. The first cell should hold a real link or button for keyboards. */
  onRow?: (row: T) => void;
}

export function DataTable<T>({ label, columns, rows, rowKey, loading, stale, error, onRetry, empty, list, defaultSort, meta, onRow }: DataTableProps<T>) {
  if (error && !rows) return <ErrorState error={error} onRetry={onRetry} />;
  if (rows && !rows.length && !loading) return empty;
  const sort = list?.get('sort') || defaultSort || '';
  const cellClass = (c: Column<T>) => cn(c.align === 'right' && 'figures text-right', c.hide && HIDE[c.hide], c.className);
  return (
    <>
      <div className="relative overflow-x-auto" aria-busy={loading || stale || undefined}>
        <table className="w-full text-sm" aria-label={label}>
          <thead>
            <tr className="bg-muted border-y">
              {columns.map((c) => {
                const active = c.sort && sort.replace('-', '') === c.sort;
                const descending = sort.startsWith('-');
                const Icon = active ? (descending ? ArrowDown : ArrowUp) : ChevronsUpDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (descending ? 'descending' : 'ascending') : undefined}
                    className={cn('text-muted-foreground h-9 px-3 text-left text-xs font-semibold whitespace-nowrap first:pl-5 last:pr-5', cellClass(c))}
                  >
                    {c.sort && list ? (
                      <button
                        type="button"
                        className={cn('hover:text-foreground focus-ring inline-flex h-9 items-center gap-1 rounded', active && 'text-foreground')}
                        onClick={() => list.set({ sort: active && descending ? c.sort : `-${c.sort}` })}
                      >
                        {c.header}
                        <Icon className={cn('size-3.5', !active && 'opacity-50')} aria-hidden />
                      </button>
                    ) : (
                      c.header || <span className="sr-only">Actions</span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={cn('transition-opacity', stale && 'opacity-55')}>
            {loading && !rows
              ? Array.from({ length: 8 }, (_, i) => (
                  <tr key={i} className="border-b last:border-0">
                    {columns.map((c, j) => (
                      <td key={c.key} className={cn('px-3 py-3.5 first:pl-5 last:pr-5', cellClass(c))}>
                        <Skeleton className={cn('h-4', j === 0 ? 'w-32' : 'w-16', c.align === 'right' && 'ml-auto')} />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className={cn('border-b last:border-0', onRow && 'hover:bg-muted cursor-pointer transition-colors')}
                    onClick={
                      onRow &&
                      ((event) => {
                        // Links, buttons and menus inside the row do their own thing.
                        if (!(event.target as HTMLElement).closest('a,button,[role=menuitem],[role=dialog]') && !getSelection()?.toString()) onRow(row);
                      })
                    }
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={cn('h-13 px-3 py-2 first:pl-5 last:pr-5', cellClass(c))}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {meta && list && <Pagination meta={meta} onPage={(page) => list.set({ page: page === 1 ? null : page })} />}
    </>
  );
}

export function Pagination({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) {
  if (meta.total === 0) return null;
  const first = (meta.page - 1) * meta.pageSize + 1;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 border-t px-5 py-2.5">
      <p className="text-muted-foreground figures text-[0.8rem]">
        {count(first)}–{count(Math.min(meta.total, meta.page * meta.pageSize))} of {count(meta.total)}
      </p>
      <div className={cn('flex gap-1.5', meta.pages <= 1 && 'invisible')}>
        <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={meta.page >= meta.pages} onClick={() => onPage(meta.page + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}
