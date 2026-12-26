import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, CircleCheck, CirclePause, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field, MoneyInput } from '@/components/shared/Field';
import { PageHeader } from '@/components/shared/PageHeader';
import { RowMenu } from '@/components/shared/RowMenu';
import { ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Input, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useGet, useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { count, fromMinor, moneyRound, plural, toMinor } from '@/lib/format';
import { amountField, required, showFormError } from '@/lib/forms';
import { PLAN_STATUS } from '@/lib/labels';
import type { Feature, LimitKey, Plan } from '@/lib/types';

interface PlansView {
  plans: Plan[];
  features: Record<Feature, string>;
  limits: Record<LimitKey, string>;
}
const limit = z.string().trim().regex(/^\d{0,7}$/, 'A whole number, or empty for unlimited.');
const schema = z.object({
  key: z.string().regex(/^[a-z0-9-]{2,40}$/, 'Use lowercase letters, numbers and dashes.'),
  name: required('Enter a name.', 60),
  description: z.string().trim().max(240, 'Use at most 240 characters.'),
  highlights: z.string(),
  priceMonthly: amountField,
  priceAnnual: amountField,
  monthly: z.boolean(),
  yearly: z.boolean(),
  features: z.array(z.string()),
  teamMembers: limit,
  customers: limit,
  products: limit,
  featured: z.boolean(),
});
type Values = z.infer<typeof schema>;

function PlanForm({ plan, view, onClose }: { plan?: Plan; view: PlansView; onClose: () => void }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema.refine((v) => v.monthly || v.yearly, { path: ['monthly'], message: 'Offer at least one interval.' })),
    defaultValues: {
      key: plan?.key ?? '',
      name: plan?.name ?? '',
      description: plan?.description ?? '',
      highlights: plan?.highlights.join('\n') ?? '',
      priceMonthly: fromMinor(plan?.priceMonthly),
      priceAnnual: fromMinor(plan?.priceAnnual),
      monthly: plan?.intervals.includes('month') ?? true,
      yearly: plan?.intervals.includes('year') ?? true,
      features: plan?.features ?? ['basic_analytics'],
      teamMembers: String(plan ? (plan.limits.teamMembers ?? '') : 5),
      customers: String(plan ? (plan.limits.customers ?? '') : 1000),
      products: String(plan ? (plan.limits.products ?? '') : 50),
      featured: plan?.featured ?? false,
    },
  });
  const { register, control, formState } = form;
  const { errors } = formState;
  const save = useSave(
    (v: Values) => {
      const number = (t: string) => (t ? Number(t) : null);
      const body = {
        name: v.name,
        description: v.description,
        highlights: v.highlights.split('\n').map((h) => h.trim()).filter(Boolean).slice(0, 10),
        priceMonthly: toMinor(v.priceMonthly),
        priceAnnual: toMinor(v.priceAnnual),
        intervals: [...(v.monthly ? ['month'] : []), ...(v.yearly ? ['year'] : [])],
        features: v.features,
        limits: { teamMembers: number(v.teamMembers), customers: number(v.customers), products: number(v.products) },
        trialDays: plan?.trialDays ?? 0,
        featured: v.featured,
        sortOrder: plan?.sortOrder ?? view.plans.length + 1,
      };
      return plan ? api.put(`/admin/plans/${plan.id}`, body) : api.post('/admin/plans', { ...body, key: v.key });
    },
    { success: plan ? 'Plan saved' : 'Plan created', onSuccess: onClose, onError: (e) => showFormError(form, e) },
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{plan ? `Edit ${plan.name}` : 'New plan'}</DialogTitle>
          <DialogDescription>{plan ? 'Features and limits change at once for everybody on this plan. A new price applies to new subscriptions only.' : 'The plan appears on the pricing page as soon as it is created.'}</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" error={errors.name?.message}>
              <Input {...register('name')} />
            </Field>
            <Field label="Key" error={errors.key?.message} hint={plan ? 'Fixed.' : 'A short name for the system.'}>
              <Input readOnly={Boolean(plan)} className={plan ? 'bg-muted' : ''} {...register('key')} />
            </Field>
            <Field label="Description" error={errors.description?.message} className="sm:col-span-2">
              <Input {...register('description')} />
            </Field>
            <Field label="Price per month" error={errors.priceMonthly?.message}>
              <MoneyInput currency="USD" {...register('priceMonthly')} />
            </Field>
            <Field label="Price per year" error={errors.priceAnnual?.message}>
              <MoneyInput currency="USD" {...register('priceAnnual')} />
            </Field>
          </div>
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium">
              {([['monthly', 'Offer monthly'], ['yearly', 'Offer yearly'], ['featured', 'Highlight on the pricing page']] as const).map(([name, label]) => (
                <Controller key={name} control={control} name={name} render={({ field }) => <label className="flex items-center gap-2.5"><Switch checked={field.value} onCheckedChange={field.onChange} /> {label}</label>} />
              ))}
            </div>
            {errors.monthly && <p role="alert" className="text-destructive text-xs font-medium">{errors.monthly.message}</p>}
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            {(Object.entries(view.limits) as [LimitKey, string][]).map(([key, label]) => (
              <Field key={key} label={label} error={errors[key]?.message} hint="Empty is unlimited.">
                <Input inputMode="numeric" {...register(key)} />
              </Field>
            ))}
          </div>
          <Controller
            control={control}
            name="features"
            render={({ field }) => (
              <fieldset>
                <legend className="mb-3 text-sm font-medium">Included features</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {Object.entries(view.features).map(([key, label]) => (
                    <label key={key} className="flex items-start gap-2.5 text-sm">
                      <Checkbox checked={field.value.includes(key)} onCheckedChange={(on) => field.onChange(on ? [...field.value, key] : field.value.filter((f) => f !== key))} /> {label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          />
          <Field label="Points on the pricing page" hint="One per line, up to ten. These are only words. Access follows the features above.">
            <Textarea rows={5} {...register('highlights')} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {plan ? 'Save plan' : 'Create plan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const STEPS = {
  active: { title: 'Put on sale', icon: CircleCheck, text: 'The plan appears on the pricing page and can be chosen again.' },
  disabled: { title: 'Take off sale', icon: CirclePause, text: 'Nobody can choose the plan any more. Organizations that have it keep it.' },
  archived: { title: 'Archive', icon: Archive, text: 'The plan is only kept for the records. Organizations that have it keep it.' },
} as const;

export default function Plans() {
  const { data, error, refetch } = useGet<PlansView>('/admin/plans');
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const [step, setStep] = useState<{ plan: Plan; to: keyof typeof STEPS } | null>(null);
  const change = useSave(({ plan, to }: NonNullable<typeof step>) => api.patch(`/admin/plans/${plan.id}/status`, { status: to }), { success: 'Plan updated', onSuccess: () => setStep(null) });
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  if (!data) return <PageSkeleton />;
  return (
    <div className="grid gap-5">
      <PageHeader title="Plans" description="Prices, limits and features. The server decides access from these records.">
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus /> New plan
        </Button>
      </PageHeader>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {data.plans.map((p) => (
          <section key={p.id} className="bg-card grid content-start gap-4 rounded-lg border p-5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold">
                  {p.name} <StatusBadge of={PLAN_STATUS} status={p.status} />
                  {p.featured && <Badge variant="accent">Highlighted</Badge>}
                </h2>
                <p className="text-muted-foreground text-sm">{p.description}</p>
              </div>
              <RowMenu label={`Actions for ${p.name}`}>
                <DropdownMenuItem onSelect={() => setEditing(p)}>
                  <Pencil /> Edit
                </DropdownMenuItem>
                {(Object.keys(STEPS) as (keyof typeof STEPS)[])
                  .filter((s) => s !== p.status)
                  .map((s) => {
                    const { icon: Icon, title } = STEPS[s];
                    return (
                      <DropdownMenuItem key={s} onSelect={() => setStep({ plan: p, to: s })}>
                        <Icon /> {title}
                      </DropdownMenuItem>
                    );
                  })}
              </RowMenu>
            </div>
            <p className="figures text-sm">
              <strong className="text-xl">{moneyRound(p.priceMonthly, p.currency)}</strong> monthly, <strong>{moneyRound(p.priceAnnual, p.currency)}</strong> yearly
            </p>
            <p className="text-sm">{plural(p.subscribers ?? 0, 'organization')} on this plan</p>
            <dl className="grid grid-cols-3 gap-2 border-y py-3 text-sm">
              {(Object.entries(data.limits) as [LimitKey, string][]).map(([key, label]) => (
                <div key={key}>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="figures font-semibold">{p.limits[key] === null ? 'Unlimited' : count(p.limits[key])}</dd>
                </div>
              ))}
            </dl>
            <ul className="text-muted-foreground grid gap-1.5 text-sm">
              {(Object.entries(data.features) as [Feature, string][]).map(([key, label]) => (
                <li key={key} className={p.features.includes(key) ? 'text-foreground flex gap-2' : 'flex gap-2 line-through'}>
                  {p.features.includes(key) ? <CircleCheck className="text-primary mt-0.5 size-4 shrink-0" aria-hidden /> : <span className="size-4 shrink-0" />}
                  {label}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {editing && <PlanForm plan={editing === 'new' ? undefined : editing} view={data} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={step !== null} onOpenChange={() => setStep(null)} title={step ? `${STEPS[step.to].title}: ${step.plan.name}` : ''} description={step && STEPS[step.to].text} confirmLabel={step ? STEPS[step.to].title : ''} harmless pending={change.isPending} onConfirm={() => change.mutate(step!)} />
    </div>
  );
}
