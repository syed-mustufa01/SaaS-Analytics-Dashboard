import { Info } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/ui/tooltip';
import type { Figure } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Change } from './Change';

export interface Kpi {
  label: string;
  /** How the figure is worked out. */
  hint: string;
  figure: Figure | undefined;
  format: (value: number | null) => string;
  lessIsBetter?: boolean;
  points?: boolean;
  /** For figures that are a comparison already. */
  plain?: boolean;
}

/** Figures in one ruled sheet instead of a card each, so that they can be compared at a glance. */
export function Kpis({ items, loading, className }: { items: Kpi[]; loading?: boolean; className?: string }) {
  return (
    <dl className={cn('bg-border grid grid-cols-2 gap-px overflow-hidden rounded-lg border sm:grid-cols-3', className)}>
      {items.map((k) => (
        <div key={k.label} className="bg-card grid content-start gap-1 px-4 py-3.5 sm:px-5">
          <dt className="text-muted-foreground flex items-center gap-1 text-[0.8rem] font-medium">
            {k.label}
            <Tooltip label={k.hint}>
              <button type="button" aria-label={`${k.label}: ${k.hint}`} className="focus-ring text-muted-foreground/70 hover:text-foreground relative rounded-sm after:absolute after:-inset-2">
                <Info className="size-3.5" />
              </button>
            </Tooltip>
          </dt>
          {loading || !k.figure ? (
            <Skeleton className="my-1 h-10 w-24" />
          ) : (
            <>
              <dd className="figures text-xl leading-7 font-bold tracking-tight">{k.format(k.figure.value)}</dd>
              <dd className="min-h-4 leading-none">{!k.plain && <Change value={k.figure.change} lessIsBetter={k.lessIsBetter} points={k.points} />}</dd>
            </>
          )}
        </div>
      ))}
    </dl>
  );
}
