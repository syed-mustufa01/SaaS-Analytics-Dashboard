import { Check } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/shared/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useGet } from '@/hooks/useData';
import { moneyRound } from '@/lib/format';
import type { Interval, Plan, PublicPlans } from '@/lib/types';
import { cn } from '@/lib/utils';

export const usePlans = () => useGet<PublicPlans>('/plans');

export function IntervalSwitch({ value, onChange, saving }: { value: Interval; onChange: (value: Interval) => void; saving?: number }) {
  return (
    <div role="radiogroup" aria-label="Billing interval" className="bg-secondary inline-flex rounded-lg p-1">
      {(['month', 'year'] as const).map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          onClick={() => onChange(i)}
          className={cn('focus-ring flex h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors', value === i ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}
        >
          {i === 'month' ? 'Monthly' : 'Yearly'}
          {i === 'year' && saving ? <span className="text-positive text-xs">save {saving}%</span> : null}
        </button>
      ))}
    </div>
  );
}
export const priceOf = (plan: Plan, interval: Interval) => (interval === 'year' ? plan.priceAnnual : plan.priceMonthly);
export const savingOf = (plans: Plan[]) => Math.max(0, ...plans.map((p) => Math.floor((1 - p.priceAnnual / (p.priceMonthly * 12 || Infinity)) * 100)));

/** The prices come from the database, so a change in the admin panel shows here at once. */
export function PlanCards() {
  const { data, error, refetch } = usePlans();
  const [interval, setInterval] = useState<Interval>('month');
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  return (
    <div className="grid justify-items-center gap-8">
      <IntervalSwitch value={interval} onChange={setInterval} saving={data && savingOf(data.plans)} />
      <div className="grid w-full overflow-hidden rounded-xl border max-lg:divide-y lg:auto-cols-fr lg:grid-flow-col lg:divide-x">
        {(data?.plans ?? [null, null, null]).map((plan, i) =>
          plan ? (
            <section key={plan.id} className={cn('flex flex-col gap-6 p-7', plan.featured ? 'bg-accent/60' : 'bg-card')}>
              <div className="grid gap-1.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold">{plan.name}</h3>
                  {plan.featured && <Badge variant="accent">Used in the trial</Badge>}
                </div>
                <p className="text-muted-foreground min-h-10 text-sm">{plan.description}</p>
              </div>
              {plan.intervals.includes(interval) ? (
                <p className="figures flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tracking-tight">{moneyRound(priceOf(plan, interval), plan.currency)}</span>
                  <span className="text-muted-foreground text-sm">per {interval}</span>
                </p>
              ) : (
                <p className="text-muted-foreground flex h-10 items-end text-sm">Not available {interval === 'year' ? 'yearly' : 'monthly'}.</p>
              )}
              <Button variant={plan.featured ? 'default' : 'outline'} asChild>
                <Link to="/register">Start free trial</Link>
              </Button>
              <ul className="grid gap-2.5 text-sm">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex gap-2.5">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" strokeWidth={2.5} aria-hidden /> {h}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <div key={i} className="grid gap-5 p-7">
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-10 w-36" />
              <Skeleton className="h-10" />
              <Skeleton className="h-40" />
            </div>
          ),
        )}
      </div>
      {data && <p className="text-muted-foreground text-center text-sm">Every new account starts with {data.trialDays} days of the Professional plan. No card is needed for the trial.</p>}
    </div>
  );
}
