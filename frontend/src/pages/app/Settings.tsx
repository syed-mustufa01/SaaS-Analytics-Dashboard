import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Lock } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useUnread } from '@/components/layout/NotificationsMenu';
import { THEMES } from '@/components/layout/ThemeToggle';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Field, PasswordInput, Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { PictureField } from '@/components/shared/PictureField';
import { EmptyState, ErrorState, UpgradeState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth, useOrg, useSession } from '@/hooks/useAuth';
import { useDownload, useGet, useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { useThemeChoice } from '@/hooks/useThemeChoice';
import { api, ApiError, messageOf } from '@/lib/api';
import { COUNTRY_OPTIONS } from '@/lib/countries';
import { CURRENCIES, DATE_FORMATS, formatDay } from '@/lib/format';
import { required, showFormError } from '@/lib/forms';
import type { AuditEntry, OrganizationSettings, Session } from '@/lib/types';
import { cn } from '@/lib/utils';

const ZONES = ['UTC', ...Intl.supportedValuesOf('timeZone').filter((z) => z !== 'UTC')];
type Preferences = Partial<Session['preferences']>;

function useSavePreferences() {
  const { refresh } = useAuth();
  return useSave((v: Preferences) => api.patch('/account/preferences', v), { success: 'Saved', onSuccess: () => void refresh() });
}

function General() {
  const { preferences } = useSession();
  const { theme, choose } = useThemeChoice();
  const { zone } = useOrg();
  const save = useSavePreferences();
  return (
    <div className="grid gap-5">
      <Panel title="Appearance">
        <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={theme === t.value}
              onClick={() => choose(t.value)}
              className={cn('focus-ring flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold', theme === t.value ? 'border-primary bg-accent text-primary' : 'hover:bg-muted')}
            >
              <t.icon className="size-4.5" aria-hidden /> {t.label}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Dates" description={`Days begin and end in ${zone.replaceAll('_', ' ')}, the time zone of your organization.`}>
        <Field label="Date format" className="max-w-xs">
          <Picker value={preferences.dateFormat} onChange={(v) => save.mutate({ dateFormat: v as (typeof DATE_FORMATS)[number] })} options={DATE_FORMATS.map((f) => ({ value: f, label: `${formatDay('2026-03-09', f)}` }))} />
        </Field>
      </Panel>
    </div>
  );
}

const orgSchema = z.object({
  name: required('Enter a name.', 100),
  industry: z.string().trim().max(80, 'Use at most 80 characters.'),
  website: z.string().trim().refine((v) => !v || /^https?:\/\/\S+\.\S+$/.test(v), 'Use an address like https://example.com.'),
  country: z.string(),
  currency: z.string(),
  timezone: z.string(),
});
function OrganizationForm({ data }: { data: OrganizationSettings }) {
  const { refresh } = useAuth();
  const form = useForm({ resolver: zodResolver(orgSchema), defaultValues: { name: data.name, industry: data.industry, website: data.website, country: data.country, currency: data.currency, timezone: data.timezone } });
  const { errors, isDirty } = form.formState;
  const { control, register } = form;
  const save = useSave((v: z.infer<typeof orgSchema>) => api.patch('/organization', v), {
    success: 'Organization saved',
    onSuccess: () => {
      form.reset(form.getValues());
      void refresh();
    },
    onError: (e) => showFormError(form, e),
  });
  const logo = useSave((v: string | null) => api.patch('/organization', { logo: v }), { success: 'Logo saved', onSuccess: () => void refresh() });
  return (
    <Panel title="Organization">
      <div className="grid gap-6">
        <PictureField square name={data.name} value={data.logo} pending={logo.isPending} onChange={(v) => logo.mutate(v)} />
        <form noValidate className="grid gap-5 sm:grid-cols-2" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
          <Field label="Name" error={errors.name?.message}>
            <Input {...register('name')} />
          </Field>
          <Field label="Industry" error={errors.industry?.message}>
            <Input {...register('industry')} />
          </Field>
          <Field label="Website" error={errors.website?.message}>
            <Input type="url" placeholder="https://" {...register('website')} />
          </Field>
          <Controller control={control} name="country" render={({ field }) => <Field label="Country"><Picker value={field.value} onChange={field.onChange} options={COUNTRY_OPTIONS} /></Field>} />
          <Controller
            control={control}
            name="currency"
            render={({ field }) => (
              <Field label="Currency" hint={data.currencyLocked ? 'Fixed, because amounts are already recorded and never converted.' : 'Can be changed until the first product or order.'}>
                <Picker value={field.value} onChange={field.onChange} disabled={data.currencyLocked} options={Object.entries(CURRENCIES).map(([value, label]) => ({ value, label: `${value}, ${label}` }))} />
              </Field>
            )}
          />
          <Controller
            control={control}
            name="timezone"
            render={({ field }) => (
              <Field label="Time zone" hint="Decides which day an order belongs to, also for past ones.">
                <Picker value={field.value} onChange={field.onChange} options={[...new Set([field.value, ...ZONES])].map((z) => ({ value: z, label: z.replaceAll('_', ' ') }))} />
              </Field>
            )}
          />
          <Button type="submit" className="w-fit" disabled={!isDirty} loading={save.isPending}>
            Save organization
          </Button>
        </form>
      </div>
    </Panel>
  );
}
function OrganizationTab() {
  const { has } = useOrg();
  const { data, error, refetch } = useGet<OrganizationSettings>('/organization');
  const download = useDownload();
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} className="rounded-lg border" />;
  if (!data) return <Skeleton className="h-96" />;
  const included = has('advanced_organization');
  return (
    <div className="grid gap-5">
      <OrganizationForm data={data} />
      <Panel title="Team permissions" description="Who can see and change what is set on the team page.">
        <Button variant="outline" size="sm" asChild>
          <Link to="/app/team">Open team and roles</Link>
        </Button>
      </Panel>
      <Panel title="Export everything" description="Customers, products, orders, transactions and subscriptions in one JSON file.">
        <Button variant="outline" size="sm" disabled={!included} loading={download.isPending} onClick={() => download.mutate({ path: '/organization/export' })}>
          {included ? <Download /> : <Lock />} Download data
        </Button>
        {!included && <p className="text-muted-foreground mt-2 text-xs">Part of the Enterprise plan. Lists can be downloaded as CSV with every plan.</p>}
      </Panel>
    </div>
  );
}

