import { Archive, ArchiveRestore, Pencil, Plus, Repeat, ShoppingCart, StickyNote, Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ActivityList } from '@/components/shared/ActivityList';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable, Pagination } from '@/components/shared/DataTable';
import { Facts } from '@/components/shared/Details';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOrg } from '@/hooks/useAuth';
import { useRecord, useRows, useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { countryName } from '@/lib/countries';
import { ago } from '@/lib/format';
import { CUSTOMER_STATUS, INTERVALS, SALE_STATUS, SUBSCRIPTION_STATUS, TRANSACTION_STATUS } from '@/lib/labels';
import type { CustomerDetails as Details, CustomerSubscription, Sale, TransactionRow } from '@/lib/types';
import { SaleForm } from './sales/SaleForm';
import { CustomerForm } from './records/CustomerForm';
import { SubscriptionForm } from './records/SubscriptionForm';

/** One of the histories of a customer, with pages of its own. */
function History<T extends { id: string }>({ path, query, pickRows, columns, empty, label, link }: { path: string; query: object; pickRows: (data: never) => T[]; columns: Column<T>[]; empty: { icon: typeof Wallet; title: string }; label: string; link: (row: T) => string }) {
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const { data, isPending, error, refetch, isPlaceholderData } = useRows<never>(path, { ...query, page, pageSize: 8 });
  return (
    <>
      <DataTable label={label} columns={columns} rows={data && pickRows(data.data)} rowKey={(r) => r.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} empty={<EmptyState {...empty} />} onRow={(r) => void navigate(link(r))} />
      {data && data.meta.pages > 1 && <Pagination meta={data.meta} onPage={setPage} />}
    </>
  );
}

function Notes({ customer }: { customer: Details }) {
  const { can } = useOrg();
  const [text, setText] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const add = useSave(() => api.post(`/customers/${customer.id}/notes`, { body: text.trim() }), { success: 'Note added', onSuccess: () => setText('') });
  const remove = useSave((id: string) => api.delete(`/customers/${customer.id}/notes/${id}`), { success: 'Note deleted', onSuccess: () => setRemoving(null) });
  return (
    <Panel title="Internal notes" description="Only your team can see these">
      <div className="grid gap-4">
        {can('customers:write') && (
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) add.mutate();
            }}
          >
            <Textarea aria-label="New note" placeholder="What should your team know?" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" size="sm" variant="outline" className="justify-self-end" loading={add.isPending} disabled={!text.trim()}>
              Add note
            </Button>
          </form>
        )}
        {customer.notes.length ? (
          <ul className="grid gap-4">
            {customer.notes.map((n) => (
              <li key={n.id} className="group border-primary/40 grid gap-1 border-l-2 pl-3 text-sm">
                <p className="break-words whitespace-pre-wrap">{n.body}</p>
                <p className="text-muted-foreground flex items-center gap-1 text-xs">
                  {n.author}, {ago(n.createdAt)}
                  {can('customers:write') && (
                    <button type="button" aria-label="Delete note" onClick={() => setRemoving(n.id)} className="hover:text-destructive focus-ring relative ml-1 rounded-sm after:absolute after:-inset-2">
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <StickyNote className="size-4" aria-hidden /> No notes yet.
          </p>
        )}
      </div>
      <ConfirmDialog open={removing !== null} onOpenChange={() => setRemoving(null)} title="Delete this note?" description="It disappears for everybody and cannot be restored." confirmLabel="Delete note" pending={remove.isPending} onConfirm={() => remove.mutate(removing!)} />
    </Panel>
  );
}

export default function CustomerDetails() {
  const { id = '' } = useParams();
  const { money, date, dateTime, can } = useOrg();
  const { data: c, error, refetch } = useRecord<Details>(`/customers/${id}`);
  const [dialog, setDialog] = useState<'edit' | 'archive' | 'order' | 'subscription' | null>(null);
  const close = () => setDialog(null);
  const archive = useSave(() => api.post(`/customers/${id}/archive`, { archived: !c!.archived }), { success: c?.archived ? 'Customer restored' : 'Customer archived', onSuccess: close });
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  if (!c) return <PageSkeleton />;

  const tabs = [
    can('sales:read') && {
      key: 'orders',
      label: 'Orders',
      body: (
        <History<Sale>
          label="Orders of this customer"
          path="/sales"
          query={{ customerId: id, allTime: true }}
          pickRows={(d) => d}
          link={(s) => `/app/sales?sale=${s.id}`}
          empty={{ icon: ShoppingCart, title: 'No orders yet' }}
          columns={[
            { key: 'n', header: 'Order', cell: (s) => <span className="font-semibold">{s.number}</span> },
            { key: 'i', header: 'Items', cell: (s) => <span className="text-muted-foreground block max-w-56 truncate">{s.items.map((i) => i.name).join(', ')}</span>, hide: 'md' },
            { key: 'd', header: 'Date', cell: (s) => <span className="whitespace-nowrap">{date(s.soldAt)}</span>, hide: 'sm' },
            { key: 's', header: 'Status', cell: (s) => <StatusBadge of={SALE_STATUS} status={s.status} /> },
            { key: 't', header: 'Total', align: 'right', cell: (s) => <span className="font-semibold">{money(s.total)}</span> },
          ]}
        />
      ),
    },
    can('subscriptions:read') && {
      key: 'subscriptions',
      label: 'Subscriptions',
      body: (
        <History<CustomerSubscription>
          label="Subscriptions of this customer"
          path="/subscriptions"
          query={{ customerId: id }}
          pickRows={(d: { items: CustomerSubscription[] }) => d.items}
          link={(s) => `/app/subscriptions?q=${encodeURIComponent(s.customer)}`}
          empty={{ icon: Repeat, title: 'No subscriptions yet' }}
          columns={[
            { key: 'p', header: 'Plan', cell: (s) => <span className="font-semibold">{s.plan}</span> },
            { key: 's', header: 'Status', cell: (s) => <StatusBadge of={SUBSCRIPTION_STATUS} status={s.status} /> },
            { key: 'd', header: 'Started', cell: (s) => date(s.startedAt), hide: 'sm' },
            { key: 'e', header: 'Next payment', cell: (s) => (s.status === 'canceled' ? `Canceled ${date(s.canceledAt)}` : date(s.currentPeriodEnd)), hide: 'md' },
            { key: 'a', header: 'Price', align: 'right', cell: (s) => <span className="font-semibold">{money(s.amount)} <span className="text-muted-foreground font-normal">{INTERVALS[s.interval].toLowerCase()}</span></span> },
          ]}
        />
      ),
    },
    can('transactions:read') && {
      key: 'payments',
      label: 'Payments',
      body: (
        <History<TransactionRow>
          label="Payments of this customer"
          path="/transactions"
          query={{ customerId: id, allTime: true }}
          pickRows={(d) => d}
          link={(t) => `/app/transactions?transaction=${t.id}`}
          empty={{ icon: Wallet, title: 'No payments yet' }}
          columns={[
            { key: 'r', header: 'Reference', cell: (t) => <span className="font-semibold">{t.reference}</span> },
            { key: 'k', header: 'Kind', cell: (t) => (t.type === 'refund' ? 'Refund' : t.source === 'sale' ? 'Order' : 'Subscription'), hide: 'sm' },
            { key: 'd', header: 'Date', cell: (t) => <span className="whitespace-nowrap">{date(t.occurredAt)}</span>, hide: 'sm' },
            { key: 's', header: 'Status', cell: (t) => <StatusBadge of={TRANSACTION_STATUS} status={t.status} /> },
            { key: 'a', header: 'Amount', align: 'right', cell: (t) => <span className="font-semibold">{t.type === 'refund' && '−'}{money(t.amount)}</span> },
          ]}
        />
      ),
    },
  ].filter((t) => t !== false);

  return (
    <div className="grid gap-5">
      <PageHeader title={c.name} description={c.company || c.email}>
        {can('sales:write') && !c.archived && (
          <Button variant="outline" size="sm" onClick={() => setDialog('order')}>
            <Plus /> Order
          </Button>
        )}
        {can('subscriptions:write') && !c.archived && (
          <Button variant="outline" size="sm" onClick={() => setDialog('subscription')}>
            <Plus /> Subscription
          </Button>
        )}
        {can('customers:write') && (
          <>
            <Button variant="outline" size="sm" onClick={() => setDialog('archive')}>
              {c.archived ? <ArchiveRestore /> : <Archive />} {c.archived ? 'Restore' : 'Archive'}
            </Button>
            <Button size="sm" onClick={() => setDialog('edit')}>
              <Pencil /> Edit
            </Button>
          </>
        )}
      </PageHeader>
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="grid min-w-0 gap-5">
          {tabs.length > 0 && (
            <Tabs defaultValue={tabs[0]!.key} className="bg-card rounded-lg border">
              <div className="relative overflow-x-auto p-3">
                <TabsList aria-label="History">
                  {tabs.map((t) => (
                    <TabsTrigger key={t.key} value={t.key}>
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              {tabs.map((t) => (
                <TabsContent key={t.key} value={t.key}>
                  {t.body}
                </TabsContent>
              ))}
            </Tabs>
          )}
          <Panel title="Latest activity" flush>
            {c.activity.length ? <ActivityList items={c.activity} single /> : <p className="text-muted-foreground px-5 pb-6 text-sm">Nothing yet.</p>}
          </Panel>
        </div>
        <div className="grid gap-5">
          <Panel title="Profile" action={<span className="flex gap-1.5">{c.archived && <Badge>Archived</Badge>}<StatusBadge of={CUSTOMER_STATUS} status={c.status} /></span>}>
            <p className="text-muted-foreground text-sm">Spent so far, net of refunds</p>
            <p className="figures mb-3 text-3xl font-bold tracking-tight">{money(c.spent)}</p>
            <Facts
              items={[
                ['Email', <a key="e" href={`mailto:${c.email}`} className="text-primary break-all hover:underline">{c.email}</a>],
                ['Company', c.company],
                ['Country', countryName(c.country)],
                ['Plan', c.plan ?? 'None'],
                ['Customer since', date(c.registeredAt)],
                ['Last activity', dateTime(c.lastActivityAt)],
              ]}
            />
          </Panel>
          <Notes customer={c} />
        </div>
      </div>
      {dialog === 'edit' && <CustomerForm customer={c} onClose={close} />}
      {dialog === 'order' && <SaleForm customer={c} onClose={close} />}
      {dialog === 'subscription' && <SubscriptionForm customer={c} onClose={close} />}
      <ConfirmDialog
        open={dialog === 'archive'}
        onOpenChange={close}
        title={c.archived ? `Restore ${c.name}?` : `Archive ${c.name}?`}
        description={c.archived ? 'The customer appears in lists again.' : 'The customer leaves lists and customer counts. Past orders and revenue stay as they are, and you can restore the customer at any time.'}
        confirmLabel={c.archived ? 'Restore' : 'Archive customer'}
        harmless={c.archived}
        pending={archive.isPending}
        onConfirm={() => archive.mutate()}
      />
    </div>
  );
}
