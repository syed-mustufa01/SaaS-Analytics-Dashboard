import type { DateFormat } from './format';

export type Permission =
  | 'analytics:read' | 'revenue:read' | 'sales:read' | 'sales:write' | 'customers:read' | 'customers:write' | 'products:read' | 'products:write' | 'transactions:read'
  | 'subscriptions:read' | 'subscriptions:write' | 'reports:read' | 'team:read' | 'team:manage' | 'billing:manage' | 'org:manage' | 'audit:read';
export type Feature =
  | 'basic_analytics' | 'advanced_analytics' | 'advanced_filtering' | 'standard_reports' | 'custom_reports' | 'csv_export' | 'pdf_export' | 'custom_permissions' | 'advanced_organization';
export type Role = 'org_admin' | 'analyst' | 'viewer';
export type Theme = 'light' | 'dark' | 'system';
export type Interval = 'month' | 'year';
export type LimitKey = 'teamMembers' | 'customers' | 'products';
export type Limits = Record<LimitKey, number | null>;
export type Method = 'card' | 'bank_transfer' | 'wallet' | 'cash';

export interface Entitlements {
  planKey: string | null;
  planName: string;
  features: Feature[];
  limits: Limits;
}
export interface Organization {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  role: Role;
  roleLabel: string;
  permissions: Permission[];
  entitlements: Entitlements;
  currency: string;
  timezone: string;
  subscription: { status: SubscriptionStatus; running: boolean; planName: string; trialEndsAt: string | null; cancelAtPeriodEnd: boolean; currentPeriodEnd: string } | null;
}
export interface Session {
  user: { id: string; name: string; email: string; avatar: string | null; jobTitle: string; isSuperAdmin: boolean; createdAt: string };
  preferences: { theme: Theme; dateFormat: DateFormat; mutedNotifications: string[] };
  organization: Organization | null;
  /** Why the current organization cannot be opened, for example because it is suspended. */
  organizationIssue: string | null;
  organizations: { id: string; name: string; logo: string | null; role: string; available: boolean }[];
  banner: string;
  supportEmail: string;
}

export interface Figure {
  value: number | null;
  previous: number | null;
  change: number | null;
}
export interface RangeInfo {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  granularity: 'day' | 'week' | 'month';
  timezone: string;
}
export interface MoneyPoint {
  date: string;
  gross: number;
  refunds: number;
  net: number;
}
export interface RetentionPoint {
  date: string;
  atStart: number;
  lost: number;
  retention: number | null;
}
export interface ItemSales {
  key: string;
  name: string;
  category: string;
  amount: number;
  quantity: number;
  orders: number;
}
export interface Activity {
  at: string;
  kind: 'registered' | 'order' | 'new' | 'expansion' | 'contraction' | 'churn' | 'reactivation';
  customerId: string;
  customer: string;
  amount: number | null;
  detail: string;
}
export interface TransactionRow {
  id: string;
  reference: string;
  type: 'charge' | 'refund';
  source: 'sale' | 'subscription';
  amount: number;
  status: 'succeeded' | 'pending' | 'failed';
  method: Method;
  occurredAt: string;
  customerId: string;
  customer: string;
}
export type OverviewKey = 'revenue' | 'grossRevenue' | 'refunds' | 'mrr' | 'arr' | 'customers' | 'newCustomers' | 'activeSubscriptions' | 'churnRate' | 'arpu' | 'clv' | 'sales' | 'averageOrder' | 'revenueGrowth';
export interface Overview {
  range: RangeInfo;
  figures: Record<OverviewKey, Figure>;
  revenue: MoneyPoint[];
  monthlySales: (MoneyPoint & { orders: number })[];
  revenueByPlan: { key: string; name: string; net: number }[];
  salesByProduct: ItemSales[];
  revenueByCountry: { key: string; gross: number; refunds: number; net: number; count: number }[];
  acquisition: { date: string; customers: number }[];
  subscriptions: { date: string; active: number; started: number; canceled: number }[];
  retention: RetentionPoint[];
  recentTransactions: Omit<TransactionRow, 'method'>[] | null;
  recentActivity: Activity[] | null;
}
export interface SalesAnalytics {
  range: RangeInfo;
  figures: Record<'gross' | 'net' | 'refunds' | 'orders' | 'paidOrders' | 'completed' | 'pending' | 'refundedOrders' | 'failed' | 'averageOrder' | 'growth', Figure>;
  series: (MoneyPoint & { orders: number })[];
  byProduct: ItemSales[];
  byCategory: ItemSales[];
  byCountry: { key: string; amount: number; orders: number }[];
  byCustomer: { key: string; name: string; amount: number; orders: number }[];
}
export type Movement = Record<'new' | 'expansion' | 'reactivation' | 'contraction' | 'churn' | 'net', number>;
export interface PeriodRow {
  period: string;
  gross: number;
  refunds: number;
  net: number;
  mrr: number;
  growth: number | null;
}
export interface RevenueAnalytics {
  range: RangeInfo;
  figures: Record<'mrr' | 'arr' | 'gross' | 'net' | 'refunds' | 'refundRate' | 'growth', Figure>;
  refundCount: number;
  movement: Movement;
  mrrSeries: (Movement & { date: string; mrr: number })[];
  history: (MoneyPoint & { mrr: number })[];
  periods: Record<'month' | 'quarter' | 'year', PeriodRow[]>;
  yearOverYear: { date: string; current: number; previous: number }[];
  byPlan: { key: string; name: string; mrr: number; subscriptions: number; net: number }[];
  bySource: { key: 'sale' | 'subscription'; gross: number; refunds: number; net: number; count: number }[];
  byCustomer: { key: string; name: string; net: number }[];
  byStatus: { status: TransactionRow['status']; amount: number; count: number }[];
  forecast: { date: string; value: number; low: number; high: number }[];
}
export interface CustomerAnalytics {
  range: RangeInfo;
  figures: Record<'customers' | 'newCustomers' | 'churnRate' | 'lost', Figure>;
  acquisition: { date: string; customers: number }[];
  byStatus: { key: CustomerStatus; count: number }[];
  byCountry: { key: string; count: number }[];
  retention: RetentionPoint[];
  cohorts: { cohort: string; size: number; retained: (number | null)[] }[] | null;
}

