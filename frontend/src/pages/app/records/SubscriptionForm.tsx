import { useState } from 'react';
import { toast } from 'sonner';
import { EntityPicker } from '@/components/shared/EntityPicker';
import { Field, Picker } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOrg } from '@/hooks/useAuth';
import { useRows, useSave } from '@/hooks/useData';
import { api, ApiError, messageOf } from '@/lib/api';
import { METHODS, optionsOf } from '@/lib/labels';
import type { Customer, CustomerSubscription, Interval, Product } from '@/lib/types';

const TRIALS = [
  { value: '0', label: 'No trial, pays today' },
  { value: '7', label: '7 days' },
  { value: '14', label: '14 days' },
  { value: '30', label: '30 days' },
];

/** Starts a subscription, or moves a running one to another plan. */
export function SubscriptionForm({ customer, subscription, onClose }: { customer?: { id: string; name: string }; subscription?: CustomerSubscription; onClose: () => void }) {
  const { money } = useOrg();
  const { data: plans } = useRows<Product[]>('/products', { billing: 'recurring', pageSize: 100, sort: 'price' });
  const [who, setWho] = useState(customer ?? null);
  const [productId, setProductId] = useState(subscription?.productId ?? '');
  const [interval, setInterval] = useState<Interval>(subscription?.interval ?? 'month');
  const [trialDays, setTrialDays] = useState('0');
  const [method, setMethod] = useState('card');
  const [problems, setProblems] = useState<Record<string, string>>({});
  const plan = plans?.data.find((p) => p.id === productId);
  const price = plan && (interval === 'year' ? plan.annualPrice : plan.price);
  const save = useSave(
    () => (subscription ? api.patch(`/subscriptions/${subscription.id}`, { productId, interval }) : api.post('/subscriptions', { customerId: who!.id, productId, interval, trialDays: Number(trialDays), method })),
    {
      success: subscription ? 'Plan changed' : 'Subscription started',
      onSuccess: onClose,
      onError: (error) => {
        const fields = error instanceof ApiError ? error.fields : [];
        if (fields.length) setProblems(Object.fromEntries(fields.map((f) => [f.path, f.message])));
        else toast.error(messageOf(error));
      },
    },
  );
  const same = subscription && productId === subscription.productId && interval === subscription.interval && price === subscription.amount;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{subscription ? 'Change plan' : 'New subscription'}</DialogTitle>
          <DialogDescription>{subscription ? `${subscription.customer} is on ${subscription.plan}. The new price applies from the next payment, and MRR changes today.` : 'Subscribes a customer to one of your recurring products.'}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const missing = { ...(!subscription && !who ? { customerId: 'Choose a customer.' } : {}), ...(!productId ? { productId: 'Choose a plan.' } : {}) };
            setProblems(missing);
            if (!Object.keys(missing).length) save.mutate();
          }}
        >
          {!subscription && !customer && (
            <Field label="Customer" error={problems.customerId}>
              <EntityPicker<Customer> path="/customers" value={who} onChange={setWho} placeholder="Choose a customer" noun="customers" detail={(c) => c.email} />
            </Field>
          )}
          <Field label="Plan" error={problems.productId}>
            <Picker value={productId} onChange={setProductId} placeholder="Choose a plan" options={(plans?.data ?? []).map((p) => ({ value: p.id, label: p.name }))} />
          </Field>
          <Field label="Billed" error={problems.interval} hint={price ? `${money(price)} per ${interval}` : plan ? 'This plan has no yearly price.' : undefined}>
            <Picker value={interval} onChange={(v) => setInterval(v as Interval)} options={[{ value: 'month', label: 'Every month' }, { value: 'year', label: 'Every year' }]} />
          </Field>
          {!subscription && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Trial">
                <Picker value={trialDays} onChange={setTrialDays} options={TRIALS} />
              </Field>
              <Field label="Payment method">
                <Picker value={method} onChange={setMethod} options={optionsOf(METHODS)} disabled={trialDays !== '0'} />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending} disabled={same || (plan && !price)}>
              {subscription ? 'Change plan' : 'Start subscription'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
