import type { Plan } from '../models/plan.js';

/**
 * The single list of what a plan can include. Plans are rows in the database
 * that switch these on; endpoints name the feature they need. Nothing else in
 * the application knows what "Professional" contains.
 */
export const FEATURES = {
  basic_analytics: 'Overview dashboard and sales analytics',
  advanced_analytics: 'Revenue, MRR movement, cohort and forecast analytics',
  advanced_filtering: 'Filter by amount, country, category and custom dates',
  standard_reports: 'Standard reports',
  custom_reports: 'Custom, retention, churn and annual reports',
  csv_export: 'CSV export',
  pdf_export: 'PDF export',
  custom_permissions: 'Custom role permissions',
  advanced_organization: 'Organization activity log and data export',
} as const;
export type Feature = keyof typeof FEATURES;
export const ALL_FEATURES = Object.keys(FEATURES) as Feature[];

export const LIMITS = {
  teamMembers: 'Team members',
  customers: 'Customers',
  products: 'Products',
} as const;
export type Limit = keyof typeof LIMITS;
export const ALL_LIMITS = Object.keys(LIMITS) as Limit[];

export interface Entitlements {
  planKey: string | null;
  planName: string;
  features: Feature[];
  /** null means unlimited. */
  limits: Record<Limit, number | null>;
}

/** What is left when there is no running subscription: people can sign in, look and pay. */
export const NO_PLAN: Entitlements = {
  planKey: null,
  planName: 'No active plan',
  features: ['basic_analytics'],
  limits: { teamMembers: 1, customers: 0, products: 0 },
};

export const entitlementsOf = (plan: Pick<Plan, 'key' | 'name' | 'features' | 'limits'> | null | undefined): Entitlements =>
  plan
    ? {
        planKey: plan.key,
        planName: plan.name,
        features: plan.features,
        limits: { teamMembers: plan.limits.teamMembers ?? null, customers: plan.limits.customers ?? null, products: plan.limits.products ?? null },
      }
    : NO_PLAN;
