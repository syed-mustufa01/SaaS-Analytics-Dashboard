import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { homeOf, safeNext } from '@/components/layout/guards';
import { Field, PasswordInput } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { api, ApiError, messageOf } from '@/lib/api';
import { emailField } from '@/lib/forms';
import { AuthLayout, TextLink } from './AuthLayout';
import { DevLink } from './DevLink';

const schema = z.object({ email: emailField, password: z.string().min(1, 'Enter your password.'), remember: z.boolean() });

export default function Login() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [resent, setResent] = useState<{ devLink?: string } | null>(null);
  const { register, handleSubmit, getValues, setValue, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '', remember: false } });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async (values) => {
    setProblem(null);
    setResent(null);
    try {
      await api.post('/auth/login', values);
      const session = await refresh();
      if (session) void navigate(safeNext(params.get('next')) ?? homeOf(session), { replace: true });
    } catch (error) {
      setProblem(error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', messageOf(error)));
    }
  });
  const resend = async () => {
    try {
      setResent(await api.post<{ devLink?: string }>('/auth/resend-verification', { email: getValues('email') }));
      setProblem(null);
    } catch (error) {
      setProblem(error as ApiError);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      description="Log in to see today's figures."
      footer={
        <>
          New here? <TextLink to="/register">Create an account</TextLink>
        </>
      }
    >
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5">
        {problem && (
          <div role="alert" className="bg-destructive/10 text-destructive grid gap-1 rounded-md px-4 py-3 text-sm font-medium">
            {problem.message}
            {problem.code === 'EMAIL_NOT_VERIFIED' && (
              <button type="button" onClick={() => void resend()} className="w-fit font-semibold underline underline-offset-4">
                Send the confirmation again
              </button>
            )}
          </div>
        )}
        {resent && (
          <div role="status" className="grid gap-2 text-sm">
            <p>We sent a new confirmation link. It works for 24 hours.</p>
            <DevLink link={resent.devLink} />
          </div>
        )}
        <Field label="Email address" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <PasswordInput autoComplete="current-password" {...register('password')} />
        </Field>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Checkbox id="remember" onCheckedChange={(v) => setValue('remember', v === true)} />
            <Label htmlFor="remember">Remember me</Label>
          </div>
          <span className="text-sm">
            <TextLink to="/forgot-password">Forgot password?</TextLink>
          </span>
        </div>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}
