import { ArrowLeftRight, CircleX, Plus, Receipt, Repeat } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Field, Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { RowMenu } from '@/components/shared/RowMenu';
import { EmptyState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useOrg } from '@/hooks/useAuth';
import { useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { api } from '@/lib/api';
import { count } from '@/lib/format';
import { INTERVALS, METHODS, optionsOf, SUBSCRIPTION_STATUS } from '@/lib/labels';
import type { CustomerSubscription, Product, SubscriptionStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SubscriptionForm } from './records/SubscriptionForm';

const FILTERS = ['q', 'status', 'productId'];
interface Listed {
  items: CustomerSubscription[];
  summary: Record<SubscriptionStatus, number>;
  mrr: number;
}

function PaymentDialog({ subscription: s, onClose }: { subscription: CustomerSubscription; onClose: () => void }) {
  const { money, date } = useOrg();
  const [outcome, setOutcome] = useState('succeeded');
  const [method, setMethod] = useState('card');
  const [reason, setReason] = useState('');
  const save = useSave(() => api.post(`/subscriptions/${s.id}/payments`, { succeeded: outcome === 'succeeded', method, reason: outcome === 'failed' ? reason : '' }), {
    success: outcome === 'succeeded' ? 'Payment recorded' : 'Failed payment recorded',
    onSuccess: onClose,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a payment</DialogTitle>
          <DialogDescription>
            {s.customer} owes {money(s.amount)} for {s.plan}, due {date(s.currentPeriodEnd)}.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Result" hint={outcome === 'failed' ? 'The subscription becomes past due until a payment succeeds.' : s.status === 'trialing' ? 'This ends the trial and starts the first paid period.' : 'The next period begins.'}>
            <Picker value={outcome} onChange={setOutcome} options={[{ value: 'succeeded', label: 'The payment succeeded' }, { value: 'failed', label: 'The payment failed' }]} />
          </Field>
          <Field label="Method">
            <Picker value={method} onChange={setMethod} options={optionsOf(METHODS)} />
          </Field>
          {outcome === 'failed' && (
            <Field label="Reason">
              <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Subscriptions() {
  const { money, moneyRound, date, can } = useOrg();
  const list = useListState();
  const [action, setAction] = useState<{ kind: 'new' } | { kind: 'change' | 'pay' | 'cancel'; row: CustomerSubscription } | null>(null);
  const [reason, setReason] = useState('');
  const close = () => setAction(null);
  const rows = useRows<Listed>('/subscriptions', { ...list.pick(...FILTERS, 'sort'), page: list.page });
  const { data: plans } = useRows<Product[]>('/products', { billing: 'recurring', pageSize: 100 }, can('products:read'));
  const cancel = useSave((row: CustomerSubscription) => api.post(`/subscriptions/${row.id}/cancel`, { reason }), {
    success: 'Subscription canceled',
    onSuccess: () => {
      close();
      setReason('');
    },
  });
  const write = can('subscriptions:write');
  const data = rows.data?.data;
  const columns: Column<CustomerSubscription>[] = [
    {
      key: 'customer',
      header: 'Customer',
      cell: (s) => (
        <span className="grid max-w-52 leading-tight">
          {can('customers:read') ? (
            <Link to={`/app/customers/${s.customerId}`} className="focus-ring w-fit max-w-full truncate rounded-sm font-semibold hover:underline">
              {s.customer}
            </Link>
          ) : (
            <span className="truncate font-semibold">{s.customer}</span>
          )}
          <span className="text-muted-foreground truncate text-xs">
            {s.plan}, {INTERVALS[s.interval].toLowerCase()}
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (s) => (
        <span className="flex flex-wrap gap-1">
          <StatusBadge of={SUBSCRIPTION_STATUS} status={s.status} />
          {s.paymentDue && s.status === 'active' && <Badge variant="warning">Payment due</Badge>}
        </span>
      ),
    },
    { key: 'startedAt', header: 'Started', sort: 'startedAt', cell: (s) => <span className="whitespace-nowrap">{date(s.startedAt)}</span>, hide: 'lg' },
    {
      key: 'currentPeriodEnd',
      header: 'Next payment',
      sort: 'currentPeriodEnd',
      hide: 'md',
      cell: (s) =>
        s.status === 'canceled' ? (
          <span className="grid max-w-48 leading-tight">
            <span className="text-muted-foreground">Canceled {date(s.canceledAt)}</span>
            {s.cancelReason && <span className="text-muted-foreground truncate text-xs">{s.cancelReason}</span>}
          </span>
        ) : (
          <span className="whitespace-nowrap">{date(s.currentPeriodEnd)}</span>
        ),
    },
    { key: 'amount', header: 'Price', align: 'right', cell: (s) => money(s.amount), hide: 'sm' },
    { key: 'mrr', header: 'MRR', sort: 'mrr', align: 'right', cell: (s) => <span className="font-semibold">{money(s.mrr)}</span> },
    ...(write
      ? [
          {
            key: 'menu',
            header: '',
            align: 'right' as const,
            className: 'w-12',
            cell: (s: CustomerSubscription) =>
              s.status !== 'canceled' && (
                <RowMenu label={`Actions for the subscription of ${s.customer}`}>
                  <DropdownMenuItem onSelect={() => setAction({ kind: 'pay', row: s })}>
                    <Receipt /> Record a payment
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setAction({ kind: 'change', row: s })}>
                    <ArrowLeftRight /> Change plan
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setAction({ kind: 'cancel', row: s })}>
                    <CircleX /> Cancel
                  </DropdownMenuItem>
                </RowMenu>
              ),
          },
        ]
      : []),
  ];
  return (
    <div className="grid gap-5">
      <PageHeader title="Subscriptions" description="What your customers pay you regularly">
        {write && (
          <Button size="sm" onClick={() => setAction({ kind: 'new' })}>
            <Plus /> New subscription
          </Button>
        )}
      </PageHeader>
      <section className="bg-card overflow-hidden rounded-lg border">
        {data && (
          <div className="bg-border grid grid-cols-2 gap-px border-b sm:grid-cols-5">
            <div className="bg-card px-5 py-3.5 max-sm:col-span-2">
              <p className="text-muted-foreground text-xs font-medium">MRR today</p>
              <p className="figures text-lg font-bold">{moneyRound(data.mrr)}</p>
            </div>
            {(Object.keys(SUBSCRIPTION_STATUS) as SubscriptionStatus[]).map((s) => {
              const active = list.get('status') === s;
              return (
                <button key={s} type="button" aria-pressed={active} onClick={() => list.set({ status: active ? null : s })} className={cn('focus-visible:bg-accent hover:bg-muted px-5 py-3.5 text-left transition-colors outline-none', active ? 'bg-accent' : 'bg-card')}>
                  <span className="text-muted-foreground block text-xs font-medium">{SUBSCRIPTION_STATUS[s].label}</span>
                  <span className="figures text-lg font-bold">{count(data.summary[s])}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search subscriptions" placeholder="Customer or plan" />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(SUBSCRIPTION_STATUS)} />
          {plans && plans.data.length > 0 && <Picker size="sm" className="w-36" aria-label="Plan" value={list.get('productId')} onChange={(productId) => list.set({ productId })} all="All plans" options={plans.data.map((p) => ({ value: p.id, label: p.name }))} />}
          <ClearFilters list={list} keys={FILTERS} />
        </div>
        <DataTable
          label="Subscriptions"
          columns={columns}
          rows={data?.items}
          meta={rows.data?.meta}
          rowKey={(s) => s.id}
          loading={rows.isPending}
          stale={rows.isPlaceholderData}
          error={rows.error}
          onRetry={() => void rows.refetch()}
          list={list}
          defaultSort="-startedAt"
          empty={
            <EmptyState icon={Repeat} title="No subscriptions found" action={write && <Button onClick={() => setAction({ kind: 'new' })}>Start a subscription</Button>}>
              {FILTERS.some((k) => list.get(k)) ? 'Try other filters.' : 'Subscribe a customer to one of your recurring products.'}
            </EmptyState>
          }
        />
      </section>
      {action?.kind === 'new' && <SubscriptionForm onClose={close} />}
      {action?.kind === 'change' && <SubscriptionForm subscription={action.row} onClose={close} />}
      {action?.kind === 'pay' && <PaymentDialog subscription={action.row} onClose={close} />}
      <ConfirmDialog
        open={action?.kind === 'cancel'}
        onOpenChange={close}
        title="Cancel this subscription?"
        description={action?.kind === 'cancel' ? `${action.row.plan} of ${action.row.customer} ends today, and ${money(action.row.mrr)} leave your MRR. A canceled subscription cannot be resumed, only started again.` : ''}
        confirmLabel="Cancel subscription"
        pending={cancel.isPending}
        onConfirm={() => action?.kind === 'cancel' && cancel.mutate(action.row)}
      >
        <Field label="Why does the customer leave?">
          <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </div>
  );
}
