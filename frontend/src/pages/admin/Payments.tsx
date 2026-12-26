import { Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useDates } from '@/hooks/useAuth';
import { useRows } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { money } from '@/lib/format';
import { TRANSACTION_STATUS } from '@/lib/labels';
import type { PlatformPayment } from '@/lib/types';

export default function Payments() {
  const list = useListState();
  const { dateTime } = useDates();
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<PlatformPayment[]>('/admin/payments', { ...list.pick('q', 'status'), page: list.page });
  const columns: Column<PlatformPayment>[] = [
    { key: 'org', header: 'Organization', cell: (p) => <Link to={`/admin/organizations/${p.orgId}`} className="focus-ring block max-w-56 truncate rounded-sm font-semibold hover:underline">{p.organization}</Link> },
    { key: 'invoice', header: 'Invoice', cell: (p) => p.invoice ?? '–', hide: 'md' },
    { key: 'at', header: 'Date', cell: (p) => <span className="whitespace-nowrap">{dateTime(p.occurredAt)}</span>, hide: 'sm' },
    { key: 'status', header: 'Status', cell: (p) => <span className="grid justify-items-start gap-0.5"><StatusBadge of={TRANSACTION_STATUS} status={p.status} />{p.failureReason && <span className="text-muted-foreground text-xs">{p.failureReason}</span>}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (p) => <span className="grid leading-tight"><span className="font-semibold">{money(p.amount, p.currency)}</span>{p.refunded > 0 && <span className="text-muted-foreground text-xs">−{money(p.refunded, p.currency)} refunded</span>}</span> },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Payments" description="Payments from organizations for their Tessaly plan" />
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search payments" placeholder="Organization" />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={[{ value: 'succeeded', label: 'Succeeded' }, { value: 'failed', label: 'Failed' }]} />
          <ClearFilters list={list} keys={['q', 'status']} />
        </div>
        <DataTable label="Payments" columns={columns} rows={data?.data} meta={data?.meta} rowKey={(p) => p.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} list={list} empty={<EmptyState icon={Wallet} title="No payments found" />} />
      </section>
    </div>
  );
}
