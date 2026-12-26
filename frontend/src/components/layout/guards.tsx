import { Clock3 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { toast } from 'sonner';
import { Logo, Mark } from '@/components/shared/Logo';
import { ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { useAuth, useSession } from '@/hooks/useAuth';
import { api, messageOf } from '@/lib/api';
import { plural } from '@/lib/format';
import { ADMIN_NAV, ORG_NAV } from '@/lib/navigation';
import { Unauthorized } from '@/pages/errors';
import { AppShell } from './AppShell';

export const homeOf = (session: { user: { isSuperAdmin: boolean }; organization: unknown }) => (session.user.isSuperAdmin && !session.organization ? '/admin' : '/app');

export const Splash = () => (
  <div role="status" aria-label="Loading" className="grid min-h-dvh place-items-center">
    <Mark className="size-10 animate-pulse" />
  </div>
);
/** Only addresses inside the app, so that a crafted link cannot send somebody elsewhere after signing in. */
export const safeNext = (next: string | null) => (next && /^\/(app|admin)(\/|\?|$)/.test(next) ? next : null);

export function RequireAuth() {
  const { session, loading, error, retry } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return <Splash />;
  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <ErrorState error={error} onRetry={retry} />
      </div>
    );
  }
  return session ? <Outlet /> : <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
}

export function SignedOutOnly() {
  const { session, loading } = useAuth();
  const { search } = useLocation();
  if (loading) return <Splash />;
  return session ? <Navigate to={safeNext(new URLSearchParams(search).get('next')) ?? homeOf(session)} replace /> : <Outlet />;
}

const ISSUES: Record<string, string> = {
  ORGANIZATION_SUSPENDED: 'This organization is suspended.',
  MEMBERSHIP_SUSPENDED: 'An administrator has suspended your access to this organization.',
};

/** Signed in, but without an organization that can be opened. */
function NoOrganization() {
  const { signOut, refresh } = useAuth();
  const { organizationIssue, organizations, supportEmail } = useSession();
  const others = organizations.filter((o) => o.available);
  const open = (organizationId: string) =>
    api
      .post('/auth/switch-organization', { organizationId })
      .then(refresh)
      .catch((error: unknown) => toast.error(messageOf(error)));
  return (
    <div className="mx-auto grid min-h-dvh max-w-md place-content-center gap-6 px-6">
      <Logo />
      <div className="grid gap-2">
        <h1 className="text-2xl font-bold">There is no organization to open</h1>
        <p className="text-muted-foreground">
          {ISSUES[organizationIssue ?? ''] ?? (others.length ? 'Choose one of your other organizations.' : 'You are not a member of an organization. Ask a colleague for an invitation.')} Questions? Write to{' '}
          <a className="text-primary font-medium underline-offset-4 hover:underline" href={`mailto:${supportEmail}`}>
            {supportEmail}
          </a>
          .
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {others.map((o) => (
          <Button key={o.id} onClick={() => void open(o.id)}>
            Open {o.name}
          </Button>
        ))}
        <Button variant={others.length ? 'outline' : 'default'} onClick={() => void refresh()}>
          Check again
        </Button>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

/** Says when the trial ends or that a payment is missing, on every page. */
function PlanNotice() {
  const { organization } = useSession();
  const [now] = useState(() => Date.now());
  if (!organization) return null;
  const { subscription, permissions } = organization;
  const days = subscription?.trialEndsAt ? Math.ceil((Date.parse(subscription.trialEndsAt) - now) / 86_400_000) : 0;
  const text = !subscription?.running
    ? 'There is no active plan. Your data is safe, and you can continue as soon as you choose a plan.'
    : subscription.status === 'past_due'
      ? 'The last payment for your plan did not go through.'
      : subscription.status === 'trialing' && days <= 14
        ? `Your trial of ${subscription.planName} ends in ${plural(days, 'day')}.`
        : null;
  if (!text) return null;
  return (
    <p className="bg-muted flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2 text-sm sm:px-6">
      <Clock3 className="text-warning size-4 shrink-0" aria-hidden /> {text}
      {permissions.includes('billing:manage') && (
        <Link to="/app/billing" className="text-primary focus-ring rounded-sm font-semibold hover:underline">
          Go to billing
        </Link>
      )}
    </p>
  );
}

export function OrgLayout() {
  const session = useSession();
  if (!session.organization) return session.user.isSuperAdmin ? <Navigate to="/admin" replace /> : <NoOrganization />;
  // Another organization is another set of pages, so nothing of the one before is kept.
  return <AppShell key={session.organization.id} nav={ORG_NAV} notice={<PlanNotice />} />;
}

export function AdminLayout() {
  const { user } = useSession();
  if (!user.isSuperAdmin) return <Unauthorized full />;
  return <AppShell nav={ADMIN_NAV} admin />;
}
