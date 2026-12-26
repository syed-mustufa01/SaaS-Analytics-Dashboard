import { useState } from 'react';
import { CHART, ChartPanel, Legend, ValueTable } from '@/components/charts/ChartPanel';
import { Donut, RankBars } from '@/components/charts/Shares';
import { AreaTrend, BarTrend, LineTrend, type Row } from '@/components/charts/TimeCharts';
import { RangePicker } from '@/components/shared/Filters';
import { Change } from '@/components/shared/Change';
import { Kpis } from '@/components/shared/Kpis';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { ErrorState, UpgradeState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOrg } from '@/hooks/useAuth';
import { useGet } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { count, formatDay, monthName, percent } from '@/lib/format';
import { TRANSACTION_STATUS } from '@/lib/labels';
import type { RevenueAnalytics } from '@/lib/types';

const MOVES = [
  { key: 'new', label: 'New', color: CHART[0] },
  { key: 'expansion', label: 'Expansion', color: CHART[2] },
  { key: 'reactivation', label: 'Reactivation', color: CHART[5] },
  { key: 'contraction', label: 'Contraction', color: CHART[3] },
  { key: 'churn', label: 'Churned', color: CHART[1] },
];
const MRR = [{ key: 'mrr', label: 'MRR', color: CHART[0] }];
const YEARS = [
  { key: 'current', label: 'Last 12 months', color: CHART[0] },
  { key: 'previous', label: '12 months before', color: 'var(--chart-rest)' },
];
const FORECAST = [
  { key: 'net', label: 'Net revenue', color: CHART[0] },
  { key: 'value', label: 'Estimate', color: CHART[0] },
  { key: 'low', label: 'Low', color: 'var(--chart-rest)' },
  { key: 'high', label: 'High', color: 'var(--chart-rest)' },
];
const SIZES = { month: 'Month', quarter: 'Quarter', year: 'Year' } as const;
const periodName = (p: string) => (p.includes('Q') ? p.replace('-', ' ') : p.length === 4 ? p : monthName(`${p}-01`));

/** Past months and the estimate in one line of rows. The last real month also starts the estimate, so that the lines meet. */
function forecastRows(data: RevenueAnalytics): Row[] {
  const first = data.forecast[0]?.date ?? '';
  const past = data.history.filter((h) => h.date < first);
  return [...past.map((h, i) => ({ date: h.date, net: h.net, ...(i === past.length - 1 ? { value: h.net, low: h.net, high: h.net } : {}) })), ...data.forecast];
}

