import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CHART, ChartPanel } from '@/components/charts/ChartPanel';
import { CohortGrid } from '@/components/charts/CohortGrid';
import { RankBars } from '@/components/charts/Shares';
import { BarTrend, LineTrend } from '@/components/charts/TimeCharts';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { ExportButton } from '@/components/shared/ExportButton';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, RangePicker, SearchBox } from '@/components/shared/Filters';
import { Kpis } from '@/components/shared/Kpis';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { EmptyState, ErrorState, UpgradeState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOrg } from '@/hooks/useAuth';
import { useGet, useRows } from '@/hooks/useData';
import { type ListState, useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { countryName, COUNTRY_OPTIONS } from '@/lib/countries';
import { ago, count, formatDay, monthName, percent } from '@/lib/format';
import { CUSTOMER_STATUS, optionsOf } from '@/lib/labels';
import type { Customer, CustomerAnalytics, Product } from '@/lib/types';
import { CustomerForm } from './records/CustomerForm';

const FILTERS = ['q', 'status', 'country', 'planId', 'archived'];

function CustomerList({ list, onNew }: { list: ListState; onNew: () => void }) {
  const { money, date, can } = useOrg();
  const navigate = useNavigate();
  const filter = list.pick(...FILTERS);
  const rows = useRows<Customer[]>('/customers', { ...filter, ...list.pick('sort'), page: list.page });
  const { data: plans } = useRows<Product[]>('/products', { billing: 'recurring', pageSize: 100 }, can('products:read'));
  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'Customer',
      sort: 'name',
      cell: (c) => (
        <span className="grid max-w-56 leading-tight">
          <Link to={`/app/customers/${c.id}`} className="focus-ring w-fit max-w-full truncate rounded-sm font-semibold hover:underline">
            {c.name}
          </Link>
          <span className="text-muted-foreground truncate text-xs">{c.email}</span>
        </span>
      ),
    },
    { key: 'company', header: 'Company', cell: (c) => <span className="block max-w-44 truncate">{c.company || '–'}</span>, hide: 'xl' },
    { key: 'country', header: 'Country', cell: (c) => countryName(c.country), hide: 'lg' },
    { key: 'plan', header: 'Plan', cell: (c) => c.plan ?? '–', hide: 'md' },
    { key: 'status', header: 'Status', cell: (c) => <StatusBadge of={CUSTOMER_STATUS} status={c.status} /> },
    { key: 'registeredAt', header: 'Customer since', sort: 'registeredAt', cell: (c) => <span className="whitespace-nowrap">{date(c.registeredAt)}</span>, hide: 'lg' },
    { key: 'lastActivityAt', header: 'Last activity', sort: 'lastActivityAt', cell: (c) => <span className="text-muted-foreground whitespace-nowrap">{ago(c.lastActivityAt)}</span>, hide: 'xl' },
    { key: 'spent', header: 'Spent', sort: 'spent', align: 'right', cell: (c) => <span className="font-semibold">{money(c.spent)}</span>, hide: 'sm' },
  ];
  return (
    <Panel title="All customers" flush action={<ExportButton path="/customers/export" query={filter} />}>
      <div className="flex flex-wrap items-center gap-2 px-5 pb-4">
        <SearchBox list={list} label="Search customers" placeholder="Name, email or company" />
        <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(CUSTOMER_STATUS)} />
        <Picker size="sm" className="w-40" aria-label="Country" value={list.get('country')} onChange={(country) => list.set({ country })} all="All countries" options={COUNTRY_OPTIONS} />
        {plans && plans.data.length > 0 && <Picker size="sm" className="w-36" aria-label="Plan" value={list.get('planId')} onChange={(planId) => list.set({ planId })} all="All plans" options={plans.data.map((p) => ({ value: p.id, label: p.name }))} />}
        <Picker size="sm" className="w-32" aria-label="Archive" value={list.get('archived')} onChange={(archived) => list.set({ archived })} all="Current" options={[{ value: 'true', label: 'Archived' }]} />
        <ClearFilters list={list} keys={FILTERS} />
      </div>
      <DataTable
        label="Customers"
        columns={columns}
        rows={rows.data?.data}
        meta={rows.data?.meta}
        rowKey={(c) => c.id}
        loading={rows.isPending}
        stale={rows.isPlaceholderData}
        error={rows.error}
        onRetry={() => void rows.refetch()}
        list={list}
        defaultSort="-registeredAt"
        onRow={(c) => void navigate(`/app/customers/${c.id}`)}
        empty={
          <EmptyState icon={Users} title={list.get('q') || list.get('status') || list.get('country') ? 'No customers found' : 'No customers yet'} action={can('customers:write') && <Button onClick={onNew}>Add a customer</Button>}>
            {FILTERS.some((k) => list.get(k)) ? 'Try other filters.' : 'Add your first customer, or import orders on the Sales page.'}
          </EmptyState>
        }
      />
    </Panel>
  );
}

