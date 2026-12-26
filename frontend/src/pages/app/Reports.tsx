import { FileDown, FileText, Lock } from 'lucide-react';
import { useState } from 'react';
import { CHART, ValueTable } from '@/components/charts/ChartPanel';
import { RankBars } from '@/components/charts/Shares';
import { BarTrend, LineTrend, type Row } from '@/components/charts/TimeCharts';
import { Change } from '@/components/shared/Change';
import { Field, Picker } from '@/components/shared/Field';
import { RangePicker } from '@/components/shared/Filters';
import { PageHeader } from '@/components/shared/PageHeader';
import { ErrorState, UpgradeState } from '@/components/shared/States';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useOrg } from '@/hooks/useAuth';
import { useDownload, useGet } from '@/hooks/useData';
import { useListState } from '@/hooks/useListState';
import { rangeOf } from '@/hooks/useRange';
import { COUNTRY_OPTIONS } from '@/lib/countries';
import { count, dayIn, formatDay, monthName, percent } from '@/lib/format';
import type { CellFormat, Report, ReportSection } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Narrowing by country or category only makes sense for orders. */
const FILTERABLE = ['sales', 'products'];

function useCells(currencyMoney: (v: number | null) => string) {
  const { format } = useOrg();
  return (value: string | number | null, kind: CellFormat) => {
    if (value === null) return '–';
    if (kind === 'money') return currencyMoney(value as number);
    if (kind === 'number') return count(value as number);
    if (kind === 'percent') return percent(value as number);
    if (kind === 'date') return formatDay(value as string, format);
    if (kind === 'month') return monthName(value as string);
    return String(value);
  };
}

function SectionChart({ section, cell, by }: { section: ReportSection; cell: ReturnType<typeof useCells>; by: 'day' | 'week' | 'month' }) {
  const { moneyShort } = useOrg();
  const { chart, columns, rows } = section;
  if (!chart || !rows.length) return null;
  const [first] = chart.y;
  const y = columns.find((c) => c.key === first)!;
  const format = (v: number) => cell(v, y.format);
  if (chart.x !== 'date') {
    const data = rows.slice(0, 8).map((r) => ({ key: String(r[chart.x]), name: String(r[chart.x]), value: Number(r[first!]) }));
    return <RankBars data={data} format={format} />;
  }
  const monthly = columns.find((c) => c.key === 'date')?.format === 'month';
  const Chart = chart.kind === 'line' ? LineTrend : BarTrend;
  return (
    <Chart
      data={rows as unknown as Row[]}
      series={chart.y.map((key, i) => ({ key, label: columns.find((c) => c.key === key)!.label, color: CHART[i]! }))}
      by={monthly ? 'month' : by}
      height={190}
      format={format}
      axisFormat={y.format === 'money' ? moneyShort : format}
      title={(d) => cell(d, monthly ? 'month' : 'date')}
    />
  );
}