function NotificationTab() {
  const { preferences } = useSession();
  const { data } = useUnread();
  const save = useSavePreferences();
  const muted = save.isPending && save.variables.mutedNotifications ? save.variables.mutedNotifications : preferences.mutedNotifications;
  return (
    <Panel title="What you want to hear about" description="Notifications appear in Tessaly. You only get those your role allows." flush>
      {data ? (
        <ul className="border-t">
          {data.types.map((t) => (
            <li key={t.key} className="border-b last:border-0">
              <label className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-sm font-medium">
                {t.label}
                <Switch checked={!muted.includes(t.key)} onCheckedChange={(on) => save.mutate({ mutedNotifications: on ? muted.filter((m) => m !== t.key) : [...muted, t.key] })} />
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <Skeleton className="m-5 mt-0 h-72" />
      )}
    </Panel>
  );
}

const ACTIONS = { team: 'Team', customer: 'Customers', product: 'Products', sale: 'Orders', subscription: 'Subscriptions', billing: 'Billing', organization: 'Organization', export: 'Exports', auth: 'Sign-ins' };
function ActivityTab() {
  const { has, dateTime } = useOrg();
  const list = useListState();
  const included = has('advanced_organization');
  const { data, error, isPending, isPlaceholderData, refetch } = useRows<AuditEntry[]>('/organization/activity', { ...list.pick('q', 'action'), page: list.page }, included);
  if (!included) return <UpgradeState title="The activity log is part of the Enterprise plan" className="bg-card rounded-lg border" />;
  const columns: Column<AuditEntry>[] = [
    { key: 'summary', header: 'What happened', cell: (a) => <span className="grid leading-tight"><span className="font-medium">{a.summary}</span><span className="text-muted-foreground text-xs md:hidden">{a.actor}, {dateTime(a.createdAt)}</span></span> },
    { key: 'actor', header: 'Who', cell: (a) => <span className="whitespace-nowrap">{a.actor}</span>, hide: 'md' },
    { key: 'at', header: 'When', cell: (a) => <span className="text-muted-foreground whitespace-nowrap">{dateTime(a.createdAt)}</span>, hide: 'md' },
    { key: 'ip', header: 'Address', cell: (a) => <span className="text-muted-foreground">{a.ip || '–'}</span>, hide: 'xl' },
  ];
  return (
    <section className="bg-card rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
        <SearchBox list={list} label="Search the activity" placeholder="Person or action" />
        <Picker size="sm" className="w-40" aria-label="Area" value={list.get('action')} onChange={(action) => list.set({ action })} all="All areas" options={Object.entries(ACTIONS).map(([value, label]) => ({ value, label }))} />
        <ClearFilters list={list} keys={['q', 'action']} />
      </div>
      <DataTable label="Activity" columns={columns} rows={data?.data} meta={data?.meta} list={list} rowKey={(a) => a.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} empty={<EmptyState icon={Lock} title="Nothing found" />} />
    </section>
  );
}

function AccountTab() {
  const { refresh } = useAuth();
  const download = useDownload();
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const remove = useSave(() => api.post('/account/delete', { password }), {
    success: 'Your account is deleted',
    onSuccess: () => void refresh(),
    onError: (e) => setProblem(e instanceof ApiError && e.fields[0] ? e.fields[0].message : messageOf(e)),
  });
  return (
    <div className="grid gap-5">
      <Panel title="Your data" description="Your profile, settings, notifications and activity as a JSON file.">
        <Button variant="outline" size="sm" loading={download.isPending} onClick={() => download.mutate({ path: '/account/export' })}>
          {!download.isPending && <Download />} Download my data
        </Button>
      </Panel>
      <Panel title="Delete your account" description="Organizations in which you are the only member are deleted with all their records. In others, your work stays and your access ends.">
        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
          Delete my account
        </Button>
      </Panel>
      <ConfirmDialog
        open={deleting}
        onOpenChange={(open) => {
          setDeleting(open);
          setPassword('');
          setProblem('');
        }}
        title="Delete your account?"
        description="This cannot be undone. Download your data first if you still need it."
        confirmLabel="Delete my account"
        pending={remove.isPending}
        onConfirm={() => (password ? remove.mutate() : setProblem('Enter your password.'))}
      >
        <Field label="Your password" error={problem}>
          <PasswordInput
            value={password}
            autoComplete="current-password"
            onChange={(e) => {
              setPassword(e.target.value);
              setProblem('');
            }}
          />
        </Field>
      </ConfirmDialog>
    </div>
  );
}

export default function Settings() {
  const { can } = useOrg();
  const list = useListState();
  const tabs = [
    { key: 'general', label: 'General', body: <General /> },
    { key: 'notifications', label: 'Notifications', body: <NotificationTab /> },
    ...(can('org:manage') ? [{ key: 'organization', label: 'Organization', body: <OrganizationTab /> }] : []),
    ...(can('audit:read') ? [{ key: 'activity', label: 'Activity', body: <ActivityTab /> }] : []),
    { key: 'account', label: 'Account', body: <AccountTab /> },
  ];
  const tab = tabs.some((t) => t.key === list.get('tab')) ? list.get('tab') : 'general';
  return (
    <Tabs value={tab} onValueChange={(v) => list.set({ tab: v === 'general' ? null : v, q: null, action: null })} className="mx-auto grid w-full max-w-5xl gap-5">
      <PageHeader title="Settings">
        {can('billing:manage') && (
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/billing">Billing</Link>
          </Button>
        )}
        <Button variant="outline" size="sm" asChild>
          <Link to="/app/profile">Profile and password</Link>
        </Button>
      </PageHeader>
      <div className="relative overflow-x-auto">
        <TabsList aria-label="Settings">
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
  );
}
