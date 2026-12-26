import { Skeleton } from '@/components/ui/skeleton';
import { useDates } from '@/hooks/useAuth';
import type { AuditEntry } from '@/lib/types';

export function AuditList({ rows, loading }: { rows: Pick<AuditEntry, 'id' | 'actor' | 'summary' | 'createdAt'>[] | undefined; loading?: boolean }) {
  const { dateTime } = useDates();
  if (loading || !rows) return <Skeleton className="m-5 mt-0 h-40" />;
  if (!rows.length) return <p className="text-muted-foreground px-5 pb-6 text-sm">Nothing has happened yet.</p>;
  return (
    <ul className="border-t text-sm">
      {rows.map((r) => (
        <li key={r.id} className="grid gap-0.5 border-b px-5 py-2.5 last:border-0">
          <span className="break-words">{r.summary}</span>
          <span className="text-muted-foreground text-xs">
            {r.actor}, {dateTime(r.createdAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}
