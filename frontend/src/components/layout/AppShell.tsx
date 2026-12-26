import { Info, LogOut, Menu, Settings, UserRound } from 'lucide-react';
import { type ReactNode, Suspense, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useAuth, useSession } from '@/hooks/useAuth';
import { useAccountTheme } from '@/hooks/useThemeChoice';
import { CRUMBS, type NavGroup } from '@/lib/navigation';
import { readStored, writeStored } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { CommandSearch } from './CommandSearch';
import { NotificationsMenu } from './NotificationsMenu';
import { PageSkeleton } from './PageSkeleton';
import { Sidebar } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';

function UserMenu({ admin }: { admin?: boolean }) {
  const { signOut } = useAuth();
  const { user, organization } = useSession();
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="focus-ring rounded-full">
        <span className="sr-only">Your account</span>
        <Avatar name={user.name} src={user.avatar} className="size-8" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <div className="px-2 py-2 text-sm">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="text-muted-foreground truncate text-xs">{user.email}</p>
          <p className="text-muted-foreground mt-1 text-xs">{admin ? 'Super admin' : organization?.roleLabel}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void navigate(admin ? '/admin/profile' : '/app/profile')}>
          <UserRound /> Profile
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void navigate(admin ? '/admin/settings' : '/app/settings')}>
          <Settings /> Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Breadcrumbs({ admin }: { admin?: boolean }) {
  const { pathname } = useLocation();
  const root = admin ? '/admin' : '/app';
  const parts = pathname.split('/').filter(Boolean);
  const trail = parts.map((_, i) => `/${parts.slice(0, i + 1).join('/')}`).filter((path) => path !== root);
  const crumbs = [{ to: root, label: admin ? 'Platform' : 'Home' }, ...(trail.length ? trail.map((to) => ({ to, label: CRUMBS[to] ?? 'Details' })) : [{ to: root, label: 'Overview' }])];
  return (
    <nav aria-label="Breadcrumbs" className="min-w-0">
      <ol className="flex items-center text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.to}${i}`} className={cn('flex min-w-0 items-center', !last && 'max-sm:hidden')}>
              {last ? (
                <span aria-current="page" className="truncate font-semibold">
                  {c.label}
                </span>
              ) : (
                <>
                  <Link to={c.to} className="text-muted-foreground hover:text-foreground focus-ring rounded-sm">
                    {c.label}
                  </Link>
                  <span className="text-muted-foreground/60 px-2" aria-hidden>
                    /
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The frame around every signed-in page. */
export function AppShell({ nav, admin, notice }: { nav: NavGroup[]; admin?: boolean; notice?: ReactNode }) {
  const { banner, organization, preferences } = useSession();
  useAccountTheme(preferences.theme);
  const [collapsed, setCollapsed] = useState(() => readStored('sidebar') === 'collapsed');
  const [drawer, setDrawer] = useState(false);
  const { pathname } = useLocation();
  const collapse = () => {
    setCollapsed(!collapsed);
    writeStored('sidebar', collapsed ? 'open' : 'collapsed');
  };
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="bg-primary text-primary-foreground sr-only z-60 rounded-md px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <aside className={cn('bg-muted/60 sticky top-0 h-dvh shrink-0 border-r transition-[width] duration-200 max-lg:hidden', collapsed ? 'w-16' : 'w-60')}>
        <Sidebar nav={nav} admin={admin} collapsed={collapsed} onCollapse={collapse} />
      </aside>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent className="bg-background border-r">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">The pages of Tessaly</SheetDescription>
          <Sidebar nav={nav} admin={admin} onNavigate={() => setDrawer(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/95 sticky top-0 z-30 flex h-15 shrink-0 items-center gap-2 border-b px-4 backdrop-blur-sm sm:px-6">
          <Button variant="ghost" size="icon-sm" className="-ml-2 lg:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
            <Menu />
          </Button>
          <Breadcrumbs admin={admin} />
          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <CommandSearch nav={nav} permissions={organization?.permissions ?? []} records={!admin && Boolean(organization?.permissions.includes('analytics:read'))} />
            <NotificationsMenu all={admin ? '/admin/notifications' : '/app/notifications'} />
            <ThemeToggle />
            <span className="ml-1 flex">
              <UserMenu admin={admin} />
            </span>
          </div>
        </header>
        {banner && (
          <p className="bg-accent flex items-center gap-2 border-b px-4 py-2 text-sm font-medium sm:px-6" role="status">
            <Info className="text-primary size-4 shrink-0" aria-hidden /> {banner}
          </p>
        )}
        {notice}
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
          <Suspense key={pathname.split('/').slice(0, 3).join('/')} fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
