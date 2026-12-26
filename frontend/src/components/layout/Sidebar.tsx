import { Check, ChevronsUpDown, PanelLeftClose, PanelLeftOpen, Shield } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Logo, Mark } from '@/components/shared/Logo';
import { Avatar } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { useAuth, useSession } from '@/hooks/useAuth';
import { api, messageOf } from '@/lib/api';
import type { NavGroup } from '@/lib/navigation';
import { cn } from '@/lib/utils';

interface SidebarProps {
  nav: NavGroup[];
  admin?: boolean;
  collapsed?: boolean;
  onCollapse?: () => void;
  /** Closes the drawer on small screens. */
  onNavigate?: () => void;
}

function OrganizationSwitcher({ collapsed }: { collapsed?: boolean }) {
  const { refresh } = useAuth();
  const { organization, organizations } = useSession();
  const navigate = useNavigate();
  if (!organization) return null;
  const change = async (id: string) => {
    try {
      await api.post('/auth/switch-organization', { organizationId: id });
      await refresh();
      void navigate('/app');
    } catch (error) {
      toast.error(messageOf(error));
    }
  };
  const several = organizations.length > 1;
  const face = (
    <>
      <Avatar name={organization.name} src={organization.logo} className="size-8 rounded-md" />
      <span className={cn('grid min-w-0 flex-1 text-left leading-tight', collapsed && 'sr-only')}>
        <span className="truncate text-sm font-semibold">{organization.name}</span>
        <span className="text-muted-foreground truncate text-xs">{organization.entitlements.planName}</span>
      </span>
    </>
  );
  const box = 'flex w-full items-center gap-2.5 rounded-md p-1.5';
  if (!several) return <div className={box}>{face}</div>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(box, 'hover:bg-secondary focus-ring')} aria-label={`Organization: ${organization.name}. Switch organization`}>
        {face}
        {!collapsed && <ChevronsUpDown className="text-muted-foreground size-4 shrink-0" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        {organizations.map((o) => (
          <DropdownMenuItem key={o.id} disabled={!o.available} onSelect={() => o.id !== organization.id && void change(o.id)}>
            <Avatar name={o.name} src={o.logo} className="size-6 rounded" />
            <span className="grid min-w-0 flex-1 py-1 leading-tight">
              <span className="truncate font-medium">{o.name}</span>
              <span className="text-muted-foreground text-xs">{o.available ? o.role : 'Suspended'}</span>
            </span>
            {o.id === organization.id && <Check aria-label="Current" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Sidebar({ nav, admin, collapsed, onCollapse, onNavigate }: SidebarProps) {
  const { user, organization } = useSession();
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  const other = admin ? organization && { to: '/app', label: 'Your organization' } : user.isSuperAdmin && { to: '/admin', label: 'Platform admin' };
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-15 shrink-0 items-center border-b px-4', collapsed ? 'justify-center' : 'justify-between')}>
        <Link to={admin ? '/admin' : '/app'} onClick={onNavigate} aria-label="Tessaly, to the overview" className="focus-ring rounded-md">
          {collapsed ? <Mark /> : <Logo />}
        </Link>
        {admin && !collapsed && <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-xs font-semibold">Admin</span>}
      </div>
      <nav aria-label="Main" className={cn('flex-1 overflow-y-auto py-4', collapsed ? 'px-3' : 'px-3')}>
        {nav.map((group) => {
          const items = group.items.filter((i) => !i.needs || organization?.permissions.includes(i.needs));
          return (
            items.length > 0 && (
              <div key={group.label} className="mb-5">
                <p className={cn('text-muted-foreground mb-1 px-2.5 text-xs font-medium', collapsed && 'sr-only')}>{group.label}</p>
                <ul className="grid gap-0.5">
                  {items.map((item) => (
                    <li key={item.to}>
                      <Tooltip label={item.label} side="right" disabled={!collapsed}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/app' || item.to === '/admin'}
                          onClick={onNavigate}
                          className={({ isActive }) =>
                            cn(
                              'focus-ring flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors',
                              collapsed && 'justify-center px-0',
                              isActive ? 'bg-accent text-primary' : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                            )
                          }
                        >
                          <item.icon className="size-[1.1rem] shrink-0" strokeWidth={1.9} aria-hidden />
                          <span className={cn(collapsed && 'sr-only')}>{item.label}</span>
                        </NavLink>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              </div>
            )
          );
        })}
      </nav>
      <div className="grid gap-1 border-t p-3">
        {other && (
          <Tooltip label={other.label} side="right" disabled={!collapsed}>
            <Link to={other.to} onClick={onNavigate} className={cn('text-muted-foreground hover:bg-secondary hover:text-foreground focus-ring flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium', collapsed && 'justify-center px-0')}>
              <Shield className="size-[1.1rem]" strokeWidth={1.9} aria-hidden />
              <span className={cn(collapsed && 'sr-only')}>{other.label}</span>
            </Link>
          </Tooltip>
        )}
        {!admin && <OrganizationSwitcher collapsed={collapsed} />}
        {onCollapse && (
          <button type="button" onClick={onCollapse} className={cn('text-muted-foreground hover:bg-secondary hover:text-foreground focus-ring flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium', collapsed && 'justify-center px-0')}>
            <Toggle className="size-[1.1rem]" strokeWidth={1.9} aria-hidden />
            <span className={cn(collapsed && 'sr-only')}>{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
