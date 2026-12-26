import type { Method, Role, SaleStatus, SubscriptionStatus, CustomerStatus, TransactionRow } from './types';

export type Tone = 'neutral' | 'positive' | 'warning' | 'destructive' | 'accent';
type Labels<K extends string> = Record<K, { label: string; tone: Tone }>;

export const CUSTOMER_STATUS: Labels<CustomerStatus> = {
  active: { label: 'Active', tone: 'positive' },
  trial: { label: 'Trial', tone: 'accent' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  churned: { label: 'Churned', tone: 'destructive' },
  suspended: { label: 'Suspended', tone: 'warning' },
};
export const SALE_STATUS: Labels<SaleStatus> = {
  completed: { label: 'Completed', tone: 'positive' },
  pending: { label: 'Pending', tone: 'warning' },
  partially_refunded: { label: 'Partly refunded', tone: 'accent' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'destructive' },
};
export const TRANSACTION_STATUS: Labels<TransactionRow['status']> = {
  succeeded: { label: 'Succeeded', tone: 'positive' },
  pending: { label: 'Pending', tone: 'warning' },
  failed: { label: 'Failed', tone: 'destructive' },
};
export const SUBSCRIPTION_STATUS: Labels<SubscriptionStatus> = {
  active: { label: 'Active', tone: 'positive' },
  trialing: { label: 'Trial', tone: 'accent' },
  past_due: { label: 'Past due', tone: 'warning' },
  canceled: { label: 'Canceled', tone: 'neutral' },
};
export const INVOICE_STATUS: Labels<'draft' | 'open' | 'paid' | 'void' | 'uncollectible'> = {
  draft: { label: 'Draft', tone: 'neutral' },
  open: { label: 'Unpaid', tone: 'warning' },
  paid: { label: 'Paid', tone: 'positive' },
  void: { label: 'Void', tone: 'neutral' },
  uncollectible: { label: 'Uncollectible', tone: 'destructive' },
};
export const ACCESS_STATUS: Labels<'active' | 'suspended'> = { active: { label: 'Active', tone: 'positive' }, suspended: { label: 'Suspended', tone: 'warning' } };
export const PLAN_STATUS: Labels<'active' | 'disabled' | 'archived'> = { active: { label: 'On sale', tone: 'positive' }, disabled: { label: 'Not on sale', tone: 'warning' }, archived: { label: 'Archived', tone: 'neutral' } };

export const ROLES: Record<Role, string> = { org_admin: 'Organization admin', analyst: 'Analyst', viewer: 'Viewer' };
export const METHODS: Record<Method, string> = { card: 'Card', bank_transfer: 'Bank transfer', wallet: 'Digital wallet', cash: 'Cash' };
export const INTERVALS = { month: 'Monthly', year: 'Yearly' } as const;
export const LIMIT_LABELS = { teamMembers: 'Team members', customers: 'Customers', products: 'Products' } as const;

export const optionsOf = (labels: Record<string, string | { label: string }>) => Object.entries(labels).map(([value, l]) => ({ value, label: typeof l === 'string' ? l : l.label }));
