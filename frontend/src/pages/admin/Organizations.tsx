import { Building2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { useDates } from '@/hooks/useAuth';
import { useRows } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { countryName } from '@/lib/countries';
import { count } from '@/lib/format';
import { ACCESS_STATUS, optionsOf, SUBSCRIPTION_STATUS } from '@/lib/labels';
import type { AdminOrganization } from '@/lib/types';
import { ORG_EFFECT, StatusDialog } from './StatusDialog';

export default function Organizations() {
  const list = useListState();
  const { date } = useDates();
  const navigate = useNavigate();
  const [target, setTarget] = useState<AdminOrganization | null>(null);
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<AdminOrganization[]>('/admin/organizations', { ...list.pick('q', 'status', 'sort'), page: list.page });
  const columns: Column<AdminOrganization>[] = [
    {
      key: 'name',
      header: 'Organization',
      sort: 'name',
      cell: (o) => (
        <span className="grid max-w-60 leading-tight">
          <Link to={`/admin/organizations/${o.id}`} className="focus-ring w-fit max-w-full truncate rounded-sm font-semibold hover:underline">
            {o.name}
          </Link>
          <span className="text-muted-foreground truncate text-xs">{[o.industry, countryName(o.country)].filter(Boolean).join(', ')}</span>
        </span>
      ),
    },
    { key: 'plan', header: 'Plan', cell: (o) => (o.plan ? <span className="flex flex-wrap items-center gap-2">{o.plan} {o.subscriptionStatus && o.subscriptionStatus !== 'active' && <StatusBadge of={SUBSCRIPTION_STATUS} status={o.subscriptionStatus} />}</span> : 'None'), hide: 'sm' },
    { key: 'members', header: 'Members', align: 'right', cell: (o) => count(o.members), hide: 'md' },
    { key: 'createdAt', header: 'Registered', sort: 'createdAt', cell: (o) => <span className="whitespace-nowrap">{date(o.createdAt)}</span>, hide: 'md' },
    { key: 'status', header: 'Status', cell: (o) => <StatusBadge of={ACCESS_STATUS} status={o.status} /> },
    {
      key: 'act',
      header: '',
      align: 'right',
      cell: (o) => (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setTarget(o)}>
          {o.status === 'active' ? 'Suspend' : 'Reactivate'}
        </Button>
      ),
    },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Organizations" description="Their members and billing. The business data inside stays private to them." />
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search organizations" placeholder="Name" />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(ACCESS_STATUS)} />
          <ClearFilters list={list} keys={['q', 'status']} />
        </div>
        <DataTable label="Organizations" columns={columns} rows={data?.data} meta={data?.meta} rowKey={(o) => o.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} list={list} defaultSort="-createdAt" onRow={(o) => void navigate(`/admin/organizations/${o.id}`)} empty={<EmptyState icon={Building2} title="No organizations found" />} />
      </section>
      {target && <StatusDialog target={target} path="/admin/organizations" effect={ORG_EFFECT} onClose={() => setTarget(null)} />}
    </div>
  );
}
