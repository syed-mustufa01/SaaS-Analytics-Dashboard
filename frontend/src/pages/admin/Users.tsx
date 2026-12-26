import { UsersRound } from 'lucide-react';
import { useState } from 'react';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDates, useSession } from '@/hooks/useAuth';
import { useRows } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { ago } from '@/lib/format';
import { ACCESS_STATUS, optionsOf } from '@/lib/labels';
import type { AdminUser } from '@/lib/types';
import { StatusDialog, USER_EFFECT } from './StatusDialog';

export default function Users() {
  const list = useListState();
  const { date } = useDates();
  const { user } = useSession();
  const [target, setTarget] = useState<AdminUser | null>(null);
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<AdminUser[]>('/admin/users', { ...list.pick('q', 'status', 'sort'), page: list.page });
  const columns: Column<AdminUser>[] = [
    { key: 'name', header: 'User', sort: 'name', cell: (u) => <span className="grid max-w-64 leading-tight"><span className="truncate font-semibold">{u.name}</span><span className="text-muted-foreground truncate text-xs">{u.email}</span></span> },
    { key: 'orgs', header: 'Organizations', cell: (u) => <span className="grid leading-tight">{u.isSuperAdmin && <Badge variant="accent">Super admin</Badge>}{u.organizations.map((o) => <span key={o.id}>{o.name} <span className="text-muted-foreground text-xs">{o.role}</span></span>)}</span>, hide: 'md' },
    { key: 'createdAt', header: 'Registered', sort: 'createdAt', cell: (u) => <span className="whitespace-nowrap">{date(u.createdAt)}</span>, hide: 'lg' },
    { key: 'lastLoginAt', header: 'Last login', sort: 'lastLoginAt', cell: (u) => <span className="text-muted-foreground whitespace-nowrap">{u.lastLoginAt ? ago(u.lastLoginAt) : 'Never'}</span>, hide: 'sm' },
    { key: 'status', header: 'Status', cell: (u) => <span className="flex flex-wrap gap-1"><StatusBadge of={ACCESS_STATUS} status={u.status} />{!u.verified && <Badge variant="neutral">Not confirmed</Badge>}</span> },
    {
      key: 'act',
      header: '',
      align: 'right',
      cell: (u) =>
        u.id !== user.id && (
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setTarget(u)}>
            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
          </Button>
        ),
    },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Users" description="Every account on the platform" />
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search users" placeholder="Name or email" />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(ACCESS_STATUS)} />
          <ClearFilters list={list} keys={['q', 'status']} />
        </div>
        <DataTable label="Users" columns={columns} rows={data?.data} meta={data?.meta} rowKey={(u) => u.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} list={list} defaultSort="-createdAt" empty={<EmptyState icon={UsersRound} title="No users found" />} />
      </section>
      {target && <StatusDialog target={target} path="/admin/users" effect={USER_EFFECT} onClose={() => setTarget(null)} />}
    </div>
  );
}
