import { Check, Download, ExternalLink, FlaskConical, Receipt } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable, Pagination } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth, useOrg } from '@/hooks/useAuth';
import { useDownload, useGet, useRows, useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { count, money, moneyRound } from '@/lib/format';
import { INTERVALS, INVOICE_STATUS, LIMIT_LABELS, SUBSCRIPTION_STATUS, TRANSACTION_STATUS } from '@/lib/labels';
import type { Billing as BillingView, Interval, Invoice, LimitKey, Plan, PlatformPayment } from '@/lib/types';
import { cn } from '@/lib/utils';
import { IntervalSwitch, priceOf, savingOf } from '@/pages/public/Plans';

/** Checkout and the customer portal are pages of Stripe. The sandbox is a page of this app. */
function useLeave() {
  const navigate = useNavigate();
  return (address: string) => {
    const url = new URL(address, location.href);
    if (url.pathname.startsWith('/app/billing/sandbox/')) void navigate(url.pathname);
    else location.assign(url.href);
  };
}

function Usage({ billing }: { billing: BillingView }) {
  return (
    <dl className="grid gap-4">
      {(Object.keys(LIMIT_LABELS) as LimitKey[]).map((key) => {
        const used = billing.usage[key];
        const limit = billing.entitlements.limits[key];
        const share = limit ? Math.min(1, used / limit) : limit === 0 ? 1 : 0;
        return (
          <div key={key} className="relative flex justify-between gap-3 pb-2.5 text-sm">
            <dt>{LIMIT_LABELS[key]}</dt>
            <dd className="figures font-semibold">
              {count(used)} <span className="text-muted-foreground font-normal">{limit === null ? 'used, unlimited' : `of ${count(limit)}`}</span>
              {limit !== null && (
                <span className="bg-secondary absolute inset-x-0 bottom-0 h-1.5 rounded-[2px]" aria-hidden>
                  <span className={cn('block h-full rounded-[2px]', share >= 0.9 ? 'bg-warning' : 'bg-primary')} style={{ width: `${share * 100}%` }} />
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function PlanChooser({ billing }: { billing: BillingView }) {
  const leave = useLeave();
  const { date } = useOrg();
  const { subscription: s, plans } = billing;
  const paying = Boolean(s?.paid && s.running);
  const [interval, setInterval] = useState<Interval>(s?.interval ?? 'month');
  const [target, setTarget] = useState<Plan | null>(null);
  const checkout = useSave((plan: Plan) => api.post<{ url: string }>('/billing/checkout', { planId: plan.id, interval }), { onSuccess: ({ url }) => leave(url) });
  const change = useSave((plan: Plan) => api.post('/billing/change-plan', { planId: plan.id, interval }), { success: 'Plan changed. It can take a moment to show.', onSuccess: () => setTarget(null) });
  const currentPrice = s && paying ? (s.interval === 'year' ? s.amount / 12 : s.amount) : 0;
  return (
    <Panel title={paying ? 'Change plan' : 'Choose a plan'} description={paying ? 'The difference for the rest of the period is settled on your next invoice.' : s?.trialEndsAt && s.running ? `You keep the rest of your trial, which ends ${date(s.trialEndsAt)}.` : undefined} action={<IntervalSwitch value={interval} onChange={setInterval} saving={savingOf(plans)} />}>
      {billing.provider === 'none' && <p className="bg-warning/10 mb-4 rounded-md px-4 py-3 text-sm">Payments are not set up on this server, so plans cannot be bought yet. See the README for the Stripe test keys.</p>}
      <div className="grid gap-px overflow-hidden rounded-lg border lg:auto-cols-fr lg:grid-flow-col bg-border">
        {plans.map((p) => {
          const current = paying && s!.plan.id === p.id && s!.interval === interval;
          const offered = p.intervals.includes(interval);
          const price = priceOf(p, interval);
          const up = (interval === 'year' ? price / 12 : price) > currentPrice;
          return (
            <div key={p.id} className={cn('flex flex-col gap-4 p-5', current ? 'bg-accent/60' : 'bg-card')}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold">{p.name}</h3>
                {current && <Badge variant="accent">Your plan</Badge>}
              </div>
              <p className="figures">
                <span className="text-2xl font-bold tracking-tight">{moneyRound(price, p.currency)}</span> <span className="text-muted-foreground text-sm">per {interval}</span>
              </p>
              <ul className="grid flex-1 content-start gap-1.5 text-sm">
                {p.highlights.map((h) => (
                  <li key={h} className="flex gap-2">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden /> {h}
                  </li>
                ))}
              </ul>
              <Button variant={current ? 'outline' : 'default'} disabled={current || !offered || billing.provider === 'none'} loading={checkout.isPending && checkout.variables?.id === p.id} onClick={() => (paying ? setTarget(p) : checkout.mutate(p))}>
                {current ? 'Current plan' : !offered ? `Not offered ${interval === 'year' ? 'yearly' : 'monthly'}` : paying ? `${up ? 'Upgrade' : 'Change'} to ${p.name}` : `Subscribe to ${p.name}`}
              </Button>
            </div>
          );
        })}
      </div>
      <ConfirmDialog
        open={target !== null}
        onOpenChange={() => setTarget(null)}
        title={`Change to ${target?.name}?`}
        description={target ? `From now on you pay ${moneyRound(priceOf(target, interval), target.currency)} per ${interval}. What you paid for the current period is credited.` : ''}
        confirmLabel="Change plan"
        harmless
        pending={change.isPending}
        onConfirm={() => change.mutate(target!)}
      />
    </Panel>
  );
}

function CurrentPlan({ billing }: { billing: BillingView }) {
  const { date } = useOrg();
  const leave = useLeave();
  const [canceling, setCanceling] = useState(false);
  const { subscription: s, provider } = billing;
  const portal = useSave(() => api.post<{ url: string }>('/billing/portal'), { onSuccess: ({ url }) => leave(url) });
  const cancel = useSave(() => api.post('/billing/cancel'), { success: 'Your plan ends with this period', onSuccess: () => setCanceling(false) });
  const resume = useSave(() => api.post('/billing/resume'), { success: 'Your plan continues' });
  const text = !s?.running
    ? 'There is no active plan. Choose one below to continue.'
    : s.status === 'trialing' && s.trialEndsAt
      ? s.paid
        ? `The first payment is on ${date(s.trialEndsAt)}.`
        : `Your trial ends on ${date(s.trialEndsAt)}. Nothing is charged by itself.`
      : s.cancelAtPeriodEnd
        ? `Canceled. You keep the plan until ${date(s.currentPeriodEnd)}.`
        : s.status === 'past_due'
          ? 'The last payment failed. Update your payment method to keep the plan.'
          : `Renews on ${date(s.currentPeriodEnd)}.`;
  return (
    <Panel title="Your plan">
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-2xl font-bold tracking-tight">{s?.running ? s.plan.name : 'No plan'}</span>
          {s && <StatusBadge of={SUBSCRIPTION_STATUS} status={s.running ? s.status : 'canceled'} />}
        </div>
        {s?.running && (
          <p className="figures text-sm">
            <strong>{money(s.amount, s.plan.currency)}</strong> {INTERVALS[s.interval].toLowerCase()}
          </p>
        )}
        <p className="text-muted-foreground text-sm">{text}</p>
        {s?.paid && s.running && (
          <div className="flex flex-wrap gap-2">
            {provider === 'stripe' && (
              <Button size="sm" variant="outline" loading={portal.isPending} onClick={() => portal.mutate()}>
                <ExternalLink /> Payment method and address
              </Button>
            )}
            {s.cancelAtPeriodEnd ? (
              <Button size="sm" loading={resume.isPending} onClick={() => resume.mutate()}>
                Keep the plan
              </Button>
            ) : (
              <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setCanceling(true)}>
                Cancel plan
              </Button>
            )}
          </div>
        )}
        {provider === 'stripe' && <p className="text-muted-foreground text-xs">Payments run through Stripe in test mode. Card details never reach Tessaly.</p>}
      </div>
      <ConfirmDialog
        open={canceling}
        onOpenChange={setCanceling}
        title="Cancel your plan?"
        description={s ? `You can use ${s.plan.name} until ${date(s.currentPeriodEnd)}. After that your data stays, but most pages are closed until you choose a plan again.` : ''}
        confirmLabel="Cancel at the end of the period"
        pending={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
    </Panel>
  );
}

function Sandbox() {
  const renew = useSave((succeeds: boolean) => api.post('/billing/sandbox-renewal', { succeeds }), { success: 'The next renewal was simulated' });
  return (
    <div className="bg-warning/10 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg px-5 py-3.5 text-sm">
      <FlaskConical className="text-warning size-4.5 shrink-0" aria-hidden />
      <p className="min-w-60 flex-1">
        <strong>Billing simulator.</strong> This server has no Stripe keys, so payments are simulated and no money moves.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" loading={renew.isPending && renew.variables === true} onClick={() => renew.mutate(true)}>
          Simulate renewal
        </Button>
        <Button size="sm" variant="outline" loading={renew.isPending && renew.variables === false} onClick={() => renew.mutate(false)}>
          Simulate failed payment
        </Button>
      </div>
    </div>
  );
}

function Invoices() {
  const { date } = useOrg();
  const [page, setPage] = useState(1);
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<Invoice[]>('/billing/invoices', { page, pageSize: 6 });
  const download = useDownload();
  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', cell: (i) => <span className="grid leading-tight"><span className="font-semibold">{i.number}</span><span className="text-muted-foreground max-w-56 truncate text-xs">{i.description}</span></span> },
    { key: 'date', header: 'Date', cell: (i) => date(i.issuedAt), hide: 'sm' },
    { key: 'status', header: 'Status', cell: (i) => <StatusBadge of={INVOICE_STATUS} status={i.status} /> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (i) => <span className="font-semibold">{money(i.amountDue, i.currency)}</span> },
    {
      key: 'pdf',
      header: '',
      align: 'right',
      className: 'w-24',
      cell: (i) => (
        <span className="inline-flex">
          {i.hostedUrl && i.status === 'open' && (
            <Button variant="ghost" size="icon-sm" asChild>
              <a href={i.hostedUrl} target="_blank" rel="noreferrer" aria-label={`Pay invoice ${i.number}`}>
                <ExternalLink />
              </a>
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={`Download invoice ${i.number}`} loading={download.isPending && download.variables?.path.includes(i.id)} onClick={() => download.mutate({ path: `/billing/invoices/${i.id}/pdf` })}>
            {!(download.isPending && download.variables?.path.includes(i.id)) && <Download />}
          </Button>
        </span>
      ),
    },
  ];
  return (
    <Panel title="Invoices" flush>
      <DataTable label="Invoices" columns={columns} rows={data?.data} rowKey={(i) => i.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} empty={<EmptyState icon={Receipt} title="No invoices yet" />} />
      {data && data.meta.pages > 1 && <Pagination meta={data.meta} onPage={setPage} />}
    </Panel>
  );
}

function Payments() {
  const { date } = useOrg();
  const [page, setPage] = useState(1);
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<PlatformPayment[]>('/billing/payments', { page, pageSize: 6 });
  const columns: Column<PlatformPayment>[] = [
    { key: 'date', header: 'Date', cell: (p) => date(p.occurredAt) },
    { key: 'invoice', header: 'Invoice', cell: (p) => p.invoice ?? '–', hide: 'sm' },
    { key: 'status', header: 'Status', cell: (p) => <span className="grid justify-items-start gap-0.5"><StatusBadge of={TRANSACTION_STATUS} status={p.status} />{p.failureReason && <span className="text-muted-foreground text-xs">{p.failureReason}</span>}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (p) => <span className="grid leading-tight"><span className="font-semibold">{money(p.amount, p.currency)}</span>{p.refunded > 0 && <span className="text-muted-foreground text-xs">−{money(p.refunded, p.currency)} refunded</span>}</span> },
  ];
  return (
    <Panel title="Payments" flush>
      <DataTable label="Payments" columns={columns} rows={data?.data} rowKey={(p) => p.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} empty={<EmptyState icon={Receipt} title="No payments yet" />} />
      {data && data.meta.pages > 1 && <Pagination meta={data.meta} onPage={setPage} />}
    </Panel>
  );
}

export default function Billing() {
  const { refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const outcome = params.get('checkout');
  const { data, error, refetch } = useGet<BillingView>('/billing');

  // Stripe sends people back here. The webhook that opens the plan can arrive a moment later.
  useEffect(() => {
    if (!outcome) return;
    setParams({}, { replace: true });
    if (outcome === 'success') {
      toast.success('Thank you. Your plan is being activated.');
      const timer = setTimeout(() => void refresh().catch(() => null), 2500);
      return () => clearTimeout(timer);
    }
    toast.info('The checkout was canceled. Nothing was charged.');
  }, [outcome, setParams, refresh]);

  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  if (!data) return <PageSkeleton />;
  return (
    <div className="grid gap-5">
      <PageHeader title="Billing" description="Your Tessaly plan, invoices and payments" />
      {data.provider === 'sandbox' && data.subscription?.paid && data.subscription.running && <Sandbox />}
      <div className="grid gap-5 lg:grid-cols-2">
        <CurrentPlan billing={data} />
        <Panel title="What you use">
          <Usage billing={data} />
        </Panel>
      </div>
      <PlanChooser key={`${data.subscription?.plan.id}${data.subscription?.interval}`} billing={data} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Invoices />
        <Payments />
      </div>
    </div>
  );
}
