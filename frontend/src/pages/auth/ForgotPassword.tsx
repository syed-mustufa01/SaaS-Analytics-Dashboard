import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { emailField, showFormError } from '@/lib/forms';
import { AuthLayout, TextLink } from './AuthLayout';
import { DevLink } from './DevLink';

export default function ForgotPassword() {
  const [sent, setSent] = useState<{ devLink?: string } | null>(null);
  const form = useForm({ resolver: zodResolver(z.object({ email: emailField })), defaultValues: { email: '' } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    try {
      setSent(await api.post('/auth/forgot-password', values));
    } catch (error) {
      showFormError(form, error);
    }
  });
  return (
    <AuthLayout title="Reset your password" description={sent ? undefined : 'Enter your email address, and we will send you a link.'} footer={<TextLink to="/login">Back to the login</TextLink>}>
      {sent ? (
        <div role="status" className="grid gap-4">
          <p>If there is an account for this address, a link is on its way. It works for one hour.</p>
          <DevLink link={sent.devLink} />
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5">
          <Field label="Email address" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...form.register('email')} />
          </Field>
          <Button type="submit" size="lg" loading={isSubmitting}>
            Send the link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
