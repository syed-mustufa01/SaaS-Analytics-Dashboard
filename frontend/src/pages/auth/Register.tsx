import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, PasswordInput, Picker } from '@/components/shared/Field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { COUNTRIES, COUNTRY_OPTIONS } from '@/lib/countries';
import { emailField, passwordField, required, showFormError } from '@/lib/forms';
import { AuthLayout, TextLink } from './AuthLayout';
import { DevLink } from './DevLink';

const schema = z.object({
  name: required('Enter your name.', 80),
  email: emailField,
  organization: required('Enter the name of your organization.', 100),
  country: z.string().min(1, 'Choose a country.'),
  password: passwordField,
});
const region = () => {
  const code = navigator.language.split('-')[1]?.toUpperCase() ?? '';
  return code in COUNTRIES ? code : '';
};

export default function Register() {
  const [sent, setSent] = useState<{ email: string; devLink?: string } | null>(null);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', organization: '', country: region(), password: '' } });
  const { register, control, handleSubmit, formState } = form;
  const { errors, isSubmitting } = formState;
  const submit = handleSubmit(async (values) => {
    try {
      setSent(await api.post('/auth/register', { ...values, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' }));
    } catch (error) {
      showFormError(form, error);
    }
  });

  if (sent) {
    return (
      <AuthLayout title="Confirm your email address" footer={<TextLink to="/login">Back to the login</TextLink>}>
        <div role="status" className="grid gap-4">
          <MailCheck className="text-primary size-9" strokeWidth={1.5} aria-hidden />
          <p>
            We sent a link to <strong className="break-words">{sent.email}</strong>. Open it within 24 hours to start your trial.
          </p>
          <DevLink link={sent.devLink} />
        </div>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      title="Start your free trial"
      description="14 days of the Professional plan. No card needed."
      footer={
        <>
          Already have an account? <TextLink to="/login">Log in</TextLink>
        </>
      }
    >
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5">
        <Field label="Your name" error={errors.name?.message}>
          <Input autoComplete="name" {...register('name')} />
        </Field>
        <Field label="Work email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field label="Organization" error={errors.organization?.message}>
          <Input autoComplete="organization" {...register('organization')} />
        </Field>
        <Controller
          control={control}
          name="country"
          render={({ field }) => (
            <Field label="Country" error={errors.country?.message}>
              <Picker value={field.value} onChange={field.onChange} options={COUNTRY_OPTIONS} placeholder="Choose a country" />
            </Field>
          )}
        />
        <Field label="Password" error={errors.password?.message} hint="At least 10 characters, with a letter and a number.">
          <PasswordInput autoComplete="new-password" {...register('password')} />
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting}>
          Create account
        </Button>
        <p className="text-muted-foreground text-xs">
          By creating an account you agree to the <TextLink to="/terms">terms</TextLink> and the <TextLink to="/privacy">privacy policy</TextLink>.
        </p>
      </form>
    </AuthLayout>
  );
}
