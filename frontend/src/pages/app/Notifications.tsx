import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useUnread } from '@/components/layout/NotificationsMenu';
import { Pagination } from '@/components/shared/DataTable';
import { Picker } from '@/components/shared/Field';
import { NOTICE_ICONS } from '@/components/shared/notices';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDates } from '@/hooks/useAuth';
import { useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { api } from '@/lib/api';
import { count, plural } from '@/lib/format';
import type { Notice } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function Notifications() {
  const { dateTime } = useDates();
  const admin = useLocation().pathname.startsWith('/admin');
  const list = useListState();
  const { data: summary } = useUnread();
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<Notice[]>('/notifications', { ...list.pick('filter', 'type'), page: list.page });
  const mark = useSave(({ id, read }: { id: string; read: boolean }) => api.patch(`/notifications/${id}`, { read }));
  const readAll = useSave(() => api.post('/notifications/read-all'), { success: 'Everything is marked as read' });
  const unread = summary?.unread ?? 0;
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5">
      <PageHeader title="Notifications" description={unread ? `${plural(unread, 'unread message')}` : 'You have read everything'}>
        {!admin && (
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/settings?tab=notifications">Choose what you get</Link>
          </Button>
        )}
        <Button size="sm" disabled={!unread} loading={readAll.isPending} onClick={() => readAll.mutate()}>
          <CheckCheck /> Mark all as read
        </Button>
      </PageHeader>
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <Tabs value={list.get('filter') || 'all'} onValueChange={(v) => list.set({ filter: v === 'all' ? null : v })}>
            <TabsList className="h-9" aria-label="Show">
              <TabsTrigger value="all" aria-controls={undefined} className="h-7">
                All
              </TabsTrigger>
              <TabsTrigger value="unread" aria-controls={undefined} className="h-7">
                Unread {unread > 0 && <span className="figures ml-1.5">{count(unread)}</span>}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Picker size="sm" className="w-56" aria-label="Kind" value={list.get('type')} onChange={(type) => list.set({ type })} all="All kinds" options={(summary?.types ?? []).map((t) => ({ value: t.key, label: t.label }))} />
        </div>
        {error && !data ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isPending ? (
          <div className="grid gap-3 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : data?.data.length ? (
          <>
            <ul className={cn('transition-opacity', isPlaceholderData && 'opacity-55')}>
              {data.data.map((n) => {
                const Icon = NOTICE_ICONS[n.type] ?? Bell;
                return (
                  <li key={n.id} className="flex items-start gap-3.5 border-b px-5 py-3.5 text-sm last:border-0">
                    <Icon className={cn('mt-0.5 size-4.5 shrink-0', n.read ? 'text-muted-foreground' : 'text-primary')} aria-hidden />
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      {n.link ? (
                        <Link to={n.link} onClick={() => !n.read && mark.mutate({ id: n.id, read: true })} className={cn('focus-ring w-fit rounded-sm hover:underline', !n.read && 'font-semibold')}>
                          {n.title}
                        </Link>
                      ) : (
                        <span className={cn(!n.read && 'font-semibold')}>{n.title}</span>
                      )}
                      <span className="text-muted-foreground break-words">{n.body}</span>
                      <span className="text-muted-foreground text-xs">{dateTime(n.createdAt)}</span>
                    </div>
                    <Button variant="ghost" size="sm" className="text-muted-foreground h-8 px-2 text-xs" onClick={() => mark.mutate({ id: n.id, read: !n.read })}>
                      {n.read ? 'Mark unread' : 'Mark read'}
                    </Button>
                  </li>
                );
              })}
            </ul>
            <Pagination meta={data.meta} onPage={(page) => list.set({ page: page === 1 ? null : page })} />
          </>
        ) : (
          <EmptyState icon={BellOff} title="Nothing here">
            {list.get('filter') || list.get('type') ? 'No notification matches these filters.' : 'New customers, payments and milestones will show up here.'}
          </EmptyState>
        )}
      </section>
    </div>
  );
}
