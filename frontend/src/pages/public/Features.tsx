import { ChartNoAxesCombined, FileChartColumn, type LucideIcon, Repeat, ShieldCheck, ShoppingCart, Users } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ClosingCall, Heading, Section } from './Landing';

const GROUPS: { icon: LucideIcon; title: string; body: string; items: [string, string][] }[] = [
  {
    icon: ChartNoAxesCombined,
    title: 'Revenue',
    body: 'How much came in, how much went back, and how much will come again.',
    items: [
      ['MRR movement', 'New, expansion, contraction and churned revenue, month by month.'],
      ['History', 'Months, quarters and years next to each other, with growth.'],
      ['Forecast', 'An estimate for the next three months with its range, from your last twelve.'],
      ['Payment status', 'What succeeded, what is pending and what failed.'],
    ],
  },
  {
    icon: ShoppingCart,
    title: 'Sales',
    body: 'Every order with its items, payments and refunds.',
    items: [
      ['Breakdowns', 'By product, category, country, customer and day.'],
      ['Refunds', 'Full or partial, recorded with a reason and deducted from net revenue.'],
      ['Import', 'CSV files are checked row by row. The same order is never imported twice.'],
      ['Export', 'The list you filtered is the list you download.'],
    ],
  },
  {
    icon: Users,
    title: 'Customers',
    body: 'One page for each customer, from the first order to the latest note.',
    items: [
      ['Profiles', 'Orders, subscriptions, payments and activity together.'],
      ['Notes', 'What your team should know, visible only inside.'],
      ['Retention', 'Monthly retention and cohorts by first payment.'],
      ['Status', 'Active, trial, churned, inactive or suspended.'],
    ],
  },
  {
    icon: Repeat,
    title: 'Subscriptions',
    body: 'The recurring side of your business.',
    items: [
      ['Plans and trials', 'Monthly and yearly plans with trials of any length.'],
      ['Changes', 'Upgrades and downgrades update MRR on the same day.'],
      ['Late payments', 'See who is past due before they churn.'],
      ['Reasons', 'Keep why somebody left, and find the pattern.'],
    ],
  },
  {
    icon: FileChartColumn,
    title: 'Reports',
    body: 'Ten ready reports with preview, PDF and CSV.',
    items: [
      ['Business summaries', 'For a month, a year or your own dates.'],
      ['Specialist reports', 'Sales, revenue, products, acquisition, retention, subscriptions and churn.'],
      ['Filters', 'Narrow sales reports to a country or a category.'],
      ['Consistency', 'Reports use the same calculations as the pages.'],
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Team and control',
    body: 'Work together without opening everything to everybody.',
    items: [
      ['Roles', 'Administrator, analyst and viewer, adjustable on Enterprise.'],
      ['Notifications', 'New customers, failed payments and milestones, each of them optional.'],
      ['Activity log', 'Who changed what, and when.'],
      ['Sessions', 'See where you are signed in, and sign out other devices.'],
    ],
  },
];

export default function Features() {
  usePageTitle('Features');
  return (
    <>
      <Section>
        <Heading as="h1" title="Everything you need to read your business" className="lg:mb-20">
          From a single order to the yearly report, in one application.
        </Heading>
        <div className="grid gap-16">
          {GROUPS.map((g) => (
            <section key={g.title} className="grid gap-8 border-t pt-10 lg:grid-cols-[1fr_2fr]">
              <div className="grid content-start gap-3">
                <g.icon className="text-primary size-7" strokeWidth={1.7} aria-hidden />
                <h2 className="text-2xl font-bold">{g.title}</h2>
                <p className="text-muted-foreground max-w-xs">{g.body}</p>
              </div>
              <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
                {g.items.map(([title, body]) => (
                  <div key={title} className="grid content-start gap-1">
                    <dt className="font-semibold">{title}</dt>
                    <dd className="text-muted-foreground">{body}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Section>
      <ClosingCall />
    </>
  );
}
