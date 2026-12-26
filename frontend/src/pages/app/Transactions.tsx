import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { DetailSheet, Facts } from '@/components/shared/Details';
import { ExportButton } from '@/components/shared/ExportButton';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, RangePicker, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useOrg } from '@/hooks/useAuth';
import { useRecord, useRows } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { countryName } from '@/lib/countries';
import { METHODS, optionsOf, TRANSACTION_STATUS } from '@/lib/labels';
import type { TransactionDetails, TransactionRow } from '@/lib/types';
import { cn } from '@/lib/utils';

const FILTERS = ['q', 'type', 'status', 'source', 'range', 'from', 'to'];
const kind = (t: Pick<TransactionRow, 'type' | 'source'>) => `${t.source === 'sale' ? 'Order' : 'Subscription'} ${t.type === 'refund' ? 'refund' : 'payment'}`;

function TransactionSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { money, dateTime, can } = useOrg();
  const { data: t, error, isPending } = useRecord<TransactionDetails>(`/transactions/${id}`);
  const link = 'text-primary hover:underline';
  return (
    <DetailSheet open onClose={onClose} title={t?.reference ?? 'Transaction'} description={t && dateTime(t.occurredAt)} loading={isPending} error={error}>
      {t && (
        <div className="grid gap-6">
          <div className="flex items-end justify-between gap-4">
            <p className="figures text-3xl font-bold tracking-tight">
              {t.type === 'refund' && '−'}
              {money(t.amount)}
            </p>
            <StatusBadge of={TRANSACTION_STATUS} status={t.status} />
          </div>
          <Facts
            items={[
              ['Kind', kind(t)],
              ['Customer', t.customer && (can('customers:read') ? <Link key="c" to={`/app/customers/${t.customer.id}`} className={link}>{t.customer.name}</Link> : t.customer.name)],
              ['Order', t.sale && (can('sales:read') ? <Link key="s" to={`/app/sales?sale=${t.sale.id}`} className={link}>{t.sale.number}</Link> : t.sale.number)],
              ['Plan', t.plan],
              ['Payment method', METHODS[t.method]],
              [t.type === 'refund' ? 'Reason' : 'Reason for the failure', t.failureReason],
              ['Country', countryName(t.country)],
              ['Recorded', dateTime(t.recordedAt)],
            ]}
          />
        </div>
      )}
    </DetailSheet>
  );
}

export default function Transactions() {
  const { money, dateTime } = useOrg();
  const list = useListState();
  const filter = { ...list.pick('q', 'type', 'status', 'source'), ...(list.get('range') ? rangeOf(list) : { allTime: true }) };
  const rows = useRows<TransactionRow[]>('/transactions', { ...filter, ...list.pick('sort'), page: list.page });
  const page = list.page > 1 ? list.page : null;
  const selected = list.get('transaction');
  const columns: Column<TransactionRow>[] = [
    {
      key: 'reference',
      header: 'Transaction',
      cell: (t) => {
        const Icon = t.type === 'refund' ? ArrowUpRight : ArrowDownLeft;
        return (
          <span className="flex items-center gap-3">
            <Icon className={cn('size-4 shrink-0', t.type === 'refund' ? 'text-warning' : 'text-muted-foreground')} aria-hidden />
            <span className="grid leading-tight">
              <button type="button" onClick={() => list.set({ transaction: t.id, page })} className="focus-ring w-fit rounded-sm font-semibold hover:underline">
                {t.reference}
              </button>
              <span className="text-muted-foreground text-xs">{kind(t)}</span>
            </span>
          </span>
        );
      },
    },
    { key: 'customer', header: 'Customer', cell: (t) => <span className="block max-w-48 truncate">{t.customer}</span>, hide: 'sm' },
    { key: 'method', header: 'Method', cell: (t) => METHODS[t.method], hide: 'lg' },
    { key: 'occurredAt', header: 'Date', sort: 'occurredAt', cell: (t) => <span className="whitespace-nowrap">{dateTime(t.occurredAt)}</span>, hide: 'md' },
    { key: 'status', header: 'Status', cell: (t) => <StatusBadge of={TRANSACTION_STATUS} status={t.status} /> },
    { key: 'amount', header: 'Amount', sort: 'amount', align: 'right', cell: (t) => <span className="font-semibold whitespace-nowrap">{t.type === 'refund' && '−'}{money(t.amount)}</span> },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Transactions" description="Every payment and refund. All revenue figures are added up from this list.">
        <RangePicker list={list} allTime />
        <ExportButton path="/transactions/export" query={filter} />
      </PageHeader>
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search transactions" placeholder="Reference or customer" />
          <Picker size="sm" className="w-36" aria-label="Kind" value={list.get('type')} onChange={(type) => list.set({ type })} all="All kinds" options={[{ value: 'charge', label: 'Payments' }, { value: 'refund', label: 'Refunds' }]} />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(TRANSACTION_STATUS)} />
          <Picker size="sm" className="w-40" aria-label="Source" value={list.get('source')} onChange={(source) => list.set({ source })} all="All sources" options={[{ value: 'sale', label: 'Orders' }, { value: 'subscription', label: 'Subscriptions' }]} />
          <ClearFilters list={list} keys={FILTERS} />
        </div>
        <DataTable
          label="Transactions"
          columns={columns}
          rows={rows.data?.data}
          meta={rows.data?.meta}
          rowKey={(t) => t.id}
          loading={rows.isPending}
          stale={rows.isPlaceholderData}
          error={rows.error}
          onRetry={() => void rows.refetch()}
          list={list}
          defaultSort="-occurredAt"
          onRow={(t) => list.set({ transaction: t.id, page })}
          empty={
            <EmptyState icon={Wallet} title="No transactions found">
              {FILTERS.some((k) => list.get(k)) ? 'Try other filters or a longer period.' : 'They appear with your first order or subscription payment.'}
            </EmptyState>
          }
        />
      </section>
      {selected && <TransactionSheet key={selected} id={selected} onClose={() => list.set({ transaction: null, page })} />}
    </div>
  );
}
