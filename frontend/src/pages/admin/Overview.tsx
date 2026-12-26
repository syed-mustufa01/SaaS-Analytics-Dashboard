import { CHART, ChartPanel } from '@/components/charts/ChartPanel';
import { RankBars } from '@/components/charts/Shares';
import { BarTrend } from '@/components/charts/TimeCharts';
import { AuditList } from '@/components/shared/AuditList';
import { Kpis } from '@/components/shared/Kpis';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { ErrorState } from '@/components/shared/States';
import { Skeleton } from '@/components/ui/skeleton';
import { AdminRange } from './AdminRange';
import { useGet } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { count, money, moneyRound, moneyShort, monthName, plural } from '@/lib/format';
import type { AdminOverview } from '@/lib/types';
import { Link } from 'react-router';

const usd = (v: number | null) => moneyRound(v, 'USD');
const figure = (value: number, change: number | null = null) => ({ value, previous: null, change });

export default function Overview() {
  const list = useListState();
  const { data, error, isPending, refetch } = useGet<AdminOverview>('/admin/overview', rangeOf(list));
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  const f = data?.figures;
  return (
    <div className="grid gap-5">
      <PageHeader title="Platform overview" description="All organizations that use Tessaly, and what they pay">
        <AdminRange list={list} />
      </PageHeader>
      <Kpis
        className="lg:grid-cols-4"
        loading={isPending}
        items={[
          { label: 'Platform MRR', hint: 'What organizations pay per month. Yearly plans count as a twelfth, trials as zero.', figure: f && figure(f.mrr), format: usd, plain: true },
          { label: 'Platform ARR', hint: 'Platform MRR times twelve.', figure: f && figure(f.arr), format: usd, plain: true },
          { label: 'Revenue', hint: 'Payments from organizations in the period, minus refunds.', figure: f && figure(f.revenue, f.revenueChange), format: usd },
          { label: 'Failed payments', hint: `Payments in the period that did not go through${f ? `, worth ${money(f.failedAmount, 'USD')}` : ''}.`, figure: f && figure(f.failedPayments), format: count, plain: true },
          { label: 'Organizations', hint: `All organizations${f ? `, ${f.suspended} of them suspended` : ''}.`, figure: f && figure(f.organizations), format: count, plain: true },
          { label: 'New organizations', hint: 'Registered in the period.', figure: f && figure(f.newOrganizations, f.newOrganizationsChange), format: count },
          { label: 'Users', hint: `All accounts${f ? `, ${f.newUsers} of them new in the period` : ''}.`, figure: f && figure(f.users), format: count, plain: true },
          { label: 'Active subscriptions', hint: f ? `${plural(f.trialing, 'trial')}, ${f.pastDue} past due and ${f.canceled} canceled are not included.` : 'Paying organizations.', figure: f && figure(f.activeSubscriptions), format: count, plain: true },
        ]}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartPanel title="Platform revenue" description="Last twelve months" loading={isPending} table={data && { rows: data.months, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'revenue', label: 'Revenue', format: (v: number) => money(v, 'USD') }] }}>
          <BarTrend data={data?.months ?? []} series={[{ key: 'revenue', label: 'Revenue', color: CHART[0] }]} by="month" format={(v) => money(v, 'USD')} axisFormat={(v) => moneyShort(v, 'USD')} title={monthName} />
        </ChartPanel>
        <ChartPanel title="New organizations" description="Last twelve months" loading={isPending} table={data && { rows: data.months, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'organizations', label: 'Organizations', format: count }] }}>
          <BarTrend data={data?.months ?? []} series={[{ key: 'organizations', label: 'New organizations', color: CHART[0] }]} by="month" format={count} title={monthName} />
        </ChartPanel>
        <Panel title="Plans" description="Paying organizations and their MRR">
          {data ? <RankBars data={data.byPlan.map((p) => ({ key: p.key, name: p.name, value: p.mrr, detail: plural(p.count, 'organization') }))} format={(v) => moneyRound(v, 'USD')} /> : <Skeleton className="h-40" />}
        </Panel>
        <Panel title="Latest activity" flush action={<Link to="/admin/audit-logs" className="text-primary focus-ring rounded-sm text-sm font-semibold hover:underline">See all</Link>}>
          <AuditList rows={data?.activity} loading={isPending} />
        </Panel>
      </div>
    </div>
  );
}
