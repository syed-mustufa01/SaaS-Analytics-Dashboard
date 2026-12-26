import { useState } from 'react';
import { useParams } from 'react-router';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { AuditList } from '@/components/shared/AuditList';
import { Facts } from '@/components/shared/Details';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { useDates } from '@/hooks/useAuth';
import { useRecord } from '@/hooks/useData';
import { countryName } from '@/lib/countries';
import { money } from '@/lib/format';
import { ACCESS_STATUS, INTERVALS, SUBSCRIPTION_STATUS } from '@/lib/labels';
import type { AdminOrganizationDetails } from '@/lib/types';
import { ORG_EFFECT, StatusDialog } from './StatusDialog';

export default function OrganizationDetails() {
  const { id = '' } = useParams();
  const { date } = useDates();
  const [changing, setChanging] = useState(false);
  const { data: o, error, refetch } = useRecord<AdminOrganizationDetails>(`/admin/organizations/${id}`);
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  if (!o) return <PageSkeleton />;
  return (
    <div className="grid gap-5">
      <PageHeader title={o.name} description={o.slug}>
        <Button size="sm" variant="outline" onClick={() => setChanging(true)}>
          {o.status === 'active' ? 'Suspend' : 'Reactivate'}
        </Button>
      </PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Profile" action={<StatusBadge of={ACCESS_STATUS} status={o.status} />}>
          <Facts
            items={[
              ['Paid to Tessaly', money(o.totalPaid, 'USD')],
              ['Country', countryName(o.country)],
              ['Industry', o.industry],
              ['Website', o.website && <a key="w" href={o.website} target="_blank" rel="noreferrer" className="text-primary break-all hover:underline">{o.website}</a>],
              ['Registered', date(o.createdAt)],
            ]}
          />
        </Panel>
        <Panel title="Members" flush>
          <ul className="border-t text-sm">
            {o.members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 border-b px-5 py-2.5 last:border-0">
                <span className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate font-medium">{m.name}</span>
                  <span className="text-muted-foreground truncate text-xs">{m.email}</span>
                </span>
                <span className="text-muted-foreground max-sm:hidden">{m.role}</span>
                <StatusBadge of={ACCESS_STATUS} status={m.status} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Subscriptions" flush>
          {o.subscriptions.length ? (
            <ul className="border-t text-sm">
              {o.subscriptions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 border-b px-5 py-2.5 last:border-0">
                  <span className="grid min-w-0 flex-1 leading-tight">
                    <span className="font-medium">
                      {s.plan}, {INTERVALS[s.interval].toLowerCase()}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Since {date(s.createdAt)}
                      {s.canceledAt ? `, canceled ${date(s.canceledAt)}` : `, until ${date(s.currentPeriodEnd)}`}
                    </span>
                  </span>
                  <StatusBadge of={SUBSCRIPTION_STATUS} status={s.status} />
                  <span className="figures font-semibold">{money(s.amount, 'USD')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground px-5 pb-6 text-sm">This organization has never had a plan.</p>
          )}
        </Panel>
        <Panel title="Activity" flush>
          <AuditList rows={o.activity} />
        </Panel>
      </div>
      {changing && <StatusDialog target={o} path="/admin/organizations" effect={ORG_EFFECT} onClose={() => setChanging(false)} />}
    </div>
  );
}
