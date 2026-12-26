import { zodResolver } from '@hookform/resolvers/zod';
import { MailPlus, RotateCw, UserMinus, UserRoundCheck, UserRoundX, Users } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { AuditList } from '@/components/shared/AuditList';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { type Column, DataTable } from '@/components/shared/DataTable';
import { Field, Picker } from '@/components/shared/Field';
import { ClearFilters, SearchBox } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { RowMenu } from '@/components/shared/RowMenu';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DevLink } from '@/pages/auth/DevLink';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useOrg, useSession } from '@/hooks/useAuth';
import { useGet, useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { api, ApiError } from '@/lib/api';
import { ago, plural } from '@/lib/format';
import { emailField, showFormError } from '@/lib/forms';
import { ACCESS_STATUS, optionsOf, ROLES } from '@/lib/labels';
import type { AuditEntry, Invitation, Member, Permission, Role, RolesView } from '@/lib/types';

const ROLE_HINTS: Record<Role, string> = { org_admin: 'Can do everything, including billing and the team.', analyst: 'Sees all figures and reports, and changes nothing.', viewer: 'Sees the overview, sales and products.' };
const inviteSchema = z.object({ email: emailField, role: z.enum(['org_admin', 'analyst', 'viewer']) });

function InviteDialog({ onClose }: { onClose: () => void }) {
  const [link, setLink] = useState<string>();
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '', role: 'analyst' } });
  const [full, setFull] = useState('');
  const { errors } = form.formState;
  const invite = useSave((v: z.infer<typeof inviteSchema>) => api.post<{ devLink?: string }>('/invitations', v), {
    success: 'Invitation sent',
    onSuccess: ({ devLink }) => (devLink ? setLink(devLink) : onClose()),
    onError: (error) => (error instanceof ApiError && error.feature !== null ? setFull(error.message) : showFormError(form, error)),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite somebody</DialogTitle>
          <DialogDescription>They get an email with a link that works for seven days.</DialogDescription>
        </DialogHeader>
        {link ? (
          <>
            <DevLink link={link} />
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => invite.mutate(v))(e)}>
            {full && (
              <div role="alert" className="bg-warning/10 flex flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3 text-sm">
                {full}
                <Button size="sm" variant="outline" onClick={() => void navigate('/app/billing')}>
                  See plans
                </Button>
              </div>
            )}
            <Field label="Email address" error={errors.email?.message}>
              <Input type="email" autoComplete="off" {...form.register('email')} />
            </Field>
            <Controller control={form.control} name="role" render={({ field }) => <Field label="Role" hint={ROLE_HINTS[field.value]}><Picker value={field.value} onChange={field.onChange} options={optionsOf(ROLES)} /></Field>} />
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={invite.isPending}>
                Send invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Invitations() {
  const { data, error, refetch } = useGet<Invitation[]>('/invitations');
  const [revoking, setRevoking] = useState<Invitation | null>(null);
  const [link, setLink] = useState<string>();
  const resend = useSave((id: string) => api.post<{ devLink?: string }>(`/invitations/${id}/resend`), { success: 'Sent again with a new link', onSuccess: (r) => setLink(r.devLink) });
  const revoke = useSave((id: string) => api.delete(`/invitations/${id}`), { success: 'Invitation withdrawn', onSuccess: () => setRevoking(null) });
  return (
    <Panel title="Open invitations" flush>
      {error && !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="m-5 mt-0 h-16" />
      ) : data.length ? (
        <ul className="border-t text-sm">
          {data.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-5 py-3 last:border-0">
              <div className="grid min-w-0 flex-1">
                <span className="truncate font-medium">{i.email}</span>
                <span className="text-muted-foreground text-xs">
                  {ROLES[i.role]}, invited by {i.invitedBy} {ago(i.lastSentAt)}
                </span>
              </div>
              {i.expired && <Badge variant="warning">Expired</Badge>}
              <Button variant="outline" size="sm" loading={resend.isPending && resend.variables === i.id} onClick={() => resend.mutate(i.id)}>
                <RotateCw /> Resend
              </Button>
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setRevoking(i)}>
                Withdraw
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground px-5 pb-6 text-sm">Nobody is waiting for an answer.</p>
      )}
      {link && (
        <div className="px-5 pb-5">
          <DevLink link={link} />
        </div>
      )}
      <ConfirmDialog open={revoking !== null} onOpenChange={() => setRevoking(null)} title="Withdraw this invitation?" description={`The link sent to ${revoking?.email} stops working.`} confirmLabel="Withdraw" pending={revoke.isPending} onConfirm={() => revoke.mutate(revoking!.id)} />
    </Panel>
  );
}

function RolesPanel() {
  const { can, has } = useOrg();
  const { data } = useGet<RolesView>('/roles');
  const [draft, setDraft] = useState<Partial<Record<Role, Permission[]>>>({});
  const editable = can('org:manage') && has('custom_permissions');
  const save = useSave(async () => {
    for (const [key, permissions] of Object.entries(draft)) await api.put(`/roles/${key}`, { permissions });
  }, { success: 'Roles saved', onSuccess: () => setDraft({}) });
  if (!data) return <Skeleton className="h-96" />;
  const current = (key: Role) => draft[key] ?? data.roles.find((r) => r.key === key)!.permissions;
  const toggle = (key: Role, p: Permission) => setDraft({ ...draft, [key]: current(key).includes(p) ? current(key).filter((x) => x !== p) : [...current(key), p] });
  const dirty = Object.keys(draft).length > 0;
  return (
    <Panel
      title="What each role can do"
      description={editable ? 'Changes apply to everybody with the role, on their next click.' : has('custom_permissions') ? 'Administrators can adjust these.' : 'Adjusting these is part of the Enterprise plan.'}
      flush
      action={
        editable && (
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft(Object.fromEntries(data.roles.filter((r) => r.editable).map((r) => [r.key, r.defaults])))}>
              Defaults
            </Button>
            <Button size="sm" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
              Save roles
            </Button>
          </div>
        )
      }
    >
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Roles">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted border-y">
              <th scope="col" className="text-muted-foreground px-5 py-2.5 text-left text-xs font-semibold">
                Permission
              </th>
              {data.roles.map((r) => (
                <th key={r.key} scope="col" className="text-muted-foreground px-3 py-2.5 text-center text-xs font-semibold">
                  {r.key === 'org_admin' ? 'Admin' : r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.permissions.map((p) => (
              <tr key={p.key} className="border-b last:border-0">
                <th scope="row" className="px-5 py-2.5 text-left font-medium">
                  {p.label}
                </th>
                {data.roles.map((r) => (
                  <td key={r.key} className="px-3 py-2.5">
                    <Checkbox className="mx-auto disabled:opacity-50" aria-label={`${r.label}: ${p.label}`} checked={current(r.key).includes(p.key)} disabled={!editable || !r.editable || p.adminOnly} onCheckedChange={() => toggle(r.key, p.key)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function TeamActivity() {
  const { data, isPending } = useRows<AuditEntry[]>('/team/activity', { pageSize: 8 });
  return (
    <Panel title="Recent changes" flush>
      <AuditList rows={data?.data} loading={isPending} />
    </Panel>
  );
}

export default function Team() {
  const { can, date } = useOrg();
  const { user } = useSession();
  const list = useListState();
  const [inviting, setInviting] = useState(false);
  const [acting, setActing] = useState<{ kind: 'suspend' | 'activate' | 'remove'; member: Member } | null>(null);
  const { data, error, isPending, isPlaceholderData, refetch } = useGet<{ members: Member[]; seats: { used: number; limit: number | null } }>('/team', list.pick('q', 'role', 'status'));
  const manage = can('team:manage');
  const setRole = useSave(({ id, role }: { id: string; role: string }) => api.patch(`/team/${id}`, { role }), { success: 'Role changed' });
  const act = useSave(({ kind, member }: NonNullable<typeof acting>) => (kind === 'remove' ? api.delete(`/team/${member.id}`) : api.patch(`/team/${member.id}`, { status: kind === 'suspend' ? 'suspended' : 'active' })), {
    success: { suspend: 'Access suspended', activate: 'Access restored', remove: 'Removed from the team' }[acting?.kind ?? 'suspend'],
    onSuccess: () => setActing(null),
  });
  const name = acting?.member.name;
  const columns: Column<Member>[] = [
    {
      key: 'name',
      header: 'Member',
      cell: (m) => (
        <span className="flex items-center gap-3">
          <Avatar name={m.name} src={m.avatar} className="size-8 max-sm:hidden" />
          <span className="grid max-w-64 min-w-0 leading-tight">
            <span className="truncate font-semibold">
              {m.name}
              {m.userId === user.id && <span className="text-muted-foreground font-normal"> (you)</span>}
            </span>
            <span className="text-muted-foreground truncate text-xs">{m.email}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      cell: (m) =>
        manage && m.userId !== user.id ? (
          <Picker size="sm" className="w-48 max-sm:w-32" aria-label={`Role of ${m.name}`} value={m.role} onChange={(role) => role !== m.role && setRole.mutate({ id: m.id, role })} options={optionsOf(ROLES)} disabled={setRole.isPending} />
        ) : (
          ROLES[m.role]
        ),
    },
    { key: 'status', header: 'Status', cell: (m) => <StatusBadge of={ACCESS_STATUS} status={m.status} />, hide: 'sm' },
    { key: 'joinedAt', header: 'Joined', cell: (m) => date(m.joinedAt), hide: 'lg' },
    { key: 'last', header: 'Last active', cell: (m) => <span className="text-muted-foreground">{m.lastActiveAt ? ago(m.lastActiveAt) : 'Not lately'}</span>, hide: 'md' },
    ...(manage
      ? [
          {
            key: 'menu',
            header: '',
            align: 'right' as const,
            className: 'w-12',
            cell: (m: Member) =>
              m.userId !== user.id && (
                <RowMenu label={`Actions for ${m.name}`}>
                  <DropdownMenuItem onSelect={() => setActing({ kind: m.status === 'active' ? 'suspend' : 'activate', member: m })}>
                    {m.status === 'active' ? <UserRoundX /> : <UserRoundCheck />} {m.status === 'active' ? 'Suspend access' : 'Restore access'}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setActing({ kind: 'remove', member: m })}>
                    <UserMinus /> Remove
                  </DropdownMenuItem>
                </RowMenu>
              ),
          },
        ]
      : []),
  ];
  const seats = data?.seats;
  return (
    <div className="grid gap-5">
      <PageHeader title="Team" description={seats ? (seats.limit === null ? `${plural(seats.used, 'seat')} in use, unlimited in your plan` : `${seats.used} of ${plural(seats.limit, 'seat')} in use, open invitations included`) : 'Who can see and change your data'}>
        {manage && (
          <Button size="sm" onClick={() => setInviting(true)}>
            <MailPlus /> Invite
          </Button>
        )}
      </PageHeader>
      <section className="bg-card rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
          <SearchBox list={list} label="Search members" placeholder="Name or email" />
          <Picker size="sm" className="w-44" aria-label="Role" value={list.get('role')} onChange={(role) => list.set({ role })} all="All roles" options={optionsOf(ROLES)} />
          <Picker size="sm" className="w-36" aria-label="Status" value={list.get('status')} onChange={(status) => list.set({ status })} all="All statuses" options={optionsOf(ACCESS_STATUS)} />
          <ClearFilters list={list} keys={['q', 'role', 'status']} />
        </div>
        <DataTable label="Team members" columns={columns} rows={data?.members} rowKey={(m) => m.id} loading={isPending} stale={isPlaceholderData} error={error} onRetry={() => void refetch()} empty={<EmptyState icon={Users} title="Nobody matches" />} />
      </section>
      {manage && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Invitations />
          <TeamActivity />
        </div>
      )}
      <RolesPanel />
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
      <ConfirmDialog
        open={acting !== null}
        onOpenChange={() => setActing(null)}
        title={{ suspend: `Suspend ${name}?`, activate: `Restore access for ${name}?`, remove: `Remove ${name}?` }[acting?.kind ?? 'suspend']}
        description={{ suspend: 'They cannot open this organization until you restore their access. Their seat stays taken.', activate: 'They can open this organization again with the role they had.', remove: 'They lose access at once. What they recorded stays. To bring them back, invite them again.' }[acting?.kind ?? 'suspend']}
        confirmLabel={{ suspend: 'Suspend access', activate: 'Restore access', remove: 'Remove member' }[acting?.kind ?? 'suspend']}
        harmless={acting?.kind === 'activate'}
        pending={act.isPending}
        onConfirm={() => act.mutate(acting!)}
      />
    </div>
  );
}