export default function Revenue() {
  const { money, moneyRound, moneyShort, format, has, can } = useOrg();
  const list = useListState();
  const [size, setSize] = useState<keyof typeof SIZES>('month');
  const { data, error, isPending, refetch } = useGet<RevenueAnalytics>('/analytics/revenue', rangeOf(list), has('advanced_analytics'));
  const f = data?.figures;
  const header = (
    <PageHeader title="Revenue" description={data ? `${formatDay(data.range.from, format)} to ${formatDay(data.range.to, format)}. Refunds count on the day they are paid out.` : 'Recurring revenue, refunds and history'}>
      {has('advanced_analytics') && <RangePicker list={list} />}
    </PageHeader>
  );
  if (!has('advanced_analytics') || (error && !data)) {
    return (
      <div className="grid gap-5">
        {header}
        {has('advanced_analytics') ? <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" /> : <UpgradeState title="Revenue analytics are part of the Professional plan" className="bg-card rounded-lg border" />}
      </div>
    );
  }
  const moves = data && [...MOVES.filter((m) => m.key !== 'reactivation' || data.movement.reactivation).map((m) => ({ ...m, value: data.movement[m.key as 'new'] }))];
  const shownMoves = MOVES.filter((m) => data?.mrrSeries.some((r) => r[m.key as 'new'] !== 0));

  return (
    <div className="grid gap-5">
      {header}
      <Kpis
        className="lg:grid-cols-4"
        loading={isPending}
        items={[
          { label: 'MRR', hint: 'Monthly recurring revenue at the end of the period. Yearly plans count as a twelfth.', figure: f?.mrr, format: moneyRound },
          { label: 'ARR', hint: 'MRR times twelve.', figure: f?.arr, format: moneyRound },
          { label: 'Net revenue', hint: 'Payments received minus refunds paid out.', figure: f?.net, format: moneyRound },
          { label: 'Revenue growth', hint: 'Net revenue against the period before.', figure: f?.growth, format: percent, plain: true },
          { label: 'Gross revenue', hint: 'All payments received in the period.', figure: f?.gross, format: moneyRound },
          { label: 'Refunds', hint: `Money paid back in the period${data ? `, in ${count(data.refundCount)} refunds` : ''}.`, figure: f?.refunds, format: moneyRound, lessIsBetter: true },
          { label: 'Refund rate', hint: 'Refunds as a share of gross revenue.', figure: f?.refundRate, format: percent, lessIsBetter: true, points: true },
          { label: 'Net new MRR', hint: 'New, expansion and reactivated MRR minus contraction and churn.', figure: data && { value: data.movement.net, previous: null, change: null }, format: moneyRound, plain: true },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1.9fr_1fr]">
        <ChartPanel
          title="What moved MRR"
          description="By month, last twelve months"
          loading={isPending}
          height={280}
          empty={data && !shownMoves.length && 'No subscription has started yet.'}
          table={data && { rows: data.mrrSeries, columns: [{ key: 'date', label: 'Month', format: monthName }, ...MOVES.map((m) => ({ key: m.key, label: m.label, format: money })), { key: 'net', label: 'Net new', format: money }, { key: 'mrr', label: 'MRR', format: money }] }}
        >
          <Legend series={shownMoves} />
          <BarTrend data={data?.mrrSeries ?? []} series={shownMoves} stacked by="month" height={252} format={money} axisFormat={moneyShort} title={monthName} extra={(r) => [{ label: 'Net new', value: money((r as unknown as { net: number }).net) }]} />
        </ChartPanel>
        <Panel title="This period" description="Changes of recurring revenue">
          {!moves ? (
            <Skeleton className="h-60" />
          ) : (
            <dl className="text-sm">
              {moves.map((m) => (
                <div key={m.key} className="flex items-center gap-2.5 border-b py-3">
                  <span className="size-2.5 rounded-[2px]" style={{ background: m.color }} aria-hidden />
                  <dt>{m.label} MRR</dt>
                  <dd className="figures ml-auto font-semibold">
                    {m.value < 0 ? '−' : m.value > 0 ? '+' : ''}
                    {money(Math.abs(m.value))}
                  </dd>
                </div>
              ))}
              <div className="flex items-center gap-2.5 pt-3.5 text-base font-bold">
                <dt>Net new MRR</dt>
                <dd className="figures ml-auto">
                  {data.movement.net < 0 ? '−' : '+'}
                  {money(Math.abs(data.movement.net))}
                </dd>
              </div>
            </dl>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartPanel
          title="Monthly recurring revenue"
          description="At the end of each month"
          loading={isPending}
          table={data && { rows: data.mrrSeries, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'mrr', label: 'MRR', format: money }] }}
        >
          <AreaTrend data={data?.mrrSeries ?? []} series={MRR} by="month" format={money} axisFormat={moneyShort} title={monthName} />
        </ChartPanel>
        <ChartPanel
          title="Year against year"
          description="Net revenue by month"
          loading={isPending}
          table={data && { rows: data.yearOverYear, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'current', label: 'This year', format: money }, { key: 'previous', label: 'A year before', format: money }] }}
        >
          <Legend series={YEARS} line />
          <LineTrend data={data?.yearOverYear ?? []} series={YEARS} dashed={['previous']} by="month" height={212} format={money} axisFormat={moneyShort} title={monthName} />
        </ChartPanel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <ChartPanel
          title="Forecast"
          description="An estimate from the trend of the last twelve full months. It is not a promise."
          loading={isPending}
          height={260}
          empty={data && !data.forecast.length && 'A forecast needs at least four full months with revenue.'}
          table={data ? { rows: data.forecast, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'low', label: 'Low', format: money }, { key: 'value', label: 'Estimate', format: money }, { key: 'high', label: 'High', format: money }] } : undefined}
        >
          {data && (
            <>
              <Legend series={[{ key: 'a', label: 'Net revenue', color: CHART[0] }, { key: 'b', label: 'Estimate (dashed), with its likely range in gray', color: 'var(--chart-rest)' }]} line />
              <LineTrend data={forecastRows(data)} series={FORECAST} dashed={['value', 'low', 'high']} by="month" height={232} format={money} axisFormat={moneyShort} title={monthName} />
            </>
          )}
        </ChartPanel>
        <Panel
          title="History"
          action={
            <Tabs value={size} onValueChange={(v) => setSize(v as keyof typeof SIZES)}>
              <TabsList className="h-9" aria-label="Group by">
                {Object.entries(SIZES).map(([k, label]) => (
                  <TabsTrigger key={k} value={k} aria-controls={undefined} className="h-7 px-2.5 text-xs">
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          }
        >
          {!data ? (
            <Skeleton className="h-64" />
          ) : (
            <ValueTable
              label={`Revenue by ${size}`}
              className="max-h-72"
              table={{
                rows: [...data.periods[size]].reverse(),
                columns: [
                  { key: 'period', label: SIZES[size], format: periodName },
                  { key: 'net', label: 'Net', format: moneyRound },
                  { key: 'growth', label: 'Growth', format: (v: number | null) => (v === null ? '–' : <Change value={v} />) },
                  { key: 'mrr', label: 'MRR', format: moneyRound },
                ],
              }}
            />
          )}
        </Panel>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="MRR by plan" description="As of now">
          {!data ? <Skeleton className="h-52" /> : data.byPlan.some((p) => p.mrr) ? <Donut data={data.byPlan.map((p) => ({ key: p.key, name: p.name, value: p.mrr })).sort((a, b) => b.value - a.value)} format={moneyRound} total={{ label: 'MRR', value: moneyShort(data.byPlan.reduce((n, p) => n + p.mrr, 0)) }} /> : <Nothing />}
        </Panel>
        <Panel title="Revenue by customer" description="Net, in the period">
          {!data ? <Skeleton className="h-52" /> : data.byCustomer.length ? <RankBars data={data.byCustomer.slice(0, 6).map((c) => ({ key: c.key, name: c.name, value: c.net, link: can('customers:read') ? `/app/customers/${c.key}` : undefined }))} format={moneyRound} /> : <Nothing />}
        </Panel>
        <Panel title="Payments" description="All charges in the period" className="md:max-xl:col-span-2">
          {!data ? (
            <Skeleton className="h-52" />
          ) : (
            <div className="grid gap-5 text-sm">
              <ul>
                {data.byStatus.map((s) => (
                  <li key={s.status} className="flex items-center gap-3 border-b py-2.5">
                    <StatusBadge of={TRANSACTION_STATUS} status={s.status} />
                    <span className="text-muted-foreground figures">{count(s.count)}</span>
                    <span className="figures ml-auto font-semibold">{money(s.amount)}</span>
                  </li>
                ))}
              </ul>
              <ul>
                {data.bySource.map((s) => (
                  <li key={s.key} className="flex items-center gap-3 border-b py-2.5 last:border-0">
                    <span>{s.key === 'sale' ? 'Net from orders' : 'Net from subscriptions'}</span>
                    <span className="figures ml-auto font-semibold">{money(s.net)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
const Nothing = () => <p className="text-muted-foreground py-8 text-center text-sm">Nothing in this period.</p>;
