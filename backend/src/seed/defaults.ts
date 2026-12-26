import { DEFAULT_ROLE_PERMISSIONS, ORG_ROLES } from '../config/permissions.js';
import type { Feature } from '../config/entitlements.js';
import { PlanModel, RoleModel } from '../models/index.js';
import { platformSettings } from '../services/organization.service.js';

const starter: Feature[] = ['basic_analytics', 'standard_reports', 'csv_export'];
const professional: Feature[] = [...starter, 'advanced_analytics', 'advanced_filtering', 'custom_reports', 'pdf_export'];
const enterprise: Feature[] = [...professional, 'custom_permissions', 'advanced_organization'];

/** A starting point only. Administrators edit plans in the app, and an existing plan is never overwritten here. */
export const DEFAULT_PLANS = [
  {
    key: 'starter',
    name: 'Starter',
    description: 'For founders who want to see their numbers in one place.',
    highlights: ['Basic analytics dashboard', '1 team member', 'Standard reports', 'CSV export'],
    priceMonthly: 1900,
    priceAnnual: 19_000,
    features: starter,
    limits: { teamMembers: 1, customers: 500, products: 25 },
    sortOrder: 1,
  },
  {
    key: 'professional',
    name: 'Professional',
    description: 'For growing teams that plan with their revenue data.',
    highlights: ['Advanced analytics', 'Up to 5 team members', 'Custom reports', 'PDF and CSV export', 'Advanced filtering'],
    priceMonthly: 4900,
    priceAnnual: 49_000,
    features: professional,
    limits: { teamMembers: 5, customers: 10_000, products: 250 },
    featured: true,
    sortOrder: 2,
  },
  {
    key: 'enterprise',
    name: 'Enterprise',
    description: 'For organizations with several teams and stricter controls.',
    highlights: ['Advanced business analytics', 'Unlimited team members', 'Complete reporting tools', 'Custom permissions', 'Advanced organization management'],
    priceMonthly: 9900,
    priceAnnual: 99_000,
    features: enterprise,
    limits: { teamMembers: null, customers: null, products: null },
    sortOrder: 3,
  },
];

/** Roles, plans and settings the application cannot run without. Safe to run at every start. */
export async function ensureDefaults() {
  for (const key of ORG_ROLES) await RoleModel.updateOne({ orgId: null, key }, { $set: { permissions: DEFAULT_ROLE_PERMISSIONS[key] } }, { upsert: true });
  for (const plan of DEFAULT_PLANS) if (!(await PlanModel.exists({ key: plan.key }))) await PlanModel.create(plan);
  await platformSettings();
}
