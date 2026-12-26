import { Repeat } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { useDates } from '@/hooks/useAuth';
import { useGet, useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { INTERVALS, optionsOf, SUBSCRIPTION_STATUS } from '@/lib/labels';
import type { Plan, PlatformSubscription } from '@/lib/types';

export default function Subscriptions() {
  const list = useListState();
  const { date } = useDates();
  const [target, setTarget] = useState<PlatformSubscription | null>(null);
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<PlatformSubscription[]>('/admin/subscriptions', { ...list.pick('q', 'status', 'planId', 'sort'), page: list.page });
  const { data: plans } = useGet<{ plans: Plan[] }>('/admin/plans');
  const cancel = useSave((id: string) => api.post(`/admin/subscriptions/${id}/cancel`), { success: 'Subscription canceled', onSuccess: () => setTarget(null) });
  const columns: Column<PlatformSubscription>[] = [
    { key: 'org', header: 'Organization', cell: (s) => <Link to={`/admin/organizations/${s.orgId}`} className="focus-ring block max-w-56 truncate rounded-sm font-semibold hover:underline">{s.organization}</Link> },
    { key: 'plan', header: 'Plan', cell: (s) => <span className="whitespace-nowrap">{s.plan} <span className="text-muted-foreground">{INTERVALS[s.interval].toLowerCase()}</span></span>, hide: 'sm' },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge of={SUBSCRIPTION_STATUS} status={s.status} /> },
    { key: 'createdAt', header: 'Started', sort: 'createdAt', cell: (s) => <span className="whitespace-nowrap">{date(s.createdAt)}</span>, hide: 'lg' },
    { key: 'end', header: 'Renews', sort: 'currentPeriodEnd', cell: (s) => <span className="whitespace-nowrap">{s.status === 'canceled' ? `Ended ${date(s.canceledAt)}` : `${s.cancelAtPeriodEnd ? 'Ends ' : ''}${date(s.trialEndsAt && s.status === 'trialing' ? s.trialEndsAt : s.currentPeriodEnd)}`}</span>, hide: 'md' },
    { key: 'amount', header: 'Price', sort: 'amount', align: 'right', cell: (s) => <span className="font-semibold">{money(s.amount, 'USD')}</span> },
    { key: 'mrr', header: 'MRR', align: 'right', cell: (s) => money(s.mrr, 'USD'), hide: 'lg' },
    { key: 'act', header: '', align: 'right', cell: (s) => s.status !== 'canceled' && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setTarget(s)}>Cancel</Button> },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Platform subscriptions" description="What organizations subscribe to at Tessaly" />
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search subscriptions" placeholder="Organization" />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(SUBSCRIPTION_STATUS)} />
          <Picker size="sm" className="w-36" aria-label="Plan" value={list.get('planId')} onChange={(planId) => list.set({ planId })} all="All plans" options={(plans?.plans ?? []).map((p) => ({ value: p.id, label: p.name }))} />
          <ClearFilters list={list} keys={['q', 'status', 'planId']} />
        </div>
        <DataTable label="Platform subscriptions" columns={columns} rows={data?.data} meta={data?.meta} rowKey={(s) => s.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} list={list} defaultSort="-createdAt" empty={<EmptyState icon={Repeat} title="No subscriptions found" />} />
      </section>
      <ConfirmDialog open={target !== null} onOpenChange={() => setTarget(null)} title={`Cancel the plan of ${target?.organization}?`} description="It ends immediately, not at the end of the period, and nothing is paid back by itself." confirmLabel="Cancel now" pending={cancel.isPending} onConfirm={() => cancel.mutate(target!.id)} />
    </div>
  );
}
