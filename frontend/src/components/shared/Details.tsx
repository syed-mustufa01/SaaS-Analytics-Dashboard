import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from './States';

/** A record next to its list. The address names it, so the view can be shared and closed with Back. */
export function DetailSheet({ open, onClose, title, description, loading, error, footer, children }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; loading?: boolean; error?: unknown; footer?: ReactNode; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="sm:max-w-lg">
        <div className="flex items-start gap-3 border-b px-5 py-4">
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate text-lg font-bold">{title}</SheetTitle>
            <SheetDescription asChild>
              <div className="text-muted-foreground text-sm">{description}</div>
            </SheetDescription>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-muted-foreground hover:bg-accent focus-ring -mr-1.5 grid size-9 place-items-center rounded-md">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {error ? (
            <ErrorState error={error} />
          ) : loading ? (
            <div className="grid gap-3">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : (
            children
          )}
        </div>
        {footer && !loading && !error && <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-3">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}

export const Facts = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid gap-x-6 text-sm">
    {items
      .filter(([, value]) => value !== null && value !== undefined && value !== '')
      .map(([label, value]) => (
        <div key={label} className="flex items-start justify-between gap-6 border-b py-2.5 last:border-0">
          <dt className="text-muted-foreground shrink-0">{label}</dt>
          <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
        </div>
      ))}
  </dl>
);
