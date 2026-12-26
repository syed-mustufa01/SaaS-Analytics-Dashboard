import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { NOTICE_ICONS } from '@/components/shared/notices';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useRows, useSave } from '@/hooks/useData';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { ago, count } from '@/lib/format';
import type { Notice } from '@/lib/types';
import { cn } from '@/lib/utils';

export const useUnread = () =>
  useQuery({ queryKey: ['/notifications/summary', null], queryFn: () => api.get<{ unread: number; types: { key: string; label: string }[] }>('/notifications/summary'), refetchInterval: 60_000 });

export function NotificationsMenu({ all }: { all: string }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { data: summary } = useUnread();
  const { data, isPending } = useRows<Notice[]>('/notifications', { pageSize: 6 }, open);
  const read = useSave((id: string) => api.patch(`/notifications/${id}`, { read: true }));
  const readAll = useSave(() => api.post('/notifications/read-all'));
  const unread = summary?.unread ?? 0;
  const openNotice = (n: Notice) => {
    if (!n.read) read.mutate(n.id);
    setOpen(false);
    void navigate(n.link || all);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell />
          {unread > 0 && <span className="bg-primary text-primary-foreground figures absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded px-1 text-[0.65rem] leading-none font-bold">{unread > 99 ? '99+' : unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(23rem,calc(100vw-1.5rem))] p-0">
        <div className="flex h-12 items-center justify-between border-b px-4">
          <h2 className="text-sm font-semibold">Notifications</h2>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="text-muted-foreground -mr-2 h-8 px-2 text-xs" loading={readAll.isPending} onClick={() => readAll.mutate()}>
              <CheckCheck /> Mark {count(unread)} as read
            </Button>
          )}
        </div>
        {isPending ? (
          <div className="grid gap-3 p-4">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : data?.data.length ? (
          <ul className="max-h-96 overflow-y-auto">
            {data.data.map((n) => {
              const Icon = NOTICE_ICONS[n.type] ?? Bell;
              return (
                <li key={n.id} className="border-b last:border-0">
                  <button type="button" onClick={() => openNotice(n)} className="hover:bg-muted focus-visible:bg-muted flex w-full gap-3 px-4 py-3 text-left outline-none">
                    <Icon className={cn('mt-0.5 size-4 shrink-0', n.read ? 'text-muted-foreground' : 'text-primary')} aria-hidden />
                    <span className="grid min-w-0 flex-1 gap-0.5 text-sm">
                      <span className={cn(!n.read && 'font-semibold')}>{n.title}</span>
                      <span className="text-muted-foreground line-clamp-2 text-xs">{n.body}</span>
                    </span>
                    <span className="text-muted-foreground shrink-0 text-xs">{ago(n.createdAt)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground px-4 py-10 text-center text-sm">Nothing here yet.</p>
        )}
        <Link to={all} onClick={() => setOpen(false)} className="text-primary hover:bg-muted focus-visible:bg-muted block border-t py-3 text-center text-sm font-semibold outline-none">
          See all notifications
        </Link>
      </PopoverContent>
    </Popover>
  );
}
