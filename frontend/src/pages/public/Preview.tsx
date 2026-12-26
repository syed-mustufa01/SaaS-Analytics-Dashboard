import { ArrowUp, Bell, Search } from 'lucide-react';
import { Mark } from '@/components/shared/Logo';
import { ORG_NAV } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/** Sample figures for the picture of the product. They belong to no company. */
const REVENUE = [38, 41, 39, 46, 44, 51, 49, 57, 55, 63, 66, 74];
const BEFORE = [31, 32, 35, 34, 38, 37, 41, 40, 44, 46, 47, 52];
const PLANS = [
  { name: 'Team', value: 46, color: 'var(--chart-1)' },
  { name: 'Business', value: 33, color: 'var(--chart-2)' },
  { name: 'Solo', value: 21, color: 'var(--chart-3)' },
];
const ORDERS = [
  ['SO-2214', 'Ada Moreno', '$1,240.00', 'Completed'],
  ['SO-2213', 'Jonas Lind', '$318.50', 'Completed'],
  ['SO-2212', 'Priya Raman', '$96.00', 'Pending'],
] as const;

const line = (values: number[], width: number, height: number) => values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * width).toFixed(1)} ${(height - ((v - 25) / 52) * height).toFixed(1)}`).join('');

/** The dashboard, drawn small. It is a picture, so it is hidden from screen readers and described by its caption. */
export function ProductPreview({ className }: { className?: string }) {
  return (
    <figure className={className}>
      <div aria-hidden className="bg-card text-foreground pointer-events-none flex overflow-hidden rounded-xl border text-[0.7rem] shadow-2xl select-none">
        <div className="bg-muted w-36 shrink-0 border-r p-3 max-md:hidden">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold">
            <Mark className="size-5" /> Tessaly
          </div>
          {ORG_NAV.slice(0, 2).map((g) => (
            <div key={g.label} className="mb-3 grid gap-0.5">
              {g.items.map((i) => (
                <span key={i.to} className={cn('flex items-center gap-2 rounded px-2 py-1.5 font-medium', i.to === '/app' ? 'bg-accent text-primary' : 'text-muted-foreground')}>
                  <i.icon className="size-3.5" /> {i.label}
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex h-10 items-center gap-3 border-b px-4">
            <span className="font-semibold">Overview</span>
            <span className="text-muted-foreground ml-auto flex w-32 items-center gap-1.5 rounded border px-2 py-1 max-sm:hidden">
              <Search className="size-3" /> Search
            </span>
            <Bell className="text-muted-foreground size-3.5 max-sm:ml-auto" />
            <span className="bg-primary text-primary-foreground grid size-5 place-items-center rounded-full text-[0.55rem] font-bold">AM</span>
          </div>
          <div className="grid gap-3 p-4">
            <div className="grid rounded-lg border sm:grid-cols-[1fr_9rem]">
              <div className="p-4">
                <p className="text-muted-foreground font-medium">Net revenue, last 12 months</p>
                <p className="figures mt-0.5 flex items-baseline gap-2 text-2xl font-bold tracking-tight">
                  $623,480
                  <span className="text-positive inline-flex items-center text-xs font-semibold">
                    <ArrowUp className="size-3" /> 24.1%
                  </span>
                </p>
                <svg viewBox="0 0 440 130" className="mt-3 h-auto w-full" preserveAspectRatio="none">
                  {[0, 1, 2, 3].map((i) => (
                    <line key={i} x1="0" x2="440" y1={i * 43 + 0.5} y2={i * 43 + 0.5} stroke="var(--chart-grid)" />
                  ))}
                  <path d={`${line(REVENUE, 440, 130)}L440 130L0 130Z`} fill="var(--chart-1)" opacity="0.1" />
                  <path d={line(BEFORE, 440, 130)} fill="none" stroke="var(--chart-rest)" strokeWidth="1.6" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                  <path d={line(REVENUE, 440, 130)} fill="none" stroke="var(--chart-1)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
              <dl className="grid content-stretch max-sm:grid-cols-3 max-sm:border-t sm:border-l">
                {[
                  ['MRR', '$48,920', '3.2%'],
                  ['Customers', '1,284', '5.7%'],
                  ['Retention', '96.4%', '0.6 pts'],
                ].map(([label, value, change]) => (
                  <div key={label} className="grid content-center gap-0.5 px-4 py-2.5 not-last:border-b max-sm:not-last:border-r max-sm:not-last:border-b-0">
                    <dt className="text-muted-foreground font-medium">{label}</dt>
                    <dd className="figures text-sm font-bold">{value}</dd>
                    <dd className="text-positive text-[0.65rem] font-semibold">+{change}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
              <div className="rounded-lg border max-sm:hidden">
                <p className="px-4 py-2.5 font-semibold">Latest orders</p>
                {ORDERS.map(([number, who, amount, status]) => (
                  <div key={number} className="flex items-center gap-3 border-t px-4 py-2">
                    <span className="font-medium">{number}</span>
                    <span className="text-muted-foreground truncate">{who}</span>
                    <span className="figures ml-auto font-semibold">{amount}</span>
                    <span className={cn('w-16 rounded px-1.5 py-0.5 text-center text-[0.6rem] font-semibold', status === 'Pending' ? 'bg-warning/12 text-warning' : 'bg-positive/12 text-positive')}>{status}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border p-4">
                <p className="mb-3 font-semibold">Revenue by plan</p>
                <div className="flex h-3 gap-0.5 overflow-hidden rounded-sm">
                  {PLANS.map((p) => (
                    <span key={p.name} style={{ width: `${p.value}%`, background: p.color }} />
                  ))}
                </div>
                <ul className="mt-3 grid gap-1.5">
                  {PLANS.map((p) => (
                    <li key={p.name} className="flex items-center gap-2">
                      <span className="size-2 rounded-[2px]" style={{ background: p.color }} /> {p.name}
                      <span className="figures ml-auto font-semibold">{p.value}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="text-navy-muted mt-3 text-xs">The overview page of Tessaly, shown with sample figures.</figcaption>
    </figure>
  );
}
