import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PanelProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** For tables and lists that reach the edges. */
  flush?: boolean;
}
export function Panel({ title, description, action, children, className, flush }: PanelProps) {
  return (
    <section className={cn('bg-card flex min-w-0 flex-col rounded-lg border', className)}>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-3.5 pb-2.5">
        <div className="min-w-0">
          <h2 className="text-[0.95rem] leading-6 font-semibold">{title}</h2>
          {description && <p className="text-muted-foreground text-[0.8rem]">{description}</p>}
        </div>
        {action}
      </div>
      <div className={cn('min-w-0 flex-1', !flush && 'px-5 pb-5')}>{children}</div>
    </section>
  );
}
