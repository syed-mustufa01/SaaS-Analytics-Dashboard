import { useMutation } from '@tanstack/react-query';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/api';
import { AuthLayout, TextLink } from './AuthLayout';

/** Waits for a click, because mail scanners open links and would use the token up. */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const verify = useMutation({ mutationFn: () => api.post('/auth/verify-email', { token }) });
  if (verify.isSuccess) {
    return (
      <AuthLayout title="Your address is confirmed">
        <div role="status" className="flex gap-3">
          <CircleCheck className="text-positive mt-0.5 size-5 shrink-0" aria-hidden />
          <p>Your account is ready. Log in to start your trial.</p>
        </div>
        <Button size="lg" asChild>
          <Link to="/login">Log in</Link>
        </Button>
      </AuthLayout>
    );
  }
  if (verify.isError || !token) {
    return (
      <AuthLayout title="This link does not work" footer={<TextLink to="/login">Log in to get a new link</TextLink>}>
        <div role="alert" className="flex gap-3">
          <CircleAlert className="text-destructive mt-0.5 size-5 shrink-0" aria-hidden />
          <p>{verify.isError ? messageOf(verify.error) : 'Part of the address is missing. Open the link from the email again.'}</p>
        </div>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Confirm your email address" description="One click, and your account is ready.">
      <Button size="lg" loading={verify.isPending} onClick={() => verify.mutate()}>
        Confirm my address
      </Button>
    </AuthLayout>
  );
}
