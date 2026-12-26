import { Pencil, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DetailSheet, Facts } from '@/components/shared/Details';
import { Field, MoneyInput } from '@/components/shared/Field';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useOrg } from '@/hooks/useAuth';
import { useRecord, useSave } from '@/hooks/useData';
import { api, ApiError, messageOf } from '@/lib/api';
import { countryName } from '@/lib/countries';
import { fromMinor, toMinor } from '@/lib/format';
import { METHODS, SALE_STATUS, TRANSACTION_STATUS } from '@/lib/labels';
import type { SaleDetails } from '@/lib/types';
import { SaleForm } from './SaleForm';

function RefundDialog({ sale, onClose }: { sale: SaleDetails; onClose: () => void }) {
  const { org, money } = useOrg();
  const left = sale.total - sale.refunded;
  const [text, setText] = useState(fromMinor(left));
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const amount = toMinor(text);
  const refund = useSave(() => api.post(`/sales/${sale.id}/refund`, { amount, reason }), {
    success: 'Refund recorded',
    onSuccess: onClose,
    onError: (error) => setProblem(error instanceof ApiError && error.fields[0] ? error.fields[0].message : messageOf(error)),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund {sale.number}</DialogTitle>
          <DialogDescription>This records a refund that you have paid out. It does not move money by itself, and it cannot be undone.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!amount || amount > left) setProblem(`Enter an amount up to ${money(left)}.`);
            else refund.mutate();
          }}
        >
          <Field label="Amount" error={problem} hint={`Up to ${money(left)}.`}>
            <MoneyInput
              currency={org.currency}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setProblem('');
              }}
            />
          </Field>
          <Field label="Reason">
            <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={refund.isPending}>
              Record refund
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SaleSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { money, dateTime, can } = useOrg();
  const { data: sale, error, isPending } = useRecord<SaleDetails>(`/sales/${id}`);
  const [action, setAction] = useState<'edit' | 'refund' | null>(null);
  const paid = sale && (sale.status === 'completed' || sale.status === 'partially_refunded');
  const editable = sale && sale.refunded === 0;
  return (
    <>
      <DetailSheet
        open
        onClose={onClose}
        title={sale?.number ?? 'Order'}
        description={sale && dateTime(sale.soldAt)}
        loading={isPending}
        error={error}
        footer={
          can('sales:write') &&
          sale && (
            <>
              {paid && (
                <Button variant="outline" size="sm" onClick={() => setAction('refund')}>
                  <Undo2 /> Refund
                </Button>
              )}
              {editable && (
                <Button size="sm" onClick={() => setAction('edit')}>
                  <Pencil /> Edit order
                </Button>
              )}
            </>
          )
        }
      >
        {sale && (
          <div className="grid gap-7">
            <div className="flex items-end justify-between gap-4">
              <p className="figures text-3xl font-bold tracking-tight">{money(sale.total)}</p>
              <StatusBadge of={SALE_STATUS} status={sale.status} />
            </div>
            <section>
              <h3 className="mb-1 text-sm font-semibold">Items</h3>
              <ul className="text-sm">
                {sale.items.map((i, n) => (
                  <li key={n} className="flex justify-between gap-4 border-b py-2.5">
                    <span className="grid">
                      <span className="font-medium">{i.name}</span>
                      <span className="text-muted-foreground figures text-xs">
                        {i.quantity} × {money(i.unitPrice)}
                      </span>
                    </span>
                    <span className="figures font-medium">{money(i.total)}</span>
                  </li>
                ))}
              </ul>
              <dl className="figures mt-2 grid gap-1 text-sm">
                {sale.discount > 0 && (
                  <div className="text-muted-foreground flex justify-between">
                    <dt>Discount</dt>
                    <dd>−{money(sale.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between font-semibold">
                  <dt>Total</dt>
                  <dd>{money(sale.total)}</dd>
                </div>
                {sale.refunded > 0 && (
                  <div className="text-muted-foreground flex justify-between">
                    <dt>Refunded</dt>
                    <dd>−{money(sale.refunded)}</dd>
                  </div>
                )}
              </dl>
            </section>
            <Facts
              items={[
                ['Customer', can('customers:read') ? <Link key="c" to={`/app/customers/${sale.customerId}`} className="text-primary hover:underline">{sale.customer}</Link> : sale.customer],
                ['Country', countryName(sale.country)],
                ['Payment method', METHODS[sale.method]],
                ['Reason for the failure', sale.failureReason],
                ['Your reference', sale.externalRef],
                ['Recorded', { manual: 'By hand', import: 'From a CSV file', seed: 'Demo data' }[sale.source]],
                ['Notes', sale.notes],
              ]}
            />
            <section>
              <h3 className="mb-1 text-sm font-semibold">Transactions</h3>
              <ul className="text-sm">
                {sale.transactions.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 border-b py-2.5 last:border-0">
                    <span className="grid flex-1">
                      {can('transactions:read') ? (
                        <Link to={`/app/transactions?transaction=${t.id}`} className="focus-ring w-fit rounded-sm font-medium hover:underline">
                          {t.reference}
                        </Link>
                      ) : (
                        <span className="font-medium">{t.reference}</span>
                      )}
                      <span className="text-muted-foreground text-xs">
                        {dateTime(t.occurredAt)}
                        {t.failureReason && `, ${t.failureReason}`}
                      </span>
                    </span>
                    <StatusBadge of={TRANSACTION_STATUS} status={t.status} />
                    <span className="figures font-semibold">
                      {t.type === 'refund' && '−'}
                      {money(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </DetailSheet>
      {sale && action === 'edit' && <SaleForm sale={sale} onClose={() => setAction(null)} />}
      {sale && action === 'refund' && <RefundDialog sale={sale} onClose={() => setAction(null)} />}
    </>
  );
}
