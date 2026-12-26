import { axisMonth, monthName, percent } from '@/lib/format';
import type { CustomerAnalytics } from '@/lib/types';

/** One tile per cohort and month. The share is also written in each tile, so the color is not needed to read it. */
export function CohortGrid({ cohorts }: { cohorts: NonNullable<CustomerAnalytics['cohorts']> }) {
  const width = Math.max(...cohorts.map((c) => c.retained.length));
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Retention by cohort">
      <table className="w-full min-w-170 border-separate border-spacing-0.5 text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col" className="pr-3 pb-1 text-left font-semibold whitespace-nowrap">
              First paid
            </th>
            <th scope="col" className="pr-3 pb-1 text-right font-semibold">
              Customers
            </th>
            {Array.from({ length: width }, (_, i) => (
              <th key={i} scope="col" className="pb-1 text-center font-semibold">
                <span className="sr-only">Month </span>
                {i}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="figures">
          {cohorts.map((c) => (
            <tr key={c.cohort}>
              <th scope="row" className="pr-3 text-left font-medium whitespace-nowrap">
                {axisMonth(c.cohort)}
              </th>
              <td className="text-muted-foreground pr-3 text-right">{c.size}</td>
              {Array.from({ length: width }, (_, i) => {
                const share = c.retained[i];
                if (share === null || share === undefined) return <td key={i} />;
                return (
                  <td
                    key={i}
                    title={`${percent(share)} of the ${c.size} customers of ${monthName(c.cohort)} were still paying after ${i} months`}
                    className="h-8 min-w-10 rounded-[3px] text-center font-medium"
                    style={{ background: `color-mix(in oklab, var(--chart-1) ${Math.round(4 + share * 56)}%, var(--card))` }}
                  >
                    {percent(share, 0)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
