import { domAnimation, LazyMotion, m } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { usePageTitle } from '@/hooks/usePageTitle';
import { cn } from '@/lib/utils';
import { CohortFigure, MovementFigure, ReportFigure, RolesFigure } from './Figures';
import { PlanCards } from './Plans';
import { ProductPreview } from './Preview';

const FEATURES: { title: string; body: string; points: string[]; figure: ReactNode }[] = [
  {
    title: 'See what moved your recurring revenue',
    body: 'Every change of a subscription is kept as new, expansion, contraction or churned revenue. You see at once whether growth comes from new customers or from the ones you have.',
    points: ['MRR and ARR on any day', 'Net new MRR by month', 'A forecast that shows its uncertainty'],
    figure: <MovementFigure />,
  },
  {
    title: 'Know which customers stay',
    body: 'Cohorts group customers by the month of their first payment, and show the share that still pays every month after it.',
    points: ['Monthly retention and churn', 'Cohorts over twelve months', 'Average revenue and lifetime value'],
    figure: <CohortFigure />,
  },
  {
    title: 'Hand over a report, not a screenshot',
    body: 'Ten reports cover sales, products, customers, revenue and churn. Choose a period, check the preview and download a PDF for the meeting or a CSV for the spreadsheet.',
    points: ['Monthly and annual summaries', 'Every figure matches the dashboard', 'CSV files open safely in Excel'],
    figure: <ReportFigure />,
  },
  {
    title: 'Give each person the right view',
    body: 'Administrators, analysts and viewers see different pages. The server checks each request, so hidden also means closed.',
    points: ['Invitations by email', 'Adjustable roles on Enterprise', 'A log of who changed what'],
    figure: <RolesFigure />,
  },
];

const BENEFITS = [
  { title: 'One ledger', body: 'Charts, tables and reports read the same transactions, so two pages never disagree about a number.' },
  { title: 'Yesterday next to today', body: 'Each figure comes with the period before it. Three weeks of January are compared with three weeks of December.' },
  { title: 'Your day, your currency', body: 'Days begin and end in your time zone, and amounts are added up in whole cents.' },
];

const METRICS = [
  ['Revenue', 'Gross and net revenue', 'Refunds', 'Growth', 'By plan, customer and country'],
  ['Subscriptions', 'MRR and ARR', 'Expansion and contraction', 'Churned MRR', 'Trials and late payments'],
  ['Sales', 'Orders by status', 'Average order value', 'By product and category', 'Failed payments'],
  ['Customers', 'New customers', 'Churn and retention', 'Cohorts', 'Lifetime value'],
] as const;

export const FAQ = [
  ['Do I need a card for the trial?', 'No. The trial starts when you confirm your email address. When it ends, your data stays where it is until you choose a plan.'],
  ['How do my sales get into Tessaly?', 'You can add orders by hand or import a CSV file. The import checks every row first and tells you what is wrong before anything is stored.'],
  ['Can I change or cancel my plan?', 'Yes, at any time on the billing page. An upgrade counts at once. After a cancellation you keep the plan until the end of the period you paid for.'],
  ['Who can see our data?', 'Only people you invite, within the role you give them. Every record belongs to one organization, and the server checks that on each request.'],
  ['Where are card details kept?', 'At Stripe. Tessaly sends you to Stripe to pay and never sees or stores a card number.'],
  ['Can we take our data with us?', 'Lists and reports can be downloaded as CSV. Enterprise administrators can also export everything as one file.'],
] as const;

export function Section({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={className}>
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">{children}</div>
    </section>
  );
}
export const Heading = ({ title, children, className, as: Level = 'h2' }: { title: string; children?: ReactNode; className?: string; as?: 'h1' | 'h2' }) => (
  <div className={cn('mb-10 grid max-w-2xl gap-3 lg:mb-14', className)}>
    <Level className="text-3xl leading-tight font-bold sm:text-4xl">{title}</Level>
    {children && <p className="text-muted-foreground text-lg">{children}</p>}
  </div>
);
export const Questions = ({ items }: { items: readonly (readonly [string, string])[] }) => (
  <div className="divide-y border-y">
    {items.map(([question, answer]) => (
      <details key={question} className="group">
        <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-5 text-base font-semibold [&::-webkit-details-marker]:hidden">
          {question}
          <ChevronDown className="text-muted-foreground size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <p className="text-muted-foreground max-w-prose pb-6">{answer}</p>
      </details>
    ))}
  </div>
);
export const ClosingCall = () => (
  <section className="bg-navy border-navy-line border-b text-white">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-4 py-16 sm:px-6">
      <div className="grid max-w-xl gap-2">
        <h2 className="text-3xl leading-tight font-bold">Bring one month of sales and look around</h2>
        <p className="text-navy-muted">The trial has every page of the Professional plan, and ends by itself.</p>
      </div>
      <Button variant="light" size="lg" asChild>
        <Link to="/register">
          Start free trial <ArrowRight />
        </Link>
      </Button>
    </div>
  </section>
);

