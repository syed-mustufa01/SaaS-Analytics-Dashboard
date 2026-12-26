import { zodResolver } from '@hookform/resolvers/zod';
import { Megaphone } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Pagination } from '@/components/shared/DataTable';
import { Field, Picker } from '@/components/shared/Field';
import { PageHeader } from '@/components/shared/PageHeader';
import { Panel } from '@/components/shared/Panel';
import { EmptyState, ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDates } from '@/hooks/useAuth';
import { useRows, useSave } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { required, showFormError } from '@/lib/forms';
import type { Announcement } from '@/lib/types';

const AUDIENCES = { admins: 'Organization administrators', everyone: 'Everybody' };
const schema = z.object({ title: required('Enter a title.', 160), body: required('Enter a message.', 600), audience: z.enum(['admins', 'everyone']) });

export default function Announcements() {
  const list = useListState();
  const { dateTime } = useDates();
  const { data, error, refetch } = useRows<Announcement[]>('/admin/announcements', { page: list.page });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { title: '', body: '', audience: 'admins' } });
  const { errors } = form.formState;
  const send = useSave((v: z.infer<typeof schema>) => api.post('/admin/announcements', v), { success: 'Announcement sent', onSuccess: () => form.reset(), onError: (e) => showFormError(form, e) });
  return (
    <div className="grid gap-5">
      <PageHeader title="Announcements" description="Send a notification to the people who use Tessaly" />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="New announcement">
          <form noValidate className="grid gap-5" onSubmit={(e) => void form.handleSubmit((v) => send.mutate(v))(e)}>
            <Controller control={form.control} name="audience" render={({ field }) => <Field label="To"><Picker value={field.value} onChange={field.onChange} options={Object.entries(AUDIENCES).map(([value, label]) => ({ value, label }))} /></Field>} />
            <Field label="Title" error={errors.title?.message}>
              <Input {...form.register('title')} />
            </Field>
            <Field label="Message" error={errors.body?.message} hint="It appears among their notifications and cannot be taken back.">
              <Textarea rows={4} {...form.register('body')} />
            </Field>
            <Button type="submit" className="w-fit" loading={send.isPending}>
              Send announcement
            </Button>
          </form>
        </Panel>
        <Panel title="Sent" flush>
          {error && !data ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : !data ? (
            <Skeleton className="m-5 mt-0 h-40" />
          ) : data.data.length ? (
            <>
              <ul className="border-t text-sm">
                {data.data.map((a) => (
                  <li key={a.id} className="grid gap-1 border-b px-5 py-3.5 last:border-0">
                    <span className="font-semibold">{a.title}</span>
                    <span className="break-words">{a.body}</span>
                    <span className="text-muted-foreground text-xs">
                      {AUDIENCES[a.audience]}, {plural(a.recipients, 'person', 'people')}, {a.sentBy}, {dateTime(a.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
              {data.meta.pages > 1 && <Pagination meta={data.meta} onPage={(page) => list.set({ page: page === 1 ? null : page })} />}
            </>
          ) : (
            <EmptyState icon={Megaphone} title="Nothing sent yet" />
          )}
        </Panel>
      </div>
    </div>
  );
}
