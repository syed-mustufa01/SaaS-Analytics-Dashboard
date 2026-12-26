import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Field, MoneyInput, Picker } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { useOrg } from '@/hooks/useAuth';
import { useGet, useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { fromMinor, toMinor } from '@/lib/format';
import { amountField, optionalAmount, required, showFormError } from '@/lib/forms';
import type { Product } from '@/lib/types';

const schema = z.object({
  name: required('Enter a name.', 120),
  sku: required('Enter an SKU.', 40).regex(/^[A-Za-z0-9._-]+$/, 'Use letters, numbers, dots and dashes.'),
  category: required('Enter a category.', 60),
  description: z.string().max(500, 'Use at most 500 characters.'),
  billing: z.enum(['one_time', 'recurring']),
  price: amountField,
  annualPrice: optionalAmount,
});

export function ProductForm({ product, onClose }: { product?: Product; onClose: () => void }) {
  const { org } = useOrg();
  const { data: categories } = useGet<string[]>('/products/categories');
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: product?.name ?? '', sku: product?.sku ?? '', category: product?.category ?? '', description: product?.description ?? '', billing: product?.billing ?? ('one_time' as const), price: fromMinor(product?.price), annualPrice: fromMinor(product?.annualPrice) },
  });
  const { register, control, formState } = form;
  const { errors } = formState;
  const recurring = useWatch({ control, name: 'billing' }) === 'recurring';
  const save = useSave(
    (v: z.infer<typeof schema>) => {
      const body = { ...v, price: toMinor(v.price), annualPrice: v.billing === 'recurring' ? toMinor(v.annualPrice) : null };
      return product ? api.put(`/products/${product.id}`, body) : api.post('/products', body);
    },
    { success: product ? 'Product saved' : 'Product added', onSuccess: onClose, onError: (error) => showFormError(form, error) },
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{product ? 'Edit product' : 'New product'}</DialogTitle>
          <DialogDescription>{product ? 'Past orders and running subscriptions keep their price.' : 'One-time products go into orders, recurring ones into subscriptions.'}</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
          <Field label="Name" error={errors.name?.message}>
            <Input autoComplete="off" {...register('name')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="SKU" error={errors.sku?.message}>
              <Input autoComplete="off" className="uppercase" {...register('sku')} />
            </Field>
            <Field label="Category" error={errors.category?.message}>
              <Input autoComplete="off" list="product-categories" {...register('category')} />
            </Field>
            <datalist id="product-categories">
              {categories?.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <Controller control={control} name="billing" render={({ field }) => <Field label="Sold as" className="sm:col-span-2" hint={product ? 'Fixed, because records depend on it.' : undefined}><Picker value={field.value} onChange={field.onChange} disabled={Boolean(product)} options={[{ value: 'one_time', label: 'One-time product' }, { value: 'recurring', label: 'Subscription plan' }]} /></Field>} />
            <Field label={recurring ? 'Price per month' : 'Price'} error={errors.price?.message}>
              <MoneyInput currency={org.currency} {...register('price')} />
            </Field>
            {recurring && (
              <Field label="Price per year" error={errors.annualPrice?.message} hint="Leave empty to sell it monthly only.">
                <MoneyInput currency={org.currency} {...register('annualPrice')} />
              </Field>
            )}
          </div>
          <Field label="Description" error={errors.description?.message}>
            <Textarea rows={2} {...register('description')} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {product ? 'Save product' : 'Add product'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
