import { BarTrend, AreaTrend, LineTrend } from '@/components/charts/TimeCharts';
import { CHART, ChartPanel, Legend } from '@/components/charts/ChartPanel';
import { Donut, RankBars } from '@/components/charts/Shares';
import { ActivityList } from '@/components/shared/ActivityList';
import { RangePicker } from '@/components/shared/Filters';
import { Kpis } from '@/components/shared/Kpis';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { useOrg, useSession } from '@/hooks/useAuth';
import { useGet } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { countryName } from '@/lib/countries';
import { ago, axisDay, count, formatDay, monthName, percent } from '@/lib/format';
import { TRANSACTION_STATUS } from '@/lib/labels';
import type { Overview as OverviewData } from '@/lib/types';
import { Link } from 'react-router';

const NET = [{ key: 'net', label: 'Net revenue', color: CHART[0] }];
const SALES = [{ key: 'gross', label: 'Sales', color: CHART[0] }];
const NEW = [{ key: 'customers', label: 'New customers', color: CHART[0] }];
const SUBS = [
  { key: 'started', label: 'Started', color: CHART[0] },
  { key: 'canceled', label: 'Canceled', color: CHART[1] },
];
const RETENTION = [{ key: 'retention', label: 'Retention', color: CHART[0] }];

