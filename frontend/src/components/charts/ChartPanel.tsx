import { ChartSpline, Table2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Panel } from '@/components/shared/Panel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface Series {
  key: string;
  label: string;
  color: string;
}
export const CHART = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'] as const;

export const Legend = ({ series, line }: { series: Series[]; line?: boolean }) => (
  <ul className="text-muted-foreground mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium">
    {series.map((s) => (
      <li key={s.key} className="flex items-center gap-1.5">
        <span className={cn('w-2.5 rounded-[2px]', line ? 'h-0.5' : 'h-2.5')} style={{ background: s.color }} aria-hidden />
        {s.label}
      </li>
    ))}
  </ul>
);

export interface TableView {
  columns: { key: string; label: string; format?: (value: never) => ReactNode }[];
  rows: object[];
}

/** The numbers behind a chart, for reading exactly and for screen readers. */
export function ValueTable({ table: { columns, rows }, label, className }: { table: TableView; label: string; className?: string }) {
  return (
    <div className={cn('overflow-auto', className)} tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-sm">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c.key} scope="col" className={cn('bg-card text-muted-foreground sticky top-0 border-b py-2 pr-4 text-xs font-semibold whitespace-nowrap last:pr-1', i ? 'text-right' : 'text-left')}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b last:border-0">
              {columns.map((c, j) => {
                const value = (row as Record<string, unknown>)[c.key];
                return (
                  <td key={c.key} className={cn('py-1.5 pr-4 last:pr-1', j ? 'figures text-right whitespace-nowrap' : 'font-medium min-w-24')}>
                    {c.format ? c.format(value as never) : (value as ReactNode)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface ChartPanelProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  loading?: boolean;
  /** Shown instead of the chart when there is nothing to draw. */
  empty?: false | string;
  table?: TableView;
  height?: number;
  className?: string;
  children: ReactNode;
}
export function ChartPanel({ title, description, action, loading, empty, table, height = 240, className, children }: ChartPanelProps) {
  const [asTable, setAsTable] = useState(false);
  const label = asTable ? 'Show as chart' : 'Show as table';
  return (
    <Panel
      title={title}
      description={description}
      className={className}
      action={
        (action || table) && (
          <div className="flex items-center gap-1.5">
            {action}
            {table && !empty && !loading && (
              <Tooltip label={label}>
                <Button variant="ghost" size="icon-sm" className="text-muted-foreground -mr-2" aria-label={`${title}: ${label.toLowerCase()}`} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
                  {asTable ? <ChartSpline /> : <Table2 />}
                </Button>
              </Tooltip>
            )}
          </div>
        )
      }
    >
      {loading ? (
        <Skeleton style={{ height }} />
      ) : empty ? (
        <div className="text-muted-foreground grid place-items-center rounded-md border border-dashed px-6 text-center text-sm" style={{ height: Math.min(height, 200) }}>
          {empty}
        </div>
      ) : asTable && table ? (
        <div className="max-h-80 overflow-hidden">
          <ValueTable table={table} label={title} className="max-h-80" />
        </div>
      ) : (
        <figure aria-label={title}>{children}</figure>
      )}
    </Panel>
  );
}
