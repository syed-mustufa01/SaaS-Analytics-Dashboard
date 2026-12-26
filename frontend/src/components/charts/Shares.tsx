import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { percent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CHART } from './ChartPanel';

export interface Share {
  key: string;
  name: string;
  value: number;
  detail?: string;
  link?: string;
}

/** Parts of a whole: a ring, and a list that carries the same values as text. */
export function Donut({ data, format, total }: { data: Share[]; format: (value: number) => string; total: { label: string; value: string } }) {
  const shown = data.filter((d) => d.value > 0);
  const sum = shown.reduce((n, d) => n + d.value, 0);
  // Six colors can be told apart. Everything after the fifth becomes one entry.
  const parts = shown.length > 6 ? [...shown.slice(0, 5), { key: 'rest', name: 'Other', value: shown.slice(5).reduce((n, d) => n + d.value, 0) }] : shown;
  const color = (i: number) => (parts[i]?.key === 'rest' ? 'var(--chart-rest)' : CHART[i]!);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative mx-auto size-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 160, height: 160 }}>
          <PieChart>
            <Tooltip
              content={({ active, payload }) => {
                const part = payload?.[0]?.payload as Share | undefined;
                return active && part ? (
                  <div className="bg-popover rounded-md border px-3 py-2 text-xs shadow-lg">
                    {part.name}: <strong className="figures">{format(part.value)}</strong> ({percent(part.value / sum)})
                  </div>
                ) : null;
              }}
            />
            <Pie data={parts} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" paddingAngle={parts.length > 1 ? 1.5 : 0} stroke="none" isAnimationActive={false} rootTabIndex={-1}>
              {parts.map((p, i) => (
                <Cell key={p.key} fill={color(i)} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="figures text-lg leading-tight font-bold">{total.value}</span>
          <span className="text-muted-foreground text-xs">{total.label}</span>
        </div>
      </div>
      <ul className="grid min-w-40 flex-1 gap-2 text-sm">
        {parts.map((p, i) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: color(i) }} aria-hidden />
            <span className="min-w-0 truncate" title={p.name}>
              {p.name}
            </span>
            <span className="figures ml-auto pl-2 font-semibold">{format(p.value)}</span>
            <span className="text-muted-foreground figures w-11 text-right text-xs">{percent(p.value / sum, 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A ranking. The bar carries the size, the text the value. */
export function RankBars({ data, format, renderName }: { data: Share[]; format: (value: number) => string; renderName?: (share: Share) => ReactNode }) {
  const top = Math.max(1, ...data.map((d) => d.value));
  return (
    <ol className="grid gap-3">
      {data.map((d) => {
        const name = renderName ? renderName(d) : d.name;
        return (
          <li key={d.key} className="grid gap-1.5 text-sm">
            <div className="flex items-baseline gap-3">
              {d.link ? (
                <Link to={d.link} className="focus-ring min-w-0 truncate rounded-sm font-medium hover:underline">
                  {name}
                </Link>
              ) : (
                <span className="min-w-0 truncate font-medium">{name}</span>
              )}
              {d.detail && <span className="text-muted-foreground shrink-0 text-xs">{d.detail}</span>}
              <span className="figures ml-auto font-semibold">{format(d.value)}</span>
            </div>
            <div className="bg-secondary h-1.5 rounded-[2px]" aria-hidden>
              <div className={cn('h-full rounded-[2px]', d.value > 0 && 'min-w-0.5')} style={{ width: `${Math.max(0, (d.value / top) * 100)}%`, background: 'var(--chart-1)' }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
