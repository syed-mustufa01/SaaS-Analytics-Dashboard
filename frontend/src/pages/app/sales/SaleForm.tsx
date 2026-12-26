import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { EntityPicker } from '@/components/shared/EntityPicker';
import { Field, MoneyInput, Picker } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { useOrg } from '@/hooks/useAuth';
import { useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { fromMinor, toMinor } from '@/lib/format';
import { amountField, optionalAmount, showFormError } from '@/lib/forms';
import { METHODS, optionsOf } from '@/lib/labels';
import type { Customer, Product, Sale, SaleDetails } from '@/lib/types';

const schema = z.object({
  customerId: z.string().min(1, 'Choose a customer.'),
  items: z
    .array(z.object({ productId: z.string().min(1, 'Choose a product.'), name: z.string(), quantity: z.string().regex(/^[1-9]\d{0,4}$/, 'From 1 to 99,999.'), unitPrice: amountField }))
    .min(1),
  discount: optionalAmount,
  status: z.enum(['completed', 'pending', 'failed']),
  method: z.enum(['card', 'bank_transfer', 'wallet', 'cash']),
  soldAt: z.string().min(1, 'Choose a date.'),
  notes: z.string().max(1000, 'Use at most 1000 characters.'),
  failureReason: z.string().max(200, 'Use at most 200 characters.'),
});
type Values = z.infer<typeof schema>;

/** The value of a datetime-local field, in the time of this device. */
const local = (at: Date) => new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const EMPTY_ITEM = { productId: '', name: '', quantity: '1', unitPrice: '' };

export function SaleForm({ sale, customer, onClose, onSaved }: { sale?: SaleDetails; customer?: { id: string; name: string }; onClose: () => void; onSaved?: (sale: Sale) => void }) {
  const { org, money } = useOrg();
  const [latest] = useState(() => local(new Date(Date.now() + 86_400_000)));
  const [who, setWho] = useState(sale ? { id: sale.customerId, name: sale.customer } : (customer ?? null));
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerId: who?.id ?? '',
      items: sale?.items.map((i) => ({ productId: i.productId, name: i.name, quantity: String(i.quantity), unitPrice: fromMinor(i.unitPrice) })) ?? [EMPTY_ITEM],
      discount: sale?.discount ? fromMinor(sale.discount) : '',
      status: (sale?.status as Values['status']) ?? 'completed',
      method: sale?.method ?? 'card',
      soldAt: local(sale ? new Date(sale.soldAt) : new Date()),
      notes: sale?.notes ?? '',
      failureReason: sale?.failureReason ?? '',
    },
  });
  const { control, register, setValue, formState } = form;
  const { errors } = formState;
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const [items, discount, status] = useWatch({ control, name: ['items', 'discount', 'status'] });
  const subtotal = items.reduce((n, i) => n + (toMinor(i.unitPrice) ?? 0) * (Number(i.quantity) || 0), 0);
  const total = subtotal - (toMinor(discount) ?? 0);

  const save = useSave(
    (v: Values) => {
      const body = {
        customerId: v.customerId,
        items: v.items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity), unitPrice: toMinor(i.unitPrice)! })),
        discount: toMinor(v.discount) ?? 0,
        status: v.status,
        method: v.method,
        soldAt: new Date(v.soldAt).toISOString(),
        notes: v.notes,
        failureReason: v.status === 'failed' ? v.failureReason : '',
      };
      return sale ? api.put<Sale>(`/sales/${sale.id}`, body) : api.post<Sale>('/sales', body);
    },
    {
      success: sale ? 'Order saved' : 'Order recorded',
      onSuccess: (saved) => {
        onSaved?.(saved);
        onClose();
      },
      onError: (error) => showFormError(form, error),
    },
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{sale ? `Edit ${sale.number}` : 'New order'}</DialogTitle>
          <DialogDescription>{sale ? 'Its payment changes with it.' : 'The payment is recorded with the order.'}</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
          <Field label="Customer" error={errors.customerId?.message}>
            <EntityPicker<Customer>
              path="/customers"
              value={who}
              placeholder="Choose a customer"
              noun="customers"
              detail={(c) => c.email}
              onChange={(c) => {
                setWho(c);
                setValue('customerId', c.id, { shouldValidate: true });
              }}
            />
          </Field>
          <fieldset className="grid gap-3">
            <legend className="mb-2 text-sm font-medium">Items</legend>
            {fields.map((row, i) => (
              <div key={row.id} className="grid grid-cols-[4.5rem_1fr_2.25rem] items-start gap-2 sm:grid-cols-[1fr_4.5rem_8rem_2.25rem]">
                <Field label={<span className="sr-only">Product {i + 1}</span>} error={errors.items?.[i]?.productId?.message} className="col-span-3 gap-0 sm:col-span-1 [&>p]:mt-1.5">
                  <EntityPicker<Product>
                    path="/products"
                    query={{ billing: 'one_time' }}
                    value={items[i]?.productId ? { id: items[i].productId, name: items[i].name } : null}
                    placeholder="Choose a product"
                    noun="products"
                    detail={(p) => money(p.price)}
                    onChange={(p) => {
                      setValue(`items.${i}.name`, p.name);
                      setValue(`items.${i}.unitPrice`, fromMinor(p.price), { shouldValidate: true });
                      setValue(`items.${i}.productId`, p.id, { shouldValidate: true });
                    }}
                  />
                </Field>
                <Field label={<span className="sr-only">Quantity {i + 1}</span>} error={errors.items?.[i]?.quantity?.message} className="gap-0 [&>p]:mt-1.5">
                  <Input inputMode="numeric" className="figures text-center" {...register(`items.${i}.quantity`)} />
                </Field>
                <Field label={<span className="sr-only">Price {i + 1}</span>} error={errors.items?.[i]?.unitPrice?.message} className="gap-0 [&>p]:mt-1.5">
                  <MoneyInput currency={org.currency} {...register(`items.${i}.unitPrice`)} />
                </Field>
                <Button variant="ghost" size="icon-sm" className="text-muted-foreground mt-0.5" aria-label={`Remove item ${i + 1}`} disabled={fields.length === 1} onClick={() => remove(i)}>
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button variant="ghost" size="sm" className="text-primary w-fit" onClick={() => append(EMPTY_ITEM)}>
              <Plus /> Add an item
            </Button>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-2">
            <Controller control={control} name="status" render={({ field }) => <Field label="Payment"><Picker value={field.value} onChange={field.onChange} options={[{ value: 'completed', label: 'Paid' }, { value: 'pending', label: 'Not paid yet' }, { value: 'failed', label: 'Failed' }]} /></Field>} />
            <Controller control={control} name="method" render={({ field }) => <Field label="Method"><Picker value={field.value} onChange={field.onChange} options={optionsOf(METHODS)} /></Field>} />
            <Field label="Date and time" error={errors.soldAt?.message} hint="In the time of this device.">
              <Input type="datetime-local" max={latest} {...register('soldAt')} />
            </Field>
            <Field label="Discount" error={errors.discount?.message}>
              <MoneyInput currency={org.currency} {...register('discount')} />
            </Field>
          </div>
          {status === 'failed' && (
            <Field label="Why did the payment fail?" error={errors.failureReason?.message}>
              <Input {...register('failureReason')} />
            </Field>
          )}
          <Field label="Notes" error={errors.notes?.message}>
            <Textarea rows={2} {...register('notes')} />
          </Field>
          <DialogFooter className="items-center border-t pt-4 sm:justify-between">
            <p className="figures text-sm" aria-live="polite">
              Total <strong className="ml-1 text-lg">{money(total)}</strong>
            </p>
            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={save.isPending}>
                {sale ? 'Save order' : 'Record order'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
