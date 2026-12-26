import { Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { count } from '@/lib/format';
import { LIMIT_LABELS } from '@/lib/labels';
import type { Feature, LimitKey } from '@/lib/types';
import { ClosingCall, FAQ, Heading, Questions, Section } from './Landing';
import { PlanCards, usePlans } from './Plans';

const Mark = ({ on }: { on: boolean }) =>
  on ? (
    <>
      <Check className="text-primary mx-auto size-4.5" strokeWidth={2.5} aria-hidden />
      <span className="sr-only">Included</span>
    </>
  ) : (
    <>
      <Minus className="text-muted-foreground/60 mx-auto size-4.5" aria-hidden />
      <span className="sr-only">Not included</span>
    </>
  );

/** Reads the same plan records that decide access on the server. */
function Comparison() {
  const { data } = usePlans();
  if (!data) return null;
  const row = (key: string, label: string, cell: (i: number) => ReactNode) => (
    <tr key={key} className="border-b">
      <th scope="row" className="py-3.5 pr-4 text-left font-medium">
        {label}
      </th>
      {data.plans.map((p, i) => (
        <td key={p.id} className="figures px-2 py-3.5 text-center">
          {cell(i)}
        </td>
      ))}
    </tr>
  );
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-md text-sm">
        <thead>
          <tr className="border-foreground/70 border-b-2">
            <th scope="col" className="w-2/5 pb-3 text-left">
              <span className="sr-only">Included</span>
            </th>
            {data.plans.map((p) => (
              <th key={p.id} scope="col" className="px-2 pb-3 text-base font-bold">
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.entries(LIMIT_LABELS) as [LimitKey, string][]).map(([key, label]) =>
            row(key, label, (i) => {
              const limit = data.plans[i]!.limits[key];
              return limit === null ? 'Unlimited' : count(limit);
            }),
          )}
          {(Object.entries(data.features) as [Feature, string][]).map(([key, label]) => row(key, label, (i) => <Mark on={data.plans[i]!.features.includes(key)} />))}
        </tbody>
      </table>
    </div>
  );
}

export default function Pricing() {
  usePageTitle('Pricing');
  return (
    <>
      <Section>
        <Heading as="h1" title="Simple prices, per organization" className="mx-auto text-center">
          Pay monthly, or yearly for the price of ten months.
        </Heading>
        <PlanCards />
      </Section>
      <div className="bg-muted border-y">
        <Section>
          <Heading title="Compare the plans" />
          <Comparison />
        </Section>
      </div>
      <Section>
        <div className="grid gap-x-16 lg:grid-cols-[1fr_1.6fr]">
          <Heading title="About paying" />
          <Questions items={[FAQ[0], FAQ[2], FAQ[4]]} />
        </div>
      </Section>
      <ClosingCall />
    </>
  );
}