export default function Overview() {
  const { user } = useSession();
  const { money, moneyRound, moneyShort, format, can } = useOrg();
  const list = useListState();
  const { data, error, isPending, refetch } = useGet<OverviewData>('/analytics/overview', rangeOf(list));
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;

  const f = data?.figures;
  const by = data?.range.granularity ?? 'day';
  const dayTitle = (day: string) => (by === 'month' ? monthName(day) : by === 'week' ? `Week from ${formatDay(day, format)}` : formatDay(day, format));
  const firstLabel = { day: 'Day', week: 'Week from', month: 'Month' }[by];
  const dayCell = (v: string) => (by === 'month' ? monthName(v) : formatDay(v, format));
  const quiet = (sum: number | undefined) => sum === 0 && 'Nothing in this period.';
  const total = (rows: object[] | undefined, key: string) => rows?.reduce((n: number, r) => n + ((r as Record<string, number>)[key] ?? 0), 0);

  return (
    <div className="grid gap-5">
      <PageHeader
        title={`Hello ${user.name.split(' ')[0]}`}
        description={data ? `${formatDay(data.range.from, format)} to ${formatDay(data.range.to, format)}, compared with ${axisDay(data.range.previousFrom)} to ${axisDay(data.range.previousTo)}` : 'Reading your figures'}
      >
        <RangePicker list={list} />
      </PageHeader>

      <Kpis
        className="lg:grid-cols-4 2xl:grid-cols-6"
        loading={isPending}
        items={[
          { label: 'Net revenue', hint: 'Payments received in the period, minus refunds paid out in it.', figure: f?.revenue, format: moneyRound },
          { label: 'Revenue growth', hint: 'Net revenue against the period before.', figure: f?.revenueGrowth, format: percent, plain: true },
          { label: 'MRR', hint: 'Monthly recurring revenue at the end of the period. Yearly plans count as a twelfth. Trials count as zero.', figure: f?.mrr, format: moneyRound },
          { label: 'ARR', hint: 'MRR times twelve.', figure: f?.arr, format: moneyRound },
          { label: 'Customers', hint: 'All customers that are not archived, at the end of the period.', figure: f?.customers, format: count },
          { label: 'New customers', hint: 'Customers who registered in the period.', figure: f?.newCustomers, format: count },
          { label: 'Active subscriptions', hint: 'Subscriptions that count towards MRR at the end of the period.', figure: f?.activeSubscriptions, format: count },
          { label: 'Churn rate', hint: 'Share of paying customers at the start of the period who no longer paid at its end.', figure: f?.churnRate, format: percent, lessIsBetter: true, points: true },
          { label: 'Revenue per customer', hint: 'MRR divided by paying customers (ARPU).', figure: f?.arpu, format: money },
          { label: 'Lifetime value', hint: 'Revenue per customer divided by the average monthly churn of up to twelve months. An estimate.', figure: f?.clv, format: moneyRound },
          { label: 'Total sales', hint: 'Orders paid in the period, before refunds. Subscriptions are not included.', figure: f?.sales, format: moneyRound },
          { label: 'Average order', hint: 'Total sales divided by paid orders.', figure: f?.averageOrder, format: money },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1.9fr_1fr]">
        <ChartPanel
          title="Revenue over time"
          description="Net of refunds, by the day the money moved"
          loading={isPending}
          height={280}
          empty={quiet(total(data?.revenue, 'gross'))}
          table={data && { rows: data.revenue, columns: [{ key: 'date', label: firstLabel, format: dayCell }, { key: 'gross', label: 'Gross', format: money }, { key: 'refunds', label: 'Refunds', format: money }, { key: 'net', label: 'Net', format: money }] }}
        >
          <AreaTrend data={data?.revenue ?? []} series={NET} by={by} height={280} format={money} axisFormat={moneyShort} title={dayTitle} extra={(r) => ('refunds' in r && r.refunds ? [{ label: 'Refunds', value: money(r.refunds as number) }] : [])} />
        </ChartPanel>
        <ChartPanel title="Revenue by plan" description="Subscription payments in the period" loading={isPending} height={280} empty={data && !data.revenueByPlan.some((p) => p.net > 0) && 'No subscription payments in this period.'}>
          {data && <Donut data={data.revenueByPlan.map((p) => ({ key: p.key, name: p.name, value: p.net }))} format={moneyRound} total={{ label: 'net', value: moneyShort(total(data.revenueByPlan, 'net')!) }} />}
        </ChartPanel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <ChartPanel
          title="Monthly sales"
          description="Last twelve months"
          loading={isPending}
          height={220}
          empty={quiet(total(data?.monthlySales, 'gross'))}
          table={data && { rows: data.monthlySales, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'orders', label: 'Orders', format: count }, { key: 'gross', label: 'Sales', format: money }] }}
        >
          <BarTrend data={data?.monthlySales ?? []} series={SALES} by="month" height={220} format={money} axisFormat={moneyShort} title={monthName} extra={(r) => [{ label: 'Paid orders', value: count((r as unknown as { orders: number }).orders) }]} />
        </ChartPanel>
        <ChartPanel
          title="Subscriptions"
          description="Started and canceled, last twelve months"
          loading={isPending}
          height={220}
          empty={quiet((total(data?.subscriptions, 'started') ?? 1) + (total(data?.subscriptions, 'active') ?? 1))}
          table={data && { rows: data.subscriptions, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'active', label: 'Active', format: count }, { key: 'started', label: 'Started', format: count }, { key: 'canceled', label: 'Canceled', format: count }] }}
        >
          <Legend series={SUBS} />
          <BarTrend data={data?.subscriptions ?? []} series={SUBS} by="month" height={192} format={count} title={monthName} extra={(r) => [{ label: 'Active at the end', value: count((r as unknown as { active: number }).active) }]} />
        </ChartPanel>
        <ChartPanel
          title="Customer retention"
          description="Share of paying customers kept in the month"
          loading={isPending}
          height={220}
          empty={data && !data.retention.some((r) => r.retention !== null) && 'Shown once customers have paid for a month.'}
          table={data && { rows: data.retention, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'atStart', label: 'At start', format: count }, { key: 'lost', label: 'Lost', format: count }, { key: 'retention', label: 'Retention', format: percent }] }}
        >
          <LineTrend data={data?.retention ?? []} series={RETENTION} by="month" height={220} format={percent} axisFormat={(v) => percent(v)} title={monthName} max={1} />
        </ChartPanel>
        <ChartPanel
          title="Customer acquisition"
          description="New customers in the period"
          loading={isPending}
          height={220}
          empty={quiet(total(data?.acquisition, 'customers'))}
          table={data && { rows: data.acquisition, columns: [{ key: 'date', label: firstLabel, format: dayCell }, { key: 'customers', label: 'New customers', format: count }] }}
        >
          <BarTrend data={data?.acquisition ?? []} series={NEW} by={by} height={220} format={count} title={dayTitle} />
        </ChartPanel>
        <Panel title="Sales by product" description="Paid orders in the period">
          {isPending ? <Skeleton className="h-52" /> : data?.salesByProduct.length ? <RankBars data={data.salesByProduct.slice(0, 6).map((p) => ({ key: p.key, name: p.name, value: p.amount, detail: `${count(p.quantity)} sold` }))} format={moneyRound} /> : <Nothing />}
        </Panel>
        <Panel title="Revenue by country" description="Net of refunds, in the period">
          {isPending ? <Skeleton className="h-52" /> : data?.revenueByCountry.length ? <RankBars data={data.revenueByCountry.slice(0, 6).map((c) => ({ key: c.key, name: countryName(c.key), value: c.net }))} format={moneyRound} /> : <Nothing />}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {can('transactions:read') && (
          <Panel title="Recent transactions" flush action={<More to="/app/transactions" />}>
            {isPending ? (
              <Skeleton className="m-5 mt-0 h-72" />
            ) : data?.recentTransactions?.length ? (
              <ul className="border-t">
                {data.recentTransactions.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 border-b px-5 py-2.5 text-sm last:border-0">
                    <div className="grid min-w-0 flex-1">
                      <Link to={`/app/transactions?transaction=${t.id}`} className="focus-ring w-fit max-w-full truncate rounded-sm font-medium hover:underline">
                        {t.customer}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {t.reference}, {t.type === 'refund' ? 'refund' : t.source === 'sale' ? 'order' : 'subscription'}, {ago(t.occurredAt)}
                      </span>
                    </div>
                    <span className="max-sm:hidden">
                      <StatusBadge of={TRANSACTION_STATUS} status={t.status} />
                    </span>
                    <span className="figures w-24 text-right font-semibold">
                      {t.type === 'refund' && '−'}
                      {money(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Nothing />
            )}
          </Panel>
        )}
        {can('customers:read') && (
          <Panel title="Recent customer activity" flush action={<More to="/app/customers" />}>
            {isPending ? <Skeleton className="m-5 mt-0 h-72" /> : data?.recentActivity?.length ? <ActivityList items={data.recentActivity} /> : <Nothing />}
          </Panel>
        )}
      </div>
    </div>
  );
}

const Nothing = () => <p className="text-muted-foreground px-5 py-8 text-center text-sm">Nothing in this period.</p>;
const More = ({ to }: { to: string }) => (
  <Link to={to} className="text-primary focus-ring rounded-sm text-sm font-semibold hover:underline">
    See all
  </Link>
);