function Preview({ report, stale }: { report: Report; stale: boolean }) {
  const { money, format, dateTime } = useOrg();
  const cell = useCells(money);
  return (
    <article className={cn('bg-card rounded-lg border transition-opacity', stale && 'opacity-55')} aria-label="Preview">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b px-6 py-6">
        <div>
          <h2 className="text-xl font-bold">{report.title}</h2>
          <p className="text-muted-foreground text-sm">
            {report.organization}, {formatDay(report.range.from, format)} to {formatDay(report.range.to, format)}
          </p>
          {report.filters.length > 0 && <p className="text-muted-foreground text-sm">Only {report.filters.join(', ')}</p>}
        </div>
        <p className="text-muted-foreground text-xs">Created {dateTime(report.generatedAt)}</p>
      </header>
      <dl className="bg-border grid grid-cols-2 gap-px border-b lg:grid-cols-4">
        {report.figures.map((f) => (
          <div key={f.label} className="bg-card px-6 py-4">
            <dt className="text-muted-foreground text-xs font-medium">{f.label}</dt>
            <dd className="figures text-lg font-bold">{cell(f.value, f.format)}</dd>
            {f.change !== undefined && (
              <dd>
                <Change value={f.change} />
              </dd>
            )}
          </div>
        ))}
      </dl>
      <div className="divide-y">
        {report.sections.map((s) => (
          <section key={s.title} className="grid gap-4 px-6 py-6">
            <div>
              <h3 className="font-semibold">{s.title}</h3>
              {s.note && <p className="text-muted-foreground text-sm">{s.note}</p>}
            </div>
            {s.rows.length ? (
              <>
                <SectionChart section={s} cell={cell} by={report.range.granularity} />
                <ValueTable label={s.title} className="max-h-96" table={{ rows: s.rows, columns: s.columns.map((c) => ({ key: c.key, label: c.label, format: (v: string | number | null) => cell(v ?? null, c.format) })) }} />
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Nothing recorded in this period.</p>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}

export default function Reports() {
  const { can, has, zone } = useOrg();
  const list = useListState();
  const download = useDownload();
  const [format, setFormat] = useState<'pdf' | 'csv' | null>(null);
  const { data: types, error: typesError, refetch } = useGet<{ type: string; title: string; included: boolean }[]>('/reports/types');
  const { data: categories } = useGet<string[]>('/products/categories', undefined, can('products:read'));
  const today = dayIn(zone, new Date());
  const type = list.get('type') || types?.[0]?.type || '';
  const chosen = types?.find((t) => t.type === type);
  const month = list.get('month') || today.slice(0, 7);
  const year = list.get('year') || today.slice(0, 4);
  const narrow = FILTERABLE.includes(type) && has('advanced_filtering');
  const query = { type, ...(type === 'monthly' ? { month } : type === 'annual' ? { year } : rangeOf(list)), ...(narrow ? list.pick('country', 'category') : {}) };
  const { data: report, error, isPlaceholderData, refetch: again } = useGet<Report>('/reports/preview', query, Boolean(chosen?.included));
  const save = (kind: 'pdf' | 'csv') => {
    setFormat(kind);
    download.mutate({ path: `/reports/${kind}`, query });
  };
  const years = Array.from({ length: 6 }, (_, i) => String(Number(today.slice(0, 4)) - i));

  return (
    <div className="grid gap-5">
      <PageHeader title="Reports" description="Choose a report, check it here, and download it for others">
        {(['csv', 'pdf'] as const).map((kind) => (
          <Button key={kind} size="sm" variant={kind === 'pdf' ? 'default' : 'outline'} disabled={!chosen?.included || !has(kind === 'pdf' ? 'pdf_export' : 'csv_export') || download.isPending || !report} loading={download.isPending && format === kind} onClick={() => save(kind)}>
            {has(kind === 'pdf' ? 'pdf_export' : 'csv_export') ? <FileDown /> : <Lock />} {kind.toUpperCase()}
          </Button>
        ))}
      </PageHeader>
      {typesError && !types ? (
        <ErrorState error={typesError} onRetry={() => void refetch()} className="rounded-lg border" />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[16rem_1fr]">
          <div className="grid gap-5 lg:sticky lg:top-20">
            <div className="lg:hidden">
              <Field label="Report">
                <Picker value={type} onChange={(v) => list.set({ type: v })} options={(types ?? []).map((t) => ({ value: t.type, label: t.title }))} />
              </Field>
            </div>
            <ul className="grid gap-0.5 max-lg:hidden" aria-label="Reports">
              {(types ?? Array.from({ length: 8 }, () => null)).map((t, i) =>
                t ? (
                  <li key={t.type}>
                    <button
                      type="button"
                      aria-pressed={t.type === type}
                      onClick={() => list.set({ type: t.type })}
                      className={cn('focus-ring flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium transition-colors', t.type === type ? 'bg-accent text-primary' : 'text-muted-foreground hover:bg-secondary hover:text-foreground')}
                    >
                      <FileText className="size-4 shrink-0" strokeWidth={1.9} aria-hidden /> {t.title}
                      {!t.included && <Lock className="ml-auto size-3.5" aria-label="Not in your plan" />}
                    </button>
                  </li>
                ) : (
                  <Skeleton key={i} className="h-9" />
                ),
              )}
            </ul>
            <div className="grid gap-3 border-t pt-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
              {type === 'monthly' ? (
                <Field label="Month">
                  <Input type="month" value={month} max={today.slice(0, 7)} onChange={(e) => list.set({ month: e.target.value })} />
                </Field>
              ) : type === 'annual' ? (
                <Field label="Year">
                  <Picker value={year} onChange={(v) => list.set({ year: v })} options={years.map((y) => ({ value: y, label: y }))} />
                </Field>
              ) : (
                <div className="grid gap-2">
                  <span className="text-sm font-medium">Period</span>
                  <RangePicker list={list} />
                </div>
              )}
              {narrow && (
                <>
                  <Field label="Country">
                    <Picker value={list.get('country')} onChange={(country) => list.set({ country })} all="All countries" options={COUNTRY_OPTIONS} />
                  </Field>
                  {categories && (
                    <Field label="Category">
                      <Picker value={list.get('category')} onChange={(category) => list.set({ category })} all="All categories" options={categories.map((c) => ({ value: c, label: c }))} />
                    </Field>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="min-w-0">
            {chosen && !chosen.included ? (
              <UpgradeState title={`${chosen.title} needs a larger plan`} className="bg-card rounded-lg border" />
            ) : error && !report ? (
              <ErrorState error={error} onRetry={() => void again()} className="bg-card rounded-lg border" />
            ) : report ? (
              <Preview report={report} stale={isPlaceholderData} />
            ) : types && !types.length ? (
              <p className="text-muted-foreground rounded-lg border py-16 text-center text-sm">Your role does not include any report.</p>
            ) : (
              <Skeleton className="h-[36rem]" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
