import { cn } from '@/lib/utils';

/** Small drawings for the feature sections, made from the same parts as the product. All values are samples. */
const MOVES = [
  { up: 34, more: 10, down: 12 },
  { up: 28, more: 14, down: 9 },
  { up: 41, more: 9, down: 16 },
  { up: 37, more: 18, down: 11 },
  { up: 46, more: 15, down: 13 },
  { up: 52, more: 21, down: 10 },
];
export const MovementFigure = () => (
  <svg viewBox="0 0 360 200" className="h-auto w-full" aria-hidden>
    <line x1="0" x2="360" y1="150" y2="150" stroke="var(--input)" />
    {MOVES.map((m, i) => (
      <g key={i} transform={`translate(${22 + i * 56} 0)`}>
        <rect width="28" y={150 - m.up * 1.6} height={m.up * 1.6 - 1} rx="3" fill="var(--chart-1)" />
        <rect width="28" y={150 - (m.up + m.more) * 1.6 - 1} height={m.more * 1.6} rx="3" fill="var(--chart-3)" />
        <rect width="28" y="152" height={m.down * 1.8} rx="3" fill="var(--chart-2)" />
      </g>
    ))}
  </svg>
);

const COHORTS = [
  [100, 97, 95, 92, 91, 89],
  [100, 96, 93, 91, 90],
  [100, 98, 96, 95],
  [100, 95, 93],
  [100, 97],
  [100],
];
export const CohortFigure = () => (
  <div className="figures grid gap-1" aria-hidden>
    {COHORTS.map((row, i) => (
      <div key={i} className="grid grid-cols-6 gap-1">
        {row.map((v, j) => (
          <span key={j} className="grid h-9 place-items-center rounded-[4px] text-xs font-semibold" style={{ background: `color-mix(in oklab, var(--chart-1) ${Math.max(8, (v - 86) * 4)}%, var(--card))` }}>
            {v}%
          </span>
        ))}
      </div>
    ))}
  </div>
);

export const ReportFigure = () => (
  <div className="relative mx-auto w-full max-w-xs" aria-hidden>
    <div className="bg-secondary absolute inset-x-6 -top-3 h-20 rounded-md border" />
    <div className="bg-card relative grid gap-4 rounded-md border p-6 shadow-lg">
      <div>
        <p className="text-sm font-bold">Monthly business summary</p>
        <p className="text-muted-foreground text-xs">Compared with the month before</p>
      </div>
      <div className="grid grid-cols-3 gap-3 border-y py-3">
        {[
          ['Revenue', '$41.2K'],
          ['New customers', '38'],
          ['MRR', '$48.9K'],
        ].map(([l, v]) => (
          <div key={l}>
            <p className="text-muted-foreground text-[0.65rem]">{l}</p>
            <p className="figures text-sm font-bold">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex h-20 items-end gap-1.5">
        {[42, 55, 38, 61, 70, 48, 66, 82, 58, 74, 90, 68].map((h, i) => (
          <span key={i} className="flex-1 rounded-t-[2px]" style={{ height: `${h}%`, background: 'var(--chart-1)' }} />
        ))}
      </div>
      <div className="grid gap-1.5">
        {['w-full', 'w-11/12', 'w-4/5'].map((w) => (
          <span key={w} className={cn('bg-secondary h-1.5 rounded', w)} />
        ))}
      </div>
    </div>
  </div>
);

export const RolesFigure = () => (
  <div className="bg-card overflow-hidden rounded-lg border text-sm" aria-hidden>
    {[
      ['See the overview and sales', true, true, true],
      ['See revenue and customers', true, true, false],
      ['Edit orders and customers', true, false, false],
      ['Change the plan', true, false, false],
    ].map(([label, ...marks], row) => (
      <div key={row} className="grid grid-cols-[1fr_repeat(3,3.5rem)] items-center border-t px-4 py-3 first:border-0 max-sm:grid-cols-[1fr_repeat(3,2.2rem)]">
        <span className="font-medium">{label}</span>
        {marks.map((m, i) => (
          <span key={i} className="grid place-items-center">
            <span className={cn('size-3.5 rounded-[3px]', m ? 'bg-primary' : 'bg-secondary')} />
          </span>
        ))}
      </div>
    ))}
    <div className="bg-muted text-muted-foreground grid grid-cols-[1fr_repeat(3,3.5rem)] border-t px-4 py-2 text-center text-xs font-medium max-sm:grid-cols-[1fr_repeat(3,2.2rem)]">
      <span />
      <span>Admin</span>
      <span>Analyst</span>
      <span>Viewer</span>
    </div>
  </div>
);
