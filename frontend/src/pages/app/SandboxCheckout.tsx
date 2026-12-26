import { FlaskConical } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { PageSkeleton } from '@/components/layout/PageSkeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { ErrorState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { useRecord, useSave } from '@/hooks/useData';
import { useAuth, useOrg } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import type { Interval } from '@/lib/types';

/** Stands where Stripe's checkout page would be when the server runs without Stripe keys. Asks for no card. */
export default function SandboxCheckout() {
  const { checkoutId = '' } = useParams();
  const { date } = useOrg();
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const { data, error } = useRecord<{ plan: string; interval: Interval; amount: number; currency: string; trialEnd: string | null }>(`/billing/sandbox/${checkoutId}`);
  const complete = useSave(() => api.post(`/billing/sandbox/${checkoutId}`), {
    success: 'The simulated payment went through',
    onSuccess: () => void refresh().then(() => navigate('/app/billing', { replace: true })),
  });
  if (error && !complete.isSuccess) return <ErrorState error={error} className="rounded-lg border" />;
  if (!data) return <PageSkeleton />;
  return (
    <div className="mx-auto grid w-full max-w-md gap-6 py-6">
      <PageHeader title="Test checkout" description="With Stripe keys, Stripe's own payment page opens here." />
      <div className="bg-card grid gap-5 rounded-lg border p-6">
        <div className="flex items-baseline justify-between gap-4">
          <span className="font-semibold">Tessaly {data.plan}</span>
          <span className="figures text-xl font-bold">
            {money(data.amount, data.currency)} <span className="text-muted-foreground text-sm font-normal">per {data.interval}</span>
          </span>
        </div>
        {data.trialEnd && <p className="text-muted-foreground text-sm">The rest of your trial is kept. The first payment would be on {date(data.trialEnd)}.</p>}
        <p className="bg-warning/10 flex gap-2.5 rounded-md px-4 py-3 text-sm">
          <FlaskConical className="text-warning mt-0.5 size-4 shrink-0" aria-hidden /> This is a simulation. No card is needed and no money moves.
        </p>
        <div className="grid gap-2">
          <Button size="lg" loading={complete.isPending} onClick={() => complete.mutate()}>
            Simulate the payment
          </Button>
          <Button variant="ghost" onClick={() => void navigate('/app/billing?checkout=canceled', { replace: true })}>
            Go back
          </Button>
        </div>
      </div>
    </div>
  );
}
