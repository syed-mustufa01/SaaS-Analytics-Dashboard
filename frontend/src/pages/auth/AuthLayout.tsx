import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '@/components/shared/Logo';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { usePageTitle } from '@/hooks/usePageTitle';

/** A column of tiles that rises like a bar chart. */
const STEPS = [2, 3, 3, 5, 4, 6, 7, 9];
const Skyline = () => (
  <svg viewBox="0 0 400 450" className="h-auto w-full" aria-hidden>
    {STEPS.flatMap((height, x) =>
      Array.from({ length: height }, (_, y) => (
        <rect key={`${x}-${y}`} x={x * 50} y={400 - y * 50} width="47" height="47" rx="5" fill={y === height - 1 ? (x === STEPS.length - 1 ? '#c9c6ff' : '#6f6af0') : 'var(--navy-raised)'} />
      )),
    )}
  </svg>
);

export function AuthLayout({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  usePageTitle(title);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="focus-ring rounded-md" aria-label="Tessaly, home">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <main className="m-auto grid w-full max-w-sm gap-7 py-10">
          <div className="grid gap-1.5">
            <h1 className="text-2xl font-bold">{title}</h1>
            {description && <p className="text-muted-foreground text-sm">{description}</p>}
          </div>
          {children}
          {footer && <p className="text-muted-foreground text-sm">{footer}</p>}
        </main>
      </div>
      <aside className="bg-navy flex flex-col justify-between gap-10 overflow-hidden px-12 pt-14 text-white max-lg:hidden">
        <p className="max-w-sm text-3xl leading-tight font-bold tracking-tight">Every order adds a tile. Tessaly shows you the picture.</p>
        <Skyline />
      </aside>
    </div>
  );
}
export const TextLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="text-primary focus-ring rounded-sm font-semibold underline-offset-4 hover:underline">
    {children}
  </Link>
);