export function Landing() {
  usePageTitle('');
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  return (
    <>
      <section className="bg-navy relative overflow-hidden text-white">
        <Tiles />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-14 pb-14 sm:px-6 lg:pt-20">
          <div className="grid max-w-3xl gap-5">
            <h1 className="text-4xl leading-[1.08] font-bold sm:text-5xl lg:text-[3.6rem]">Know what your business earned, and why</h1>
            <p className="text-navy-muted max-w-xl text-lg">Tessaly brings orders, subscriptions and customers together, so you can see what grows, what slips and what to do next.</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Button variant="light" size="lg" asChild>
                <Link to="/register">
                  Start free trial <ArrowRight />
                </Link>
              </Button>
              <Button variant="light-outline" size="lg" asChild>
                <Link to="/features">See the features</Link>
              </Button>
            </div>
            <p className="text-navy-muted text-sm">14 days of Professional. No card needed.</p>
          </div>
          <LazyMotion features={domAnimation}>
          <m.div initial={still ? false : { opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
            <ProductPreview />
          </m.div>
          </LazyMotion>
        </div>
      </section>

      <Section>
        <Heading title="Numbers that agree with each other" />
        <dl className="grid gap-8 md:grid-cols-3 md:gap-0 md:divide-x">
          {BENEFITS.map((b) => (
            <div key={b.title} className="grid content-start gap-2 md:px-8 md:first:pl-0 md:last:pr-0">
              <dt className="text-lg font-bold">{b.title}</dt>
              <dd className="text-muted-foreground">{b.body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="bg-muted border-y">
        <Section>
          <div className="grid gap-20 lg:gap-28">
            {FEATURES.map((f, i) => (
              <div key={f.title} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
                <div className="grid gap-4">
                  <h2 className="text-2xl leading-tight font-bold sm:text-3xl">{f.title}</h2>
                  <p className="text-muted-foreground text-lg">{f.body}</p>
                  <ul className="mt-1 grid gap-2">
                    {f.points.map((p) => (
                      <li key={p} className="flex items-center gap-3 font-medium">
                        <span className="bg-primary size-2 rounded-[2px]" aria-hidden /> {p}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={cn('min-w-0', i % 2 === 1 && 'lg:order-first')}>{f.figure}</div>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <Section>
        <Heading title="What you can measure">All of it for any period you choose, compared with the one before.</Heading>
        <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {METRICS.map(([title, ...items]) => (
            <div key={title}>
              <h3 className="border-primary border-b-2 pb-3 text-lg font-bold">{title}</h3>
              <ul className="divide-y">
                {items.map((i) => (
                  <li key={i} className="py-2.5">
                    {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <div className="bg-muted border-y">
        <Section id="pricing">
          <Heading title="A plan for each stage" className="mx-auto text-center">
            Start small and move up when you need more. Prices are per organization.
          </Heading>
          <PlanCards />
        </Section>
      </div>

      <Section id="faq">
        <div className="grid gap-x-16 lg:grid-cols-[1fr_1.6fr]">
          <Heading title="Questions people ask first" />
          <Questions items={FAQ} />
        </div>
      </Section>
      <ClosingCall />
    </>
  );
}

/** A quiet field of tiles behind the hero, denser towards the right. */
const Tiles = () => (
  <svg className="absolute inset-y-0 right-0 h-full max-lg:opacity-50" viewBox="0 0 480 720" preserveAspectRatio="xMaxYMin slice" aria-hidden>
    {[
      [300, 0, 1], [360, 0, 0.7], [420, 0, 1], [420, 60, 0.8], [360, 60, 0.35], [240, 60, 0.4], [420, 120, 0.6], [300, 120, 0.5], [180, 0, 0.35], [360, 180, 0.6], [420, 240, 0.4], [300, 240, 0.25], [240, 180, 0.2], [420, 360, 0.3],
    ].map(([x, y, o]) => (
      <rect key={`${x}-${y}`} x={x} y={y} width="58" height="58" rx="6" fill="var(--navy-raised)" opacity={o} />
    ))}
  </svg>
);
