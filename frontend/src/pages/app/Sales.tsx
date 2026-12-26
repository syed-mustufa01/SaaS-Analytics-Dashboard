import { FileUp, Plus, ShoppingCart, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { CHART, ChartPanel, Legend } from '@/components/charts/ChartPanel';
import { Donut, RankBars } from '@/components/charts/Shares';
import { BarTrend } from '@/components/charts/TimeCharts';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { ExportButton } from '@/components/shared/ExportButton';
import { MoneyInput, Picker } from '@/components/shared/Field';
import { ClearFilters, RangePicker, SearchBox } from '@/components/shared/Filters';
import { Kpis } from '@/components/shared/Kpis';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useOrg } from '@/hooks/useAuth';
import { useGet, useRows } from '@/hooks/useData';
import { type ListState, useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { countryName, COUNTRY_OPTIONS } from '@/lib/countries';
import { count, formatDay, fromMinor, monthName, percent, toMinor } from '@/lib/format';
import { METHODS, optionsOf, SALE_STATUS } from '@/lib/labels';
import type { Sale, SalesAnalytics } from '@/lib/types';
import { ImportDialog } from './sales/ImportDialog';
import { SaleForm } from './sales/SaleForm';
import { SaleSheet } from './sales/SaleSheet';

const SERIES = [
  { key: 'net', label: 'Net', color: CHART[0] },
  { key: 'refunds', label: 'Refunded', color: CHART[1] },
];
const FILTERS = ['q', 'status', 'min', 'max'];

function AmountFilter({ list }: { list: ListState }) {
  const { org } = useOrg();
  const [min, setMin] = useState(fromMinor(Number(list.get('min')) || null));
  const [max, setMax] = useState(fromMinor(Number(list.get('max')) || null));
  const [open, setOpen] = useState(false);
  const active = list.get('min') || list.get('max');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="font-medium">
          <SlidersHorizontal className="text-muted-foreground" /> Amount{active && <span className="bg-primary size-1.5 rounded-[1px]" aria-label="set" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            list.set({ min: toMinor(min), max: toMinor(max) });
            setOpen(false);
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <MoneyInput currency={org.currency} aria-label="At least" placeholder="From" value={min} onChange={(e) => setMin(e.target.value)} />
            <MoneyInput currency={org.currency} aria-label="At most" placeholder="To" value={max} onChange={(e) => setMax(e.target.value)} />
          </div>
          <Button type="submit" size="sm">
            Apply
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export default function Sales() {
  const { money, moneyRound, moneyShort, date, format, can, has } = useOrg();
  const list = useListState();
  const [dialog, setDialog] = useState<'new' | 'import' | null>(null);
  const range = rangeOf(list);
  const advanced = has('advanced_filtering');
  const place = advanced ? list.pick('country', 'category') : {};
  const { data, error, isPending, refetch } = useGet<SalesAnalytics>('/analytics/sales', { ...range, ...place });
  const filter = { ...range, ...place, ...list.pick('q', 'status', ...(advanced ? ['min', 'max'] : [])) };
  const rows = useRows<Sale[]>('/sales', { ...filter, ...list.pick('sort'), page: list.page });
  const { data: categories } = useGet<string[]>('/products/categories', undefined, can('products:read') && advanced);
  const f = data?.figures;
  const by = data?.range.granularity ?? 'day';
  const title = (day: string) => (by === 'month' ? monthName(day) : by === 'week' ? `Week from ${formatDay(day, format)}` : formatDay(day, format));
  const selected = list.get('sale');

  const columns: Column<Sale>[] = [
    {
      key: 'number',
      header: 'Order',
      sort: 'number',
      cell: (s) => (
        <button type="button" onClick={() => list.set({ sale: s.id, page: list.page > 1 ? list.page : null })} className="focus-ring rounded-sm font-semibold hover:underline">
          {s.number}
        </button>
      ),
    },
    { key: 'customer', header: 'Customer', cell: (s) => <span className="block max-w-44 truncate">{s.customer}</span>, hide: 'sm' },
    { key: 'items', header: 'Items', cell: (s) => <span className="text-muted-foreground block max-w-60 truncate">{s.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.name}` : i.name)).join(', ')}</span>, hide: 'lg' },
    { key: 'country', header: 'Country', cell: (s) => countryName(s.country), hide: 'xl' },
    { key: 'method', header: 'Method', cell: (s) => METHODS[s.method], hide: 'xl' },
    { key: 'soldAt', header: 'Date', sort: 'soldAt', cell: (s) => <span className="whitespace-nowrap">{date(s.soldAt)}</span>, hide: 'md' },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge of={SALE_STATUS} status={s.status} /> },
    {
      key: 'total',
      header: 'Total',
      sort: 'total',
      align: 'right',
      cell: (s) => (
        <span className="grid leading-tight">
          <span className="font-semibold">{money(s.total)}</span>
          {s.refunded > 0 && <span className="text-muted-foreground text-xs">−{money(s.refunded)}</span>}
        </span>
      ),
    },
  ];

  return (
    <div className="grid gap-5">
      <PageHeader title="Sales" description="Orders for your one-time products. Subscriptions have a page of their own.">
        {advanced && (
          <>
            <Picker size="sm" className="w-40 max-sm:basis-[45%] max-sm:grow" aria-label="Country" value={list.get('country')} onChange={(country) => list.set({ country })} all="All countries" options={COUNTRY_OPTIONS} />
            {categories && <Picker size="sm" className="w-40 max-sm:basis-[45%] max-sm:grow" aria-label="Category" value={list.get('category')} onChange={(category) => list.set({ category })} all="All categories" options={categories.map((c) => ({ value: c, label: c }))} />}
          </>
        )}
        <RangePicker list={list} />
        {can('sales:write') && (
          <>
            <Button variant="outline" size="sm" onClick={() => setDialog('import')}>
              <FileUp /> Import
            </Button>
            <Button size="sm" onClick={() => setDialog('new')}>
              <Plus /> New order
            </Button>
          </>
        )}
      </PageHeader>

      {error && !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />
      ) : (
        <>
          <Kpis
            className="lg:grid-cols-4"
            loading={isPending}
            items={[
              { label: 'Gross sales', hint: 'The total of all orders in the period that were paid, before refunds.', figure: f?.gross, format: moneyRound },
              { label: 'Net sales', hint: 'Gross sales minus what was refunded on these orders, whenever the refund happened.', figure: f?.net, format: moneyRound },
              { label: 'Sales growth', hint: 'Gross sales against the period before.', figure: f?.growth, format: percent, plain: true },
              { label: 'Average order', hint: 'Gross sales divided by paid orders.', figure: f?.averageOrder, format: money },
              { label: 'Orders', hint: 'All orders in the period, whatever their status.', figure: f?.orders, format: count },
              { label: 'Completed', hint: 'Paid orders without a refund.', figure: f?.completed, format: count },
              { label: 'Refunded', hint: 'Orders that were refunded fully or in part.', figure: f?.refundedOrders, format: count, lessIsBetter: true },
              { label: 'Failed payments', hint: 'Orders whose payment did not go through.', figure: f?.failed, format: count, lessIsBetter: true },
            ]}
          />
          <div className="grid gap-5 xl:grid-cols-[1.9fr_1fr]">
            <ChartPanel
              title="Sales by date"
              description="By the day of the order"
              loading={isPending}
              empty={data && !data.series.some((s) => s.gross) && 'No paid orders in this period.'}
              table={data && { rows: data.series, columns: [{ key: 'date', label: { day: 'Day', week: 'Week from', month: 'Month' }[by], format: title }, { key: 'orders', label: 'Orders', format: count }, { key: 'gross', label: 'Gross', format: money }, { key: 'refunds', label: 'Refunded', format: money }, { key: 'net', label: 'Net', format: money }] }}
            >
              <Legend series={SERIES} />
              <BarTrend data={data?.series ?? []} series={SERIES} stacked by={by} height={230} format={money} axisFormat={moneyShort} title={title} extra={(r) => [{ label: 'Paid orders', value: count((r as unknown as { orders: number }).orders) }]} />
            </ChartPanel>
            <ChartPanel title="Sales by category" loading={isPending} empty={data && !data.byCategory.length && 'No paid orders in this period.'}>
              {data && <Donut data={data.byCategory.map((c) => ({ key: c.key, name: c.name, value: c.amount }))} format={moneyRound} total={{ label: 'sold', value: moneyShort(data.byCategory.reduce((n, c) => n + c.amount, 0)) }} />}
            </ChartPanel>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[
              { title: 'Best products', rows: data?.byProduct.map((p) => ({ key: p.key, name: p.name, value: p.amount, detail: `${count(p.quantity)} sold` })) },
              { title: 'Countries', rows: data?.byCountry.map((c) => ({ key: c.key, name: countryName(c.key), value: c.amount, detail: `${count(c.orders)} orders` })) },
              ...(can('customers:read') ? [{ title: 'Largest customers', rows: data?.byCustomer.map((c) => ({ key: c.key, name: c.name, value: c.amount, link: `/app/customers/${c.key}` })) }] : []),
            ].map((p) => (
              <Panel key={p.title} title={p.title}>
                {!p.rows ? <Skeleton className="h-52" /> : p.rows.length ? <RankBars data={p.rows.slice(0, 6)} format={moneyRound} /> : <p className="text-muted-foreground py-8 text-center text-sm">Nothing in this period.</p>}
              </Panel>
            ))}
          </div>
        </>
      )}

      <Panel title="Orders" flush action={<ExportButton path="/sales/export" query={filter} />}>
        <div className="flex flex-wrap items-center gap-2 px-5 pb-4">
          <SearchBox list={list} label="Search orders" placeholder="Order number or customer" />
          <Picker size="sm" className="w-40" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(SALE_STATUS)} />
          {advanced && <AmountFilter key={`${list.get('min')}-${list.get('max')}`} list={list} />}
          <ClearFilters list={list} keys={FILTERS} />
        </div>
        <DataTable
          label="Orders"
          columns={columns}
          rows={rows.data?.data}
          meta={rows.data?.meta}
          rowKey={(s) => s.id}
          loading={rows.isPending}
          stale={rows.isPlaceholderData}
          error={rows.error}
          onRetry={() => void rows.refetch()}
          list={list}
          defaultSort="-soldAt"
          onRow={(s) => list.set({ sale: s.id, page: list.page > 1 ? list.page : null })}
          empty={
            <EmptyState icon={ShoppingCart} title="No orders found" action={can('sales:write') && <Button onClick={() => setDialog('new')}>Record an order</Button>}>
              {FILTERS.some((k) => list.get(k)) ? 'Try other filters or a longer period.' : 'Record your first order, or import a CSV file.'}
            </EmptyState>
          }
        />
      </Panel>
      {dialog === 'new' && <SaleForm onClose={() => setDialog(null)} />}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
      {selected && <SaleSheet key={selected} id={selected} onClose={() => list.set({ sale: null, page: list.page > 1 ? list.page : null })} />}
    </div>
  );
}
