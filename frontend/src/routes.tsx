import { type ComponentType, lazy, Suspense } from 'react';
import { Outlet, type RouteObject } from 'react-router';
import { AdminLayout, OrgLayout, RequireAuth, SignedOutOnly, Splash } from '@/components/layout/guards';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { Need } from '@/components/layout/Need';
import type { Permission } from '@/lib/types';
import { Landing } from '@/pages/public/Landing';
import { AppError, NotFound } from '@/pages/errors';

/** Every page is a file of its own that loads when somebody opens it. */
const page = (load: () => Promise<{ default: ComponentType }>, needs?: Permission) => {
  const Page = lazy(load);
  return needs ? (
    <Need permission={needs}>
      <Page />
    </Need>
  ) : (
    <Page />
  );
};

export const routes: RouteObject[] = [
  {
    errorElement: <AppError />,
    element: (
      <Suspense fallback={<Splash />}>
        <Outlet />
      </Suspense>
    ),
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <Landing /> },
          { path: 'features', element: page(() => import('@/pages/public/Features')) },
          { path: 'pricing', element: page(() => import('@/pages/public/Pricing')) },
          { path: 'privacy', element: page(() => import('@/pages/public/Privacy')) },
          { path: 'terms', element: page(() => import('@/pages/public/Terms')) },
        ],
      },
      {
        element: <SignedOutOnly />,
        children: [
          { path: 'login', element: page(() => import('@/pages/auth/Login')) },
          { path: 'register', element: page(() => import('@/pages/auth/Register')) },
          { path: 'forgot-password', element: page(() => import('@/pages/auth/ForgotPassword')) },
        ],
      },
      { path: 'reset-password', element: page(() => import('@/pages/auth/ResetPassword')) },
      { path: 'verify-email', element: page(() => import('@/pages/auth/VerifyEmail')) },
      { path: 'accept-invitation', element: page(() => import('@/pages/auth/AcceptInvitation')) },
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'app',
            element: <OrgLayout />,
            children: [
              { index: true, element: page(() => import('@/pages/app/Overview'), 'analytics:read') },
              { path: 'sales', element: page(() => import('@/pages/app/Sales'), 'sales:read') },
              { path: 'revenue', element: page(() => import('@/pages/app/Revenue'), 'revenue:read') },
              { path: 'customers', element: page(() => import('@/pages/app/Customers'), 'customers:read') },
              { path: 'customers/:id', element: page(() => import('@/pages/app/CustomerDetails'), 'customers:read') },
              { path: 'products', element: page(() => import('@/pages/app/Products'), 'products:read') },
              { path: 'transactions', element: page(() => import('@/pages/app/Transactions'), 'transactions:read') },
              { path: 'subscriptions', element: page(() => import('@/pages/app/Subscriptions'), 'subscriptions:read') },
              { path: 'reports', element: page(() => import('@/pages/app/Reports'), 'reports:read') },
              { path: 'team', element: page(() => import('@/pages/app/Team'), 'team:read') },
              { path: 'notifications', element: page(() => import('@/pages/app/Notifications')) },
              { path: 'billing', element: page(() => import('@/pages/app/Billing'), 'billing:manage') },
              { path: 'billing/sandbox/:checkoutId', element: page(() => import('@/pages/app/SandboxCheckout'), 'billing:manage') },
              { path: 'profile', element: page(() => import('@/pages/app/Profile')) },
              { path: 'settings', element: page(() => import('@/pages/app/Settings')) },
              { path: '*', element: <NotFound inside /> },
            ],
          },
          {
            path: 'admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: page(() => import('@/pages/admin/Overview')) },
              { path: 'organizations', element: page(() => import('@/pages/admin/Organizations')) },
              { path: 'organizations/:id', element: page(() => import('@/pages/admin/OrganizationDetails')) },
              { path: 'users', element: page(() => import('@/pages/admin/Users')) },
              { path: 'plans', element: page(() => import('@/pages/admin/Plans')) },
              { path: 'subscriptions', element: page(() => import('@/pages/admin/Subscriptions')) },
              { path: 'payments', element: page(() => import('@/pages/admin/Payments')) },
              { path: 'announcements', element: page(() => import('@/pages/admin/Announcements')) },
              { path: 'audit-logs', element: page(() => import('@/pages/admin/AuditLogs')) },
              { path: 'health', element: page(() => import('@/pages/admin/Health')) },
              { path: 'settings', element: page(() => import('@/pages/admin/Settings')) },
              { path: 'notifications', element: page(() => import('@/pages/app/Notifications')) },
              { path: 'profile', element: page(() => import('@/pages/app/Profile')) },
              { path: '*', element: <NotFound inside /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
];