export type CustomerStatus = 'active' | 'inactive' | 'trial' | 'churned' | 'suspended';
export interface Customer {
  id: string;
  name: string;
  email: string;
  company: string;
  country: string;
  status: CustomerStatus;
  plan: string | null;
  spent: number;
  registeredAt: string;
  lastActivityAt: string;
  archived: boolean;
}
export interface CustomerDetails extends Customer {
  notes: { id: string; body: string; author: string; createdAt: string }[];
  activity: Activity[];
}
export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  description: string;
  billing: 'one_time' | 'recurring';
  price: number;
  annualPrice: number | null;
  status: 'active' | 'archived';
  unitsSold: number;
  salesAmount: number;
  subscribers: number;
  mrr: number;
}
export type SaleStatus = 'completed' | 'pending' | 'failed' | 'refunded' | 'partially_refunded';
export interface Sale {
  id: string;
  number: string;
  customerId: string;
  customer: string;
  country: string;
  items: { productId: string; name: string; category: string; quantity: number; unitPrice: number; total: number }[];
  subtotal: number;
  discount: number;
  total: number;
  refunded: number;
  status: SaleStatus;
  method: Method;
  soldAt: string;
  source: 'manual' | 'import' | 'seed';
  externalRef: string | null;
  notes: string;
  failureReason: string;
}
export interface SaleDetails extends Sale {
  transactions: { id: string; reference: string; type: 'charge' | 'refund'; amount: number; status: TransactionRow['status']; occurredAt: string; failureReason: string }[];
}
export interface TransactionDetails extends Omit<TransactionRow, 'customerId' | 'customer'> {
  failureReason: string;
  country: string;
  recordedAt: string;
  customer: { id: string; name: string; email: string } | null;
  sale: { id: string; number: string } | null;
  plan: string | null;
}
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled';
export interface CustomerSubscription {
  id: string;
  customerId: string;
  customer: string;
  productId: string;
  plan: string;
  interval: Interval;
  amount: number;
  mrr: number;
  status: SubscriptionStatus;
  startedAt: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string;
  paymentDue: boolean;
  canceledAt: string | null;
  cancelReason: string;
}

export type CellFormat = 'money' | 'number' | 'percent' | 'text' | 'date' | 'month';
export interface ReportSection {
  title: string;
  note?: string;
  chart?: { kind: 'bar' | 'line'; x: string; y: string[] };
  columns: { key: string; label: string; format: CellFormat }[];
  rows: Record<string, string | number | null>[];
}
export interface Report {
  type: string;
  title: string;
  organization: string;
  currency: string;
  range: RangeInfo;
  filters: string[];
  generatedAt: string;
  figures: { label: string; value: number | null; format: CellFormat; change?: number | null }[];
  sections: ReportSection[];
}

