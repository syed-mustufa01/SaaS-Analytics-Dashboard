import { ScrollText } from 'lucide-react';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/States';
import { useDates } from '@/hooks/useAuth';
import { useRows } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import type { AuditEntry } from '@/lib/types';

const AREAS = { auth: 'Sign-ins', user: 'Users', organization: 'Organizations', plan: 'Plans', platform: 'Platform', billing: 'Billing', team: 'Teams', customer: 'Customers', product: 'Products', sale: 'Orders', subscription: 'Subscriptions', export: 'Exports' };

export default function AuditLogs() {
  const list = useListState();
  const { dateTime } = useDates();
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<AuditEntry[]>('/admin/audit-logs', { ...list.pick('q', 'action'), page: list.page });
  const columns: Column<AuditEntry>[] = [
    { key: 'summary', header: 'What happened', cell: (a) => <span className="grid leading-tight"><span className="font-medium">{a.summary}</span><span className="text-muted-foreground text-xs">{a.organization ?? 'Platform'}<span className="md:hidden">, {a.actor}, {dateTime(a.createdAt)}</span></span></span> },
    { key: 'actor', header: 'Who', cell: (a) => <span className="whitespace-nowrap">{a.actor}</span>, hide: 'md' },
    { key: 'at', header: 'When', cell: (a) => <span className="text-muted-foreground whitespace-nowrap">{dateTime(a.createdAt)}</span>, hide: 'md' },
    { key: 'ip', header: 'Address', cell: (a) => <span className="text-muted-foreground">{a.ip || '–'}</span>, hide: 'lg' },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Audit log" description="Who changed what. Entries cannot be edited." />
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search the log" placeholder="Person or action" />
          <Picker size="sm" className="w-40" aria-label="Area" value={list.get('action')} onChange={(action) => list.set({ action })} all="All areas" options={Object.entries(AREAS).map(([value, label]) => ({ value, label }))} />
          <ClearFilters list={list} keys={['q', 'action']} />
        </div>
        <DataTable label="Audit log" columns={columns} rows={data?.data} meta={data?.meta} rowKey={(a) => a.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} list={list} empty={<EmptyState icon={ScrollText} title="Nothing found" />} />
      </section>
    </div>
  );
}
