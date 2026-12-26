/**
 * Everything a member of an organization can be allowed to do. Endpoints name
 * one of these; roles are only bundles of them.
 */
export const PERMISSIONS = {
  'analytics:read': 'View the overview dashboard',
  'revenue:read': 'View revenue and MRR analytics',
  'sales:read': 'View sales',
  'sales:write': 'Create, edit, refund and import sales',
  'customers:read': 'View customers',
  'customers:write': 'Add, edit and archive customers',
  'products:read': 'View products',
  'products:write': 'Add, edit and archive products',
  'transactions:read': 'View transactions',
  'subscriptions:read': 'View customer subscriptions',
  'subscriptions:write': 'Manage customer subscriptions',
  'reports:read': 'Generate and download reports',
  'team:read': 'View team members',
  'team:manage': 'Invite, edit and remove team members',
  'billing:manage': 'Manage the plan and billing',
  'org:manage': 'Change organization settings and roles',
  'audit:read': 'View the organization activity log',
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export const ORG_ROLES = ['org_admin', 'analyst', 'viewer'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const ROLE_LABELS: Record<OrgRole, string> = { org_admin: 'Organization admin', analyst: 'Analyst', viewer: 'Viewer' };

export const DEFAULT_ROLE_PERMISSIONS: Record<OrgRole, Permission[]> = {
  org_admin: ALL_PERMISSIONS,
  analyst: [
    'analytics:read',
    'revenue:read',
    'sales:read',
    'customers:read',
    'products:read',
    'transactions:read',
    'subscriptions:read',
    'reports:read',
    'team:read',
  ],
  viewer: ['analytics:read', 'sales:read', 'products:read'],
};

/** These decide who controls the account, so a custom role can never receive them. */
export const ADMIN_ONLY_PERMISSIONS: Permission[] = ['team:manage', 'billing:manage', 'org:manage'];
