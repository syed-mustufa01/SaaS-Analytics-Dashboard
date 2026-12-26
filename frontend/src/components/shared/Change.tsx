import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { percent } from '@/lib/format';
import { cn } from '@/lib/utils';

interface ChangeProps {
  value: number | null | undefined;
  /** For churn and refunds, less is better. */
  lessIsBetter?: boolean;
  /** Rates change in percentage points. */
  points?: boolean;
  className?: string;
}
export function Change({ value, lessIsBetter, points, className }: ChangeProps) {
  if (value === null || value === undefined) return <span className={cn('text-muted-foreground text-xs', className)}>no comparison</span>;
  const flat = Math.abs(value) < 0.0005;
  const good = flat ? null : value > 0 !== Boolean(lessIsBetter);
  const Icon = flat ? Minus : value > 0 ? ArrowUp : ArrowDown;
  const size = Math.abs(value) > 9.995 ? `${Math.round(Math.abs(value) + 1)}×` : points ? `${(Math.abs(value) * 100).toFixed(1)} pts` : percent(Math.abs(value));
  return (
    <span className={cn('figures inline-flex items-center gap-0.5 text-xs font-semibold whitespace-nowrap', good === null ? 'text-muted-foreground' : good ? 'text-positive' : 'text-destructive', className)}>
      <Icon className="size-3.5" strokeWidth={2.4} aria-hidden />
      <span className="sr-only">{flat ? 'unchanged' : value > 0 ? 'up' : 'down'} </span>
      {size}
    </span>
  );
}
