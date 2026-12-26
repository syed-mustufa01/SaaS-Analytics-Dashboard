import { useQuery } from '@tanstack/react-query';
import { RotateCw } from 'lucide-react';
import { Facts } from '@/components/shared/Details';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { ErrorState } from '@/components/shared/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { api } from '@/lib/api';
import { bytes, count, percent } from '@/lib/format';
import type { Health as HealthView } from '@/lib/types';

const duration = (s: number) => (s < 3600 ? `${Math.floor(s / 60)} min` : s < 86_400 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 86_400)} days ${Math.floor((s % 86_400) / 3600)} h`);
const ms = (v: number) => `${count(Math.round(v * 10) / 10)} ms`;
const PROVIDERS = { stripe: 'Stripe, test mode', sandbox: 'Simulator', none: 'Not set up' };

export default function Health() {
  const { data, error, isFetching, refetch } = useQuery({ queryKey: ['/admin/health'], queryFn: () => api.get<HealthView>('/admin/health'), refetchInterval: 15_000 });
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  if (!data) return <PageSkeleton />;
  const checks = [
    { label: 'Database', ok: data.databaseMs < 200, value: ms(data.databaseMs) },
    { label: 'Response time, slowest 5%', ok: data.p95Ms < 1000, value: ms(data.p95Ms) },
    { label: 'Event loop delay', ok: data.eventLoopDelayMs < 100, value: ms(data.eventLoopDelayMs) },
    { label: 'Failed billing events', ok: data.failedWebhooks === 0, value: count(data.failedWebhooks) },
    { label: 'Server errors', ok: data.serverErrors === 0, value: count(data.serverErrors) },
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="System health" description="Measured on this server, now and since it started. Reads itself again every 15 seconds.">
        <Button variant="outline" size="sm" loading={isFetching} onClick={() => void refetch()}>
          {!isFetching && <RotateCw />} Measure now
        </Button>
      </PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Checks" flush>
          <ul className="border-t text-sm">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-3 border-b px-5 py-3 last:border-0">
                <span className="flex-1">{c.label}</span>
                <span className="figures font-semibold">{c.value}</span>
                <Badge variant={c.ok ? 'positive' : 'destructive'} className="w-20 justify-center">
                  {c.ok ? 'Good' : 'Look here'}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Server">
          <Facts
            items={[
              ['Running for', duration(data.uptimeSeconds)],
              ['Memory', bytes(data.memoryBytes)],
              ['Requests', count(data.requests)],
              ['Share of server errors', percent(data.requests ? data.serverErrors / data.requests : 0, 2)],
              ['Signed-in sessions', count(data.sessions)],
              ['Payments', PROVIDERS[data.billingProvider]],
            ]}
          />
        </Panel>
        <Panel title="Database">
          <Facts items={[['Collections', count(data.database.collections)], ['Documents', count(data.database.documents)], ['Size of the data', bytes(data.database.sizeBytes)]]} />
        </Panel>
        <Panel title="Queues">
          <Facts items={[['Billing events processed', count(data.webhooks)], ['Unread notifications of all users', count(data.unreadNotifications)]]} />
        </Panel>
      </div>
    </div>
  );
}
