import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { Field, PasswordInput } from '@/components/shared/Field';
import { ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { showFormError } from '@/lib/forms';
import { AuthLayout, TextLink } from './AuthLayout';

interface InvitationView {
  email: string;
  organization: string;
  role: string;
  invitedBy: string;
  hasAccount: boolean;
}

export default function AcceptInvitation() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const { data, error } = useQuery({ queryKey: ['invitation', token], queryFn: () => api.post<InvitationView>('/auth/invitations/describe', { token }), retry: false, staleTime: Infinity });
  const form = useForm({ defaultValues: { name: '', password: '' } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    try {
      await api.post('/auth/invitations/accept', { token, ...values });
      await refresh();
      void navigate('/app', { replace: true });
    } catch (e) {
      showFormError(form, e);
    }
  });
  if (error) {
    return (
      <AuthLayout title="Invitation" footer={<TextLink to="/login">To the login</TextLink>}>
        <ErrorState error={error} />
      </AuthLayout>
    );
  }
  if (!data) {
    return (
      <AuthLayout title="Invitation">
        <Skeleton className="h-40" />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title={`Join ${data.organization}`} description={`${data.invitedBy} invited ${data.email} as ${data.role}.`}>
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5">
        {!data.hasAccount && (
          <Field label="Your name" error={errors.name?.message}>
            <Input autoComplete="name" {...form.register('name')} />
          </Field>
        )}
        <Field label={data.hasAccount ? 'Your Tessaly password' : 'Choose a password'} error={errors.password?.message} hint={data.hasAccount ? 'You already have an account with this address.' : 'At least 10 characters, with a letter and a number.'}>
          <PasswordInput autoComplete={data.hasAccount ? 'current-password' : 'new-password'} {...form.register('password')} />
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Accept the invitation
        </Button>
      </form>
    </AuthLayout>
  );
}
