import { FlaskConical, X } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

export const PEOPLE = [
  { label: 'Admin', hint: 'Organization admin', email: 'owner@halcyon.example', home: '/app' },
  { label: 'Analyst', hint: 'Analyst', email: 'analyst@halcyon.example', home: '/app' },
  { label: 'Viewer', hint: 'Viewer', email: 'viewer@halcyon.example', home: '/app' },
  { label: 'Super admin', hint: 'Platform super admin', email: 'superadmin@tessaly.example', home: '/admin' },
];

/** Says that this is a demo, and switches between the demo accounts. */
export function DemoBar({ current, onChoose }: { current: string | null; onChoose: (email: string) => void }) {
  const [open, setOpen] = useState(true);
  const chip = 'bg-navy text-white fixed z-40 flex items-center rounded-lg border border-white/15 text-xs shadow-xl';
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn(chip, 'focus-ring right-3 bottom-3 h-10 gap-2 px-3.5 font-semibold')}>
        <FlaskConical className="size-4" aria-hidden /> Demo
      </button>
    );
  }
  return (
    <aside aria-label="Demo" className={cn(chip, 'bottom-3 left-1/2 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap justify-center gap-x-3 gap-y-1 py-1.5 pr-10 pl-3.5')}>
      <span className="flex items-center gap-2 py-1">
        <FlaskConical className="size-4 shrink-0" aria-hidden />
        <span>
          <strong>Demo with sample data.</strong> <span className="max-sm:hidden">A reload starts it again.</span>
        </span>
      </span>
      <span role="group" aria-label="Open as" className="flex items-center gap-0.5">
        <span className="mr-1 opacity-80 max-sm:sr-only">Open as</span>
        {PEOPLE.map((p) => (
          <button key={p.email} type="button" title={p.hint} aria-pressed={current === p.email} onClick={() => onChoose(p.email)} className="focus-ring h-8 rounded-md px-2 font-semibold hover:bg-white/10 aria-pressed:bg-white/15">
            {p.label}
          </button>
        ))}
      </span>
      <button type="button" aria-label="Make smaller" onClick={() => setOpen(false)} className="focus-ring absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-md hover:bg-white/10">
        <X className="size-4" />
      </button>
    </aside>
  );
}
