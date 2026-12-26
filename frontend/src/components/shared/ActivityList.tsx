import { ArrowDownRight, ArrowUpRight, type LucideIcon, Repeat, ShoppingCart, UserPlus, UserRoundX } from 'lucide-react';
import { Link } from 'react-router';
import { useOrg } from '@/hooks/useAuth';
import { ago } from '@/lib/format';
import type { Activity } from '@/lib/types';
import { cn } from '@/lib/utils';

const KINDS: Record<Activity['kind'], { icon: LucideIcon; text: string; tone?: string }> = {
  registered: { icon: UserPlus, text: 'became a customer' },
  order: { icon: ShoppingCart, text: 'placed an order' },
  new: { icon: Repeat, text: 'started to pay for a subscription', tone: 'text-positive' },
  reactivation: { icon: Repeat, text: 'came back', tone: 'text-positive' },
  expansion: { icon: ArrowUpRight, text: 'moved to a larger plan', tone: 'text-positive' },
  contraction: { icon: ArrowDownRight, text: 'moved to a smaller plan', tone: 'text-warning' },
  churn: { icon: UserRoundX, text: 'canceled a subscription', tone: 'text-destructive' },
};

export function ActivityList({ items, single }: { items: Activity[]; /** On the page of one customer, the name is left out. */ single?: boolean }) {
  const { money } = useOrg();
  return (
    <ul className="border-t">
      {items.map((a, i) => {
        const { icon: Icon, text, tone } = KINDS[a.kind];
        return (
          <li key={i} className="flex items-center gap-3 border-b px-5 py-2.5 text-sm last:border-0">
            <Icon className={cn('size-4 shrink-0', tone ?? 'text-muted-foreground')} aria-hidden />
            <div className="grid min-w-0 flex-1">
              <span className="truncate">
                {single ? (
                  <span className="font-medium">{text[0]!.toUpperCase() + text.slice(1)}</span>
                ) : (
                  <>
                    <Link to={`/app/customers/${a.customerId}`} className="focus-ring rounded-sm font-medium hover:underline">
                      {a.customer}
                    </Link>{' '}
                    {text}
                  </>
                )}
              </span>
              <span className="text-muted-foreground text-xs">
                {a.detail && `${a.detail}, `}
                {ago(a.at)}
              </span>
            </div>
            {a.amount !== null && (
              <span className="figures font-semibold">
                {a.kind !== 'order' && a.amount > 0 && '+'}
                {a.amount < 0 && '−'}
                {money(Math.abs(a.amount))}
                {a.kind !== 'order' && <span className="text-muted-foreground font-normal"> MRR</span>}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
