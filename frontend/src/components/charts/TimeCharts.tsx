import type { ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { axisDay, axisMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Series } from './ChartPanel';

export type Row = object & { date: string };

const axis = { stroke: 'none', tick: { fill: 'var(--muted-foreground)', fontSize: 11.5 }, tickLine: false, axisLine: false } as const;
const grid = <CartesianGrid vertical={false} stroke="var(--chart-grid)" />;

interface TipProps {
  active?: boolean;
  payload?: readonly { dataKey?: unknown; payload?: object }[];
  series: Series[];
  title: (date: string) => string;
  format: (value: number) => string;
  extra?: (row: Row) => { label: string; value: string }[];
  line?: boolean;
}
/** Reads the hovered row itself, so that it also names values too small to see. */
export function Tip({ active, payload, series, title, format, extra, line }: TipProps) {
  const row = payload?.[0]?.payload as (Row & Record<string, unknown>) | undefined;
  if (!active || !row) return null;
  return (
    <div className="bg-popover text-popover-foreground min-w-36 rounded-md border px-3 py-2 text-xs shadow-lg">
      <p className="text-muted-foreground mb-1.5 font-medium">{title(row.date)}</p>
      <ul className="grid gap-1">
        {series
          .filter((s) => typeof row[s.key] === 'number')
          .map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className={cn('w-2.5 rounded-[2px]', line ? 'h-0.5' : 'h-2.5')} style={{ background: s.color }} />
              <span>{s.label}</span>
              <span className="figures ml-auto pl-3 font-semibold">{format(row[s.key] as number)}</span>
            </li>
          ))}
        {extra?.(row).map((e) => (
          <li key={e.label} className="text-muted-foreground flex">
            {e.label}
            <span className="figures ml-auto pl-3 font-semibold">{e.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface TimeChartProps {
  data: Row[];
  series: Series[];
  /** Whether a row is a day, a week or a month. */
  by: 'day' | 'week' | 'month';
  height?: number;
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  title: (date: string) => string;
  extra?: TipProps['extra'];
  /** The end of the scale, for shares that cannot pass it. */
  max?: number;
}
const useAnimated = () => !useMediaQuery('(prefers-reduced-motion: reduce)');
const xAxis = (by: TimeChartProps['by']): ReactNode => <XAxis dataKey="date" {...axis} tickFormatter={by === 'month' ? axisMonth : axisDay} minTickGap={24} tickMargin={8} height={26} />;

/** Round axis values that enclose the data. Counts and minor units of money never fall between two whole numbers. */
export function axisTicks(values: number[], max?: number): number[] {
  const share = max !== undefined;
  const high = max ?? Math.max(0, ...values);
  const low = share ? Math.min(high, ...values) : Math.min(0, ...values);
  const rough = (high - low) / 4 || (share ? 0.05 : 1);
  const size = 10 ** Math.floor(Math.log10(rough));
  const nice = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n >= rough * 0.999)!;
  const step = share ? nice : Math.max(1, Math.ceil(nice));
  // Counted from the fixed end, so that a share ends at exactly 100%.
  if (share) return Array.from({ length: Math.max(1, Math.ceil((high - low) / step - 1e-9)) + 1 }, (_, i) => high - i * step).reverse();
  const first = Math.floor(low / step);
  const last = Math.max(first + 1, Math.ceil(high / step));
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

/** Recharts can cut off labels when it measures them itself, so the width follows from the labels that will be shown. */
function yAxis({ data, series, format, axisFormat = format, max }: TimeChartProps, stacked?: boolean): ReactNode {
  const values = (data as (Row & Record<string, unknown>)[]).flatMap((row) => {
    const own = series.map((s) => row[s.key]).filter((v) => typeof v === 'number');
    if (!stacked) return own;
    const sum = (list: number[]) => list.reduce((total, v) => total + v, 0);
    return [sum(own.filter((v) => v > 0)), sum(own.filter((v) => v < 0))];
  });
  const ticks = axisTicks(values, max);
  const width = Math.max(...ticks.map((t) => axisFormat(t).length)) * 7 + 13;
  return <YAxis {...axis} width={width} ticks={ticks} interval={0} domain={[ticks[0]!, ticks.at(-1)!]} tickFormatter={axisFormat} />;
}
const MARGIN = { top: 6, right: 6, bottom: 0, left: 0 };

/** One measure over time, with a light field below the line. */
export function AreaTrend(props: TimeChartProps) {
  const { data, series, by, height = 240, format, title, extra } = props;
  const animated = useAnimated();
  return (
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 320, height }}>
      <AreaChart data={data} margin={MARGIN}>
        {grid}
        {xAxis(by)}
        {yAxis(props)}
        <Tooltip content={<Tip series={series} title={title} format={format} extra={extra} line />} cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }} />
        {series.map((s) => (
          <Area key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.09} dot={data.length === 1} activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={animated} animationDuration={500} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function LineTrend({ dashed, ...props }: TimeChartProps & { dashed?: string[] }) {
  const { data, series, by, height = 240, format, title, extra } = props;
  const animated = useAnimated();
  return (
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 320, height }}>
      <LineChart data={data} margin={MARGIN}>
        {grid}
        {xAxis(by)}
        {yAxis(props)}
        <Tooltip content={<Tip series={series} title={title} format={format} extra={extra} line />} cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }} />
        {series.map((s) => (
          <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} strokeDasharray={dashed?.includes(s.key) ? '5 4' : undefined} dot={false} activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={animated} animationDuration={500} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Bars side by side, or on top of each other. Stacked values below zero hang from the baseline. */
export function BarTrend({ stacked, ...props }: TimeChartProps & { stacked?: boolean }) {
  const { data, series, by, height = 240, format, title, extra } = props;
  const animated = useAnimated();
  return (
    <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 320, height }}>
      <BarChart data={data} margin={MARGIN} stackOffset="sign" barGap={2} barCategoryGap="24%">
        {grid}
        {xAxis(by)}
        {yAxis(props, stacked)}
        <Tooltip content={<Tip series={series} title={title} format={format} extra={extra} />} cursor={{ fill: 'var(--foreground)', fillOpacity: 0.05 }} />
        {stacked && <ReferenceLine y={0} stroke="var(--input)" />}
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} fill={s.color} stackId={stacked ? 'all' : undefined} stroke={stacked ? 'var(--card)' : undefined} strokeWidth={stacked ? 1 : 0} maxBarSize={22} radius={stacked ? 2 : [4, 4, 0, 0]} isAnimationActive={animated} animationDuration={450} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
