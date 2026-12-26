import { CircleAlert, Lock, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useOrg } from '@/hooks/useAuth';
import { ApiError, messageOf } from '@/lib/api';
import { cn } from '@/lib/utils';

export function EmptyState({ icon: Icon, title, children, action, className }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-1 px-6 py-12 text-center', className)}>
      <Icon className="text-muted-foreground mb-2 size-7" strokeWidth={1.5} aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <p className="text-muted-foreground max-w-sm text-sm">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Says what a larger plan would open, and leads there if this person may change the plan. */
export function UpgradeState({ title = 'Your plan does not include this', children, className }: { title?: string; children?: ReactNode; className?: string }) {
  const { can, org } = useOrg();
  const billing = can('billing:manage');
  return (
    <EmptyState
      icon={Lock}
      title={title}
      className={className}
      action={
        billing && (
          <Button asChild>
            <Link to="/app/billing">See plans</Link>
          </Button>
        )
      }
    >
      {children ?? `You are on ${org.entitlements.planName}.`} {!billing && 'Ask an administrator of your organization to change the plan.'}
    </EmptyState>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  if (error instanceof ApiError && error.feature !== null) return <UpgradeState className={className}>{error.message}</UpgradeState>;
  return (
    <div role="alert" className={className}>
      <EmptyState
        icon={CircleAlert}
        title="This could not be loaded"
        action={
          onRetry && (
            <Button variant="outline" onClick={onRetry}>
              Try again
            </Button>
          )
        }
      >
        {messageOf(error)}
      </EmptyState>
    </div>
  );
}
