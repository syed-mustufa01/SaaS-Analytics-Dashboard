import { zodResolver } from '@hookform/resolvers/zod';
import { Laptop, Smartphone } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, PasswordInput } from '@/components/shared/Field';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { PictureField } from '@/components/shared/PictureField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth, useDates, useSession } from '@/hooks/useAuth';
import { useGet, useSave } from '@/hooks/useData';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import { passwordField, required, showFormError } from '@/lib/forms';

interface DeviceSession {
  id: string;
  current: boolean;
  userAgent: string;
  ip: string;
  startedAt: string;
  lastUsedAt: string;
}
/** "Firefox on Windows" instead of the long line a browser sends. */
export function describeDevice(agent: string) {
  const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'A browser';
  const system = /iPhone|iPad/.test(agent) ? 'iOS' : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows' : /Mac OS/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : '';
  return { name: system ? `${browser} on ${system}` : browser, mobile: /iPhone|iPad|Android/.test(agent) };
}

const profileSchema = z.object({ name: required('Enter your name.', 80), jobTitle: z.string().trim().max(80, 'Use at most 80 characters.') });
function ProfileForm() {
  const { user } = useSession();
  const { refresh } = useAuth();
  const form = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name, jobTitle: user.jobTitle } });
  const { errors, isDirty } = form.formState;
  const save = useSave((v: z.infer<typeof profileSchema>) => api.patch('/account/profile', v), {
    success: 'Profile saved',
    onSuccess: () => {
      form.reset(form.getValues());
      void refresh();
    },
    onError: (e) => showFormError(form, e),
  });
  const picture = useSave((avatar: string | null) => api.patch('/account/profile', { avatar }), { success: 'Picture saved', onSuccess: () => void refresh() });
  return (
    <Panel title="About you" description="Your team sees this">
      <div className="grid gap-6">
        <PictureField name={user.name} value={user.avatar} pending={picture.isPending} onChange={(v) => picture.mutate(v)} />
        <form noValidate className="grid gap-5 sm:grid-cols-2" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
          <Field label="Name" error={errors.name?.message}>
            <Input autoComplete="name" {...form.register('name')} />
          </Field>
          <Field label="Job title" error={errors.jobTitle?.message}>
            <Input autoComplete="organization-title" {...form.register('jobTitle')} />
          </Field>
          <Field label="Email address" hint="The address you log in with." className="sm:col-span-2">
            <Input value={user.email} readOnly className="bg-muted" />
          </Field>
          <Button type="submit" className="w-fit" disabled={!isDirty} loading={save.isPending}>
            Save profile
          </Button>
        </form>
      </div>
    </Panel>
  );
}

const passwordSchema = z
  .object({ currentPassword: z.string().min(1, 'Enter your password.'), newPassword: passwordField, again: z.string() })
  .refine((v) => v.newPassword === v.again, { path: ['again'], message: 'The passwords are not the same.' });
function PasswordForm() {
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '', again: '' } });
  const { errors } = form.formState;
  const save = useSave(({ currentPassword, newPassword }: z.infer<typeof passwordSchema>) => api.post('/account/password', { currentPassword, newPassword }), {
    success: 'Password changed. Other devices were signed out.',
    onSuccess: () => form.reset(),
    onError: (e) => showFormError(form, e),
  });
  return (
    <Panel title="Password">
      <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => save.mutate(v))(e)}>
        <Field label="Current password" error={errors.currentPassword?.message}>
          <PasswordInput autoComplete="current-password" {...form.register('currentPassword')} />
        </Field>
        <Field label="New password" error={errors.newPassword?.message} hint="At least 10 characters, with a letter and a number.">
          <PasswordInput autoComplete="new-password" {...form.register('newPassword')} />
        </Field>
        <Field label="Repeat the new password" error={errors.again?.message}>
          <PasswordInput autoComplete="new-password" {...form.register('again')} />
        </Field>
        <Button type="submit" className="w-fit" loading={save.isPending}>
          Change password
        </Button>
      </form>
    </Panel>
  );
}

function Sessions() {
  const { date } = useDates();
  const { data } = useGet<DeviceSession[]>('/auth/sessions');
  const end = useSave((id: string) => api.delete(`/auth/sessions/${id}`), { success: 'Device signed out' });
  const others = useSave(() => api.post('/auth/sessions/revoke-others'), { success: 'All other devices were signed out' });
  return (
    <Panel
      title="Where you are signed in"
      flush
      action={
        data &&
        data.length > 1 && (
          <Button variant="outline" size="sm" loading={others.isPending} onClick={() => others.mutate()}>
            Sign out all others
          </Button>
        )
      }
    >
      {!data ? (
        <Skeleton className="m-5 mt-0 h-24" />
      ) : (
        <ul className="max-h-96 overflow-y-auto border-t text-sm">
          {data.map((s) => {
            const device = describeDevice(s.userAgent);
            const Icon = device.mobile ? Smartphone : Laptop;
            return (
              <li key={s.id} className="flex items-center gap-3 border-b px-5 py-3 last:border-0">
                <Icon className="text-muted-foreground size-5 shrink-0" strokeWidth={1.6} aria-hidden />
                <div className="grid min-w-0 flex-1">
                  <span className="font-medium">{device.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {s.ip}, since {date(s.startedAt)}, used {ago(s.lastUsedAt)}
                  </span>
                </div>
                {s.current ? (
                  <Badge variant="positive">This device</Badge>
                ) : (
                  <Button variant="ghost" size="sm" className="text-muted-foreground" loading={end.isPending && end.variables === s.id} onClick={() => end.mutate(s.id)}>
                    Sign out
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export default function Profile() {
  const { user, organization } = useSession();
  const { date } = useDates();
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-5">
      <PageHeader title="Profile" description={`${user.isSuperAdmin && !organization ? 'Super admin' : organization?.roleLabel}, with Tessaly since ${date(user.createdAt)}`} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <ProfileForm />
          <Sessions />
        </div>
        <PasswordForm />
      </div>
    </div>
  );
}
