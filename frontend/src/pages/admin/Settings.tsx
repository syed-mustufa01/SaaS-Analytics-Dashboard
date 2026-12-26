import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { Field, Picker } from '@/components/shared/Field';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { useGet, useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { emailField, showFormError } from '@/lib/forms';
import type { Plan, PlatformSettings } from '@/lib/types';

const schema = z.object({
  registrationOpen: z.boolean(),
  trialPlanKey: z.string().min(1),
  trialDays: z.string().regex(/^([1-9]|[1-8]\d|90)$/, 'From 1 to 90 days.'),
  supportEmail: emailField,
  banner: z.string().trim().max(200, 'Use at most 200 characters.'),
});

function SettingsForm({ settings, plans }: { settings: PlatformSettings; plans: Plan[] }) {
  const { refresh } = useAuth();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { registrationOpen: settings.registrationOpen, trialPlanKey: settings.trialPlanKey, trialDays: String(settings.trialDays), supportEmail: settings.supportEmail, banner: settings.banner } });
  const { errors, isDirty } = form.formState;
  const save = useSave((v: z.infer<typeof schema>) => api.put('/admin/settings', { ...v, trialDays: Number(v.trialDays) }), {
    success: 'Settings saved',
    onSuccess: () => {
      form.reset(form.getValues());
      void refresh();
    },
    onError: (e) => showFormError(form, e),
  });
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
      <Panel title="Registration">
        <div className="grid gap-5 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="registrationOpen"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-4 text-sm font-medium sm:col-span-2">
                <span className="grid">
                  New organizations can register
                  <span className="text-muted-foreground font-normal">Invitations to existing organizations always work.</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </label>
            )}
          />
          <Controller control={form.control} name="trialPlanKey" render={({ field }) => <Field label="Plan of the trial"><Picker value={field.value} onChange={field.onChange} options={plans.filter((p) => p.status !== 'archived').map((p) => ({ value: p.key, label: p.name }))} /></Field>} />
          <Field label="Length of the trial in days" error={errors.trialDays?.message}>
            <Input inputMode="numeric" {...form.register('trialDays')} />
          </Field>
        </div>
      </Panel>
      <Panel title="Messages">
        <div className="grid gap-5">
          <Field label="Support address" error={errors.supportEmail?.message} hint="Shown to people who cannot open their organization.">
            <Input type="email" {...form.register('supportEmail')} />
          </Field>
          <Field label="Banner" error={errors.banner?.message} hint="Shown at the top of every page for everybody. Leave empty for none.">
            <Input {...form.register('banner')} />
          </Field>
        </div>
      </Panel>
      <Button type="submit" className="w-fit" disabled={!isDirty} loading={save.isPending}>
        Save settings
      </Button>
    </form>
  );
}

export default function Settings() {
  const settings = useGet<PlatformSettings>('/admin/settings');
  const plans = useGet<{ plans: Plan[] }>('/admin/plans');
  const error = settings.error ?? plans.error;
  if (error) return <ErrorState error={error} onRetry={() => void Promise.all([settings.refetch(), plans.refetch()])} className="rounded-lg border" />;
  if (!settings.data || !plans.data) return <PageSkeleton />;
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5">
      <PageHeader title="Platform settings" />
      <SettingsForm settings={settings.data} plans={plans.data.plans} />
    </div>
  );
}