export interface Member {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatar: string | null;
  jobTitle: string;
  role: Role;
  status: 'active' | 'suspended';
  joinedAt: string;
  lastActiveAt: string | null;
}
export interface Invitation {
  id: string;
  email: string;
  role: Role;
  invitedBy: string;
  lastSentAt: string;
  expiresAt: string;
  expired: boolean;
}
export interface RolesView {
  roles: { key: Role; label: string; editable: boolean; permissions: Permission[]; defaults: Permission[] }[];
  permissions: { key: Permission; label: string; adminOnly: boolean }[];
}
export interface AuditEntry {
  id: string;
  orgId: string | null;
  actor: string;
  action: string;
  summary: string;
  targetType: string;
  ip: string;
  createdAt: string;
  organization?: string | null;
}
export interface Notice {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}
export interface OrganizationSettings {
  name: string;
  slug: string;
  logo: string | null;
  industry: string;
  website: string;
  country: string;
  createdAt: string;
  currency: string;
  timezone: string;
  currencyLocked: boolean;
}

export interface Plan {
  id: string;
  key: string;
  name: string;
  description: string;
  highlights: string[];
  currency: string;
  priceMonthly: number;
  priceAnnual: number;
  intervals: Interval[];
  features: Feature[];
  limits: Limits;
  trialDays: number;
  featured: boolean;
  sortOrder: number;
  status: 'active' | 'disabled' | 'archived';
  subscribers?: number;
}
export interface PublicPlans {
  plans: Plan[];
  features: Record<Feature, string>;
  trialDays: number;
}
export interface Billing {
  provider: 'stripe' | 'sandbox' | 'none';
  subscription: {
    plan: Plan;
    interval: Interval;
    amount: number;
    status: SubscriptionStatus;
    running: boolean;
    paid: boolean;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    trialEndsAt: string | null;
    cancelAtPeriodEnd: boolean;
    canceledAt: string | null;
  } | null;
  entitlements: Entitlements;
  usage: Record<LimitKey, number>;
  plans: Plan[];
}
export interface Invoice {
  id: string;
  number: string;
  description: string;
  currency: string;
  amountDue: number;
  amountPaid: number;
  status: 'draft' | 'open' | 'paid' | 'void' | 'uncollectible';
  periodStart: string;
  periodEnd: string;
  issuedAt: string;
  paidAt: string | null;
  hostedUrl: string | null;
}
export interface PlatformPayment {
  id: string;
  orgId: string;
  organization?: string;
  invoice: string | null;
  amount: number;
  refunded: number;
  currency: string;
  status: 'succeeded' | 'failed';
  failureReason: string;
  occurredAt: string;
}

export interface AdminOverview {
  range: RangeInfo;
  figures: Record<
    'organizations' | 'suspended' | 'users' | 'newOrganizations' | 'newUsers' | 'activeSubscriptions' | 'trialing' | 'pastDue' | 'canceled' | 'mrr' | 'arr' | 'revenue' | 'failedPayments' | 'failedAmount',
    number
  > & { newOrganizationsChange: number | null; revenueChange: number | null };
  byPlan: { key: string; name: string; count: number; mrr: number }[];
  months: { date: string; revenue: number; organizations: number }[];
  activity: Pick<AuditEntry, 'id' | 'actor' | 'action' | 'summary' | 'createdAt'>[];
}
export interface Health {
  uptimeSeconds: number;
  memoryBytes: number;
  eventLoopDelayMs: number;
  requests: number;
  serverErrors: number;
  p95Ms: number;
  databaseMs: number;
  database: { collections: number; documents: number; sizeBytes: number };
  sessions: number;
  webhooks: number;
  failedWebhooks: number;
  unreadNotifications: number;
  billingProvider: Billing['provider'];
}
export interface AdminOrganization {
  id: string;
  name: string;
  slug: string;
  country: string;
  industry: string;
  status: 'active' | 'suspended';
  createdAt: string;
  members: number;
  plan: string | null;
  subscriptionStatus: SubscriptionStatus | null;
}
export interface PlatformSubscription {
  id: string;
  orgId: string;
  organization: string;
  plan: string;
  interval: Interval;
  amount: number;
  mrr: number;
  status: SubscriptionStatus;
  paid: boolean;
  currentPeriodEnd: string;
  trialEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  createdAt: string;
}
export interface AdminOrganizationDetails extends Omit<AdminOrganization, 'members' | 'plan' | 'subscriptionStatus'> {
  website: string;
  totalPaid: number;
  members: { id: string; name: string; email: string; role: string; status: 'active' | 'suspended' }[];
  subscriptions: PlatformSubscription[];
  activity: AuditEntry[];
}
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  status: 'active' | 'suspended';
  verified: boolean;
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organizations: { id: string; name: string; role: string }[];
}
export interface PlatformSettings {
  registrationOpen: boolean;
  trialPlanKey: string;
  trialDays: number;
  supportEmail: string;
  banner: string;
}
export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: 'admins' | 'everyone';
  recipients: number;
  sentBy: string;
  createdAt: string;
}
