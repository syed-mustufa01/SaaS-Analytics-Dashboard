import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Field, PasswordInput } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { passwordField, showFormError } from '@/lib/forms';
import { AuthLayout, TextLink } from './AuthLayout';

const schema = z.object({ password: passwordField, again: z.string() }).refine((v) => v.password === v.again, { path: ['again'], message: 'The passwords are not the same.' });

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { password: '', again: '' } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async ({ password }) => {
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (error) {
      showFormError(form, error);
    }
  });
  if (done || !token) {
    return (
      <AuthLayout title={done ? 'Your password is changed' : 'This link is not complete'} footer={done ? undefined : <TextLink to="/forgot-password">Ask for a new link</TextLink>}>
        <p role="status">{done ? 'All devices were signed out. Log in with the new password.' : 'Open the link from the email again, or ask for a new one.'}</p>
        {done && (
          <Button size="lg" asChild>
            <Link to="/login">Log in</Link>
          </Button>
        )}
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Choose a new password" footer={<TextLink to="/forgot-password">Ask for a new link</TextLink>}>
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5">
        <Field label="New password" error={errors.password?.message} hint="At least 10 characters, with a letter and a number.">
          <PasswordInput autoComplete="new-password" {...form.register('password')} />
        </Field>
        <Field label="Repeat the password" error={errors.again?.message}>
          <PasswordInput autoComplete="new-password" {...form.register('again')} />
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Change password
        </Button>
      </form>
    </AuthLayout>
  );
}
