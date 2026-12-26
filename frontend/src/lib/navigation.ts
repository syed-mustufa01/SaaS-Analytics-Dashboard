import {
  Activity,
  Bell,
  Building2,
  ChartNoAxesCombined,
  CreditCard,
  FileChartColumn,
  LayoutDashboard,
  type LucideIcon,
  Megaphone,
  Package,
  Repeat,
  ScrollText,
  Settings,
  ShoppingCart,
  Tags,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import type { Permission } from './types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  needs?: Permission;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const ORG_NAV: NavGroup[] = [
  {
    label: 'Analyze',
    items: [
      { to: '/app', label: 'Overview', icon: LayoutDashboard, needs: 'analytics:read' },
      { to: '/app/sales', label: 'Sales', icon: ShoppingCart, needs: 'sales:read' },
      { to: '/app/revenue', label: 'Revenue', icon: ChartNoAxesCombined, needs: 'revenue:read' },
      { to: '/app/reports', label: 'Reports', icon: FileChartColumn, needs: 'reports:read' },
    ],
  },
  {
    label: 'Records',
    items: [
      { to: '/app/customers', label: 'Customers', icon: Users, needs: 'customers:read' },
      { to: '/app/subscriptions', label: 'Subscriptions', icon: Repeat, needs: 'subscriptions:read' },
      { to: '/app/transactions', label: 'Transactions', icon: Wallet, needs: 'transactions:read' },
      { to: '/app/products', label: 'Products', icon: Package, needs: 'products:read' },
    ],
  },
  {
    label: 'Organization',
    items: [
      { to: '/app/team', label: 'Team', icon: UserCog, needs: 'team:read' },
      { to: '/app/billing', label: 'Billing', icon: CreditCard, needs: 'billing:manage' },
      { to: '/app/notifications', label: 'Notifications', icon: Bell },
      { to: '/app/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard },
      { to: '/admin/organizations', label: 'Organizations', icon: Building2 },
      { to: '/admin/users', label: 'Users', icon: Users },
    ],
  },
  {
    label: 'Revenue',
    items: [
      { to: '/admin/plans', label: 'Plans', icon: Tags },
      { to: '/admin/subscriptions', label: 'Subscriptions', icon: Repeat },
      { to: '/admin/payments', label: 'Payments', icon: Wallet },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/admin/audit-logs', label: 'Audit log', icon: ScrollText },
      { to: '/admin/health', label: 'System health', icon: Activity },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
];

/** The way to a page, for the breadcrumbs. */
export const CRUMBS: Record<string, string> = {
  ...Object.fromEntries([...ORG_NAV, ...ADMIN_NAV].flatMap((g) => g.items.map((i) => [i.to, i.label]))),
  '/app/profile': 'Profile',
  '/app/billing/sandbox': 'Test checkout',
};
