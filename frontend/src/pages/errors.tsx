import type { ReactNode } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Logo } from '@/components/shared/Logo';
import { Button } from '@/components/ui/button';
import { usePageTitle } from '@/hooks/usePageTitle';
import { cn } from '@/lib/utils';

/** The five tiles of the logo, with one out of place. */
const Loose = () => (
  <svg viewBox="0 0 64 64" className="mb-2 size-16" aria-hidden>
    <path className="fill-primary" d="M8 10h28v13H8zM22 27h13v28H22z" />
    <path className="fill-primary/45" d="M39 10h13v13H39z" />
    <path className="fill-primary/25" d="M42 34l12 5-5 12-12-5z" />
  </svg>
);

function Message({ title, children, actions, full }: { title: string; children: ReactNode; actions: ReactNode; full?: boolean }) {
  usePageTitle(title);
  return (
    <div className={cn('flex flex-col', full ? 'min-h-dvh' : 'min-h-[60dvh]')}>
      {full && (
        <Link to="/" className="focus-ring m-6 w-fit rounded-md">
          <Logo />
        </Link>
      )}
      <div className="m-auto grid max-w-md justify-items-start gap-3 px-6 py-12">
        <Loose />
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-muted-foreground">{children}</p>
        <div className="mt-2 flex flex-wrap gap-2">{actions}</div>
      </div>
    </div>
  );
}

export const NotFound = ({ inside }: { inside?: boolean }) => (
  <Message
    title="This page does not exist"
    full={!inside}
    actions={
      <Button asChild>
        <Link to={inside ? '/app' : '/'}>{inside ? 'To the overview' : 'To the home page'}</Link>
      </Button>
    }
  >
    The address may be mistyped, or the page has moved.
  </Message>
);

export const Unauthorized = ({ full }: { full?: boolean }) => (
  <Message
    title="You do not have access to this page"
    full={full}
    actions={
      <Button asChild>
        <Link to="/app">Back to your organization</Link>
      </Button>
    }
  >
    Your role does not include it. If you need it for your work, ask an administrator to change your role.
  </Message>
);

/** Catches errors of the page itself, so that a fault never leaves an empty screen. */
export function AppError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  const outdated = error instanceof Error && /dynamically imported module|Importing a module script|preload/i.test(error.message);
  if (!outdated) console.error(error);
  return (
    <Message
      title={outdated ? 'A new version is available' : 'Something broke on this page'}
      full
      actions={
        <>
          <Button onClick={() => location.reload()}>Reload the page</Button>
          <Button variant="outline" asChild>
            <a href="/">To the home page</a>
          </Button>
        </>
      }
    >
      {outdated ? 'Tessaly was updated while you had it open. Reload to continue.' : 'Your data is not affected. Reload the page, and if it happens again, please tell support what you were doing.'}
    </Message>
  );
}
