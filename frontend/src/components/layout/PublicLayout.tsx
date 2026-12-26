import { Menu } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '@/components/shared/Logo';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { homeOf } from './guards';
import { PageSkeleton } from './PageSkeleton';
import { ThemeToggle } from './ThemeToggle';

const LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/#faq', label: 'Questions' },
];

function Actions({ onNavigate }: { onNavigate?: () => void }) {
  const { session } = useAuth();
  if (session) {
    return (
      <Button variant="light" size="sm" asChild>
        <Link to={homeOf(session)} onClick={onNavigate}>
          Open dashboard
        </Link>
      </Button>
    );
  }
  return (
    <>
      <Button variant="light-outline" size="sm" className="border-transparent" asChild>
        <Link to="/login" onClick={onNavigate}>
          Log in
        </Link>
      </Button>
      <Button variant="light" size="sm" asChild>
        <Link to="/register" onClick={onNavigate}>
          Start free trial
        </Link>
      </Button>
    </>
  );
}

function useScrollToPlace() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else scrollTo(0, 0);
  }, [pathname, hash]);
}

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  useScrollToPlace();
  const link = 'focus-ring rounded-md px-3 py-2 text-sm font-medium text-navy-muted transition-colors hover:text-white';
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-60 rounded-md bg-white px-4 py-2 text-[#14162e] focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <header className="bg-navy sticky top-0 z-40 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link to="/" className="focus-ring rounded-md" aria-label="Tessaly, home">
            <Logo />
          </Link>
          <nav aria-label="Main" className="flex max-md:hidden">
            {LINKS.map((l) =>
              l.to.includes('#') ? (
                <Link key={l.to} to={l.to} className={link}>
                  {l.label}
                </Link>
              ) : (
                <NavLink key={l.to} to={l.to} className={({ isActive }) => cn(link, isActive && 'text-white')}>
                  {l.label}
                </NavLink>
              ),
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="hover:bg-white/10 hover:text-white" />
            <div className="flex items-center gap-2 max-sm:hidden">
              <Actions />
            </div>
            <Button variant="ghost" size="icon-sm" className="hover:bg-white/10 hover:text-white md:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
              <Menu />
            </Button>
          </div>
        </div>
      </header>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="bg-navy border-navy-line p-6 text-white sm:max-w-xs">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">The pages of this website</SheetDescription>
          <nav aria-label="Mobile" className="mt-8 grid gap-1">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="focus-ring rounded-md py-3 text-lg font-semibold">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mt-6 flex gap-2">
            <Actions onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
              <PageSkeleton />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

const COLUMNS = [
  { title: 'Product', links: [['/features', 'Features'], ['/pricing', 'Pricing'], ['/#faq', 'Questions']] },
  { title: 'Account', links: [['/login', 'Log in'], ['/register', 'Create an account'], ['/forgot-password', 'Reset password']] },
  { title: 'Legal', links: [['/privacy', 'Privacy policy'], ['/terms', 'Terms of service']] },
] as const;

const Footer = () => (
  <footer className="bg-navy text-navy-muted">
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_2fr]">
      <div className="grid content-start gap-3">
        <span className="text-white">
          <Logo />
        </span>
        <p className="max-w-xs text-sm">Sales, recurring revenue and customers in one place, built from a single ledger.</p>
      </div>
      <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title} className="grid content-start gap-1">
            <h2 className="pb-1 text-sm font-semibold tracking-normal text-white">{c.title}</h2>
            {c.links.map(([to, label]) => (
              <Link key={to} to={to} className="focus-ring w-fit rounded-sm py-1 text-sm hover:text-white">
                {label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
    </div>
    <p className="border-navy-line mx-auto max-w-6xl border-t px-4 py-6 text-xs sm:px-6">© {new Date().getFullYear()} Tessaly. A portfolio project: the company, its customers and their figures are fictional.</p>
  </footer>
);
