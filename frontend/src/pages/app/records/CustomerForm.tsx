import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, Picker } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { COUNTRY_OPTIONS } from '@/lib/countries';
import { emailField, required, showFormError } from '@/lib/forms';
import { CUSTOMER_STATUS, optionsOf } from '@/lib/labels';
import type { Customer } from '@/lib/types';

const schema = z.object({
  name: required('Enter a name.', 120),
  email: emailField,
  company: z.string().trim().max(120, 'Use at most 120 characters.'),
  country: z.string().min(1, 'Choose a country.'),
  status: z.enum(['active', 'inactive', 'trial', 'churned', 'suspended']),
});

export function CustomerForm({ customer, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved?: (c: Customer) => void }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: customer?.name ?? '', email: customer?.email ?? '', company: customer?.company ?? '', country: customer?.country ?? '', status: customer?.status ?? ('active' as const) } });
  const { register, control, formState } = form;
  const { errors } = formState;
  const save = useSave((v: z.infer<typeof schema>) => (customer ? api.patch<Customer>(`/customers/${customer.id}`, v) : api.post<Customer>('/customers', v)), {
    success: customer ? 'Customer saved' : 'Customer added',
    onSuccess: (saved) => {
      onClose();
      onSaved?.(saved);
    },
    onError: (error) => showFormError(form, error),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{customer ? 'Edit customer' : 'New customer'}</DialogTitle>
          <DialogDescription>{customer ? `Changes apply to everything recorded for ${customer.name}.` : 'Orders and subscriptions can be added afterwards.'}</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
          <Field label="Name" error={errors.name?.message}>
            <Input autoComplete="off" {...register('name')} />
          </Field>
          <Field label="Email address" error={errors.email?.message}>
            <Input type="email" autoComplete="off" {...register('email')} />
          </Field>
          <Field label="Company" error={errors.company?.message}>
            <Input autoComplete="off" {...register('company')} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Controller control={control} name="country" render={({ field }) => <Field label="Country" error={errors.country?.message}><Picker value={field.value} onChange={field.onChange} options={COUNTRY_OPTIONS} placeholder="Choose a country" /></Field>} />
            <Controller control={control} name="status" render={({ field }) => <Field label="Status" hint="Follows subscriptions by itself."><Picker value={field.value} onChange={field.onChange} options={optionsOf(CUSTOMER_STATUS)} /></Field>} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {customer ? 'Save customer' : 'Add customer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
