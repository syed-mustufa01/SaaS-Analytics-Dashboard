import { Badge } from '@/components/ui/badge';
import type { Tone } from '@/lib/labels';
import { cn } from '@/lib/utils';

const DOT: Record<Tone, string> = { neutral: 'bg-muted-foreground', positive: 'bg-positive', warning: 'bg-warning', destructive: 'bg-destructive', accent: 'bg-primary' };

export function StatusBadge<K extends string>({ of, status }: { of: Record<K, { label: string; tone: Tone }>; status: K }) {
  const { label, tone } = of[status] ?? { label: status, tone: 'neutral' };
  return (
    <Badge variant={tone}>
      <span className={cn('size-1.5 rounded-[1px]', DOT[tone])} aria-hidden />
      {label}
    </Badge>
  );
}
