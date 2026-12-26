import { cn } from '@/lib/utils';

/** Five tiles that lock into a T. */
export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={cn('size-7 shrink-0', className)} aria-hidden>
    <rect width="32" height="32" rx="7" fill="#4b46d8" />
    <path fill="#fff" d="M7 7h11v5H7zM13 14h5v11h-5z" />
    <path fill="#c9c6ff" d="M20 7h5v5h-5z" />
    <path fill="#8f8bf5" d="M20 14h5v5h-5z" />
  </svg>
);
export const Logo = ({ className }: { className?: string }) => (
  <span className={cn('inline-flex items-center gap-2.5 text-lg font-bold tracking-tight', className)}>
    <Mark />
    Tessaly
  </span>
);