function CustomerInsights({ list }: { list: ListState }) {
  const { format } = useOrg();
  const { data, error, isPending, refetch } = useGet<CustomerAnalytics>('/analytics/customers', rangeOf(list));
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  const f = data?.figures;
  const by = data?.range.granularity ?? 'day';
  const title = (day: string) => (by === 'month' ? monthName(day) : by === 'week' ? `Week from ${formatDay(day, format)}` : formatDay(day, format));
  return (
    <div className="grid gap-5">
      <Kpis
        className="sm:grid-cols-4"
        loading={isPending}
        items={[
          { label: 'Customers', hint: 'All customers that are not archived, at the end of the period.', figure: f?.customers, format: count },
          { label: 'New', hint: 'Customers who registered in the period.', figure: f?.newCustomers, format: count },
          { label: 'Churn rate', hint: 'Share of paying customers at the start of the period who no longer paid at its end.', figure: f?.churnRate, format: percent, lessIsBetter: true, points: true },
          { label: 'Lost', hint: 'Paying customers at the start of the period who no longer paid at its end.', figure: f?.lost, format: count, lessIsBetter: true },
        ]}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartPanel
          title="Acquisition"
          description="New customers in the period"
          loading={isPending}
          empty={data && !data.acquisition.some((a) => a.customers) && 'No new customers in this period.'}
          table={data && { rows: data.acquisition, columns: [{ key: 'date', label: 'Date', format: title }, { key: 'customers', label: 'New customers', format: count }] }}
        >
          <BarTrend data={data?.acquisition ?? []} series={[{ key: 'customers', label: 'New customers', color: CHART[0] }]} by={by} format={count} title={title} />
        </ChartPanel>
        <ChartPanel
          title="Retention by month"
          description="Share of paying customers kept in the month"
          loading={isPending}
          empty={data && !data.retention.some((r) => r.retention !== null) && 'Shown once customers have paid for a month.'}
          table={data && { rows: data.retention, columns: [{ key: 'date', label: 'Month', format: monthName }, { key: 'atStart', label: 'At start', format: count }, { key: 'lost', label: 'Lost', format: count }, { key: 'retention', label: 'Retention', format: percent }] }}
        >
          <LineTrend data={data?.retention ?? []} series={[{ key: 'retention', label: 'Retention', color: CHART[0] }]} by="month" format={percent} axisFormat={(v) => percent(v)} title={monthName} max={1} />
        </ChartPanel>
      </div>
      <Panel title="Cohorts" description="Customers by the month of their first subscription payment, and the share still paying after 0 to 11 months">
        {isPending ? (
          <Skeleton className="h-72" />
        ) : data?.cohorts === null ? (
          <UpgradeState title="Cohorts are part of the Professional plan" />
        ) : data?.cohorts.length ? (
          <CohortGrid cohorts={data.cohorts} />
        ) : (
          <p className="text-muted-foreground py-8 text-center text-sm">Shown once customers have paid for a subscription.</p>
        )}
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="By status" description="As of now">
          {data ? <RankBars data={data.byStatus.map((s) => ({ key: s.key, name: CUSTOMER_STATUS[s.key].label, value: s.count, link: `/app/customers?status=${s.key}` }))} format={count} /> : <Skeleton className="h-40" />}
        </Panel>
        <Panel title="By country" description="As of now">
          {data ? <RankBars data={data.byCountry.map((c) => ({ key: c.key, name: countryName(c.key), value: c.count, link: `/app/customers?country=${c.key}` }))} format={count} /> : <Skeleton className="h-40" />}
        </Panel>
      </div>
    </div>
  );
}

export default function Customers() {
  const { can } = useOrg();
  const list = useListState();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const view = list.get('view') === 'insights' ? 'insights' : 'list';
  return (
    <Tabs value={view} onValueChange={(v) => list.set({ view: v === 'list' ? null : v })} className="grid gap-5">
      <PageHeader title="Customers" description="Who they are, what they bought and how long they stay">
        <TabsList aria-label="View" className="h-9">
          <TabsTrigger value="list" aria-controls={undefined} className="h-7">
            List
          </TabsTrigger>
          <TabsTrigger value="insights" aria-controls={undefined} className="h-7">
            Insights
          </TabsTrigger>
        </TabsList>
        {view === 'insights' && <RangePicker list={list} />}
        {can('customers:write') && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus /> New customer
          </Button>
        )}
      </PageHeader>
      <TabsContent value="list">
        <CustomerList list={list} onNew={() => setAdding(true)} />
      </TabsContent>
      <TabsContent value="insights">
        <CustomerInsights list={list} />
      </TabsContent>
      {adding && <CustomerForm onClose={() => setAdding(false)} onSaved={(c) => void navigate(`/app/customers/${c.id}`)} />}
    </Tabs>
  );
}
