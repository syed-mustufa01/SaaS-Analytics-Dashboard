import { z } from 'zod';
import { ALL_FEATURES, FEATURES, LIMITS } from '../config/entitlements.js';
import { SUBSCRIPTION_STATUSES } from '../models/index.js';
import * as admin from '../services/admin.service.js';
import { listAudit } from '../services/audit.service.js';
import * as billing from '../services/billing/billing.service.js';
import * as notifications from '../services/notification.service.js';
import { platformSettings } from '../services/organization.service.js';
import { created, endpoint, page } from '../utils/endpoint.js';
import { oid } from '../utils/ids.js';
import { amount, email, id, idParams, paging, rangeQuery, search as q, sorting, text } from '../validators/common.js';

const tag = 'Administration';
const access = 'platform' as const;
const status = z.enum(['active', 'suspended']);
const limit = z.number().int().min(0).max(1_000_000).nullable();
const planBody = z.object({
  name: text(60, 1),
  description: text(240).default(''),
  highlights: z.array(text(100, 1)).max(10).default([]),
  priceMonthly: amount,
  priceAnnual: amount,
  intervals: z.array(z.enum(['month', 'year'])).min(1, 'Offer at least one interval.').max(2),
  features: z.array(z.enum(ALL_FEATURES)),
  limits: z.object({ teamMembers: limit, customers: limit, products: limit }),
  trialDays: z.number().int().min(0).max(90).default(0),
  featured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const adminEndpoints = [
  endpoint({ method: 'get', path: '/admin/overview', tag, summary: 'Organizations, users, platform revenue and activity', access, query: rangeQuery, handler: ({ query }) => admin.adminOverview(query) }),
  endpoint({ method: 'get', path: '/admin/health', tag, summary: 'Measurements of the running server and database', access, handler: () => admin.systemHealth() }),
  endpoint({
    method: 'get',
    path: '/admin/organizations',
    tag,
    summary: 'All organizations',
    access,
    query: z.object({ ...paging(), q, status: status.optional(), sort: sorting(['name', 'createdAt'], '-createdAt') }),
    handler: async ({ query }) => {
      const { rows, meta } = await admin.listOrganizations(query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'get', path: '/admin/organizations/:id', tag, summary: 'Members, billing and activity of an organization', access, params: idParams, handler: ({ params }) => admin.getOrganization(params.id) }),
  endpoint({ method: 'patch', path: '/admin/organizations/:id', tag, summary: 'Suspend or reactivate an organization', access, params: idParams, body: z.object({ status, reason: text(200).default('') }), handler: (ctx) => admin.setOrganizationStatus(ctx, ctx.params.id, ctx.body.status, ctx.body.reason) }),
  endpoint({
    method: 'get',
    path: '/admin/users',
    tag,
    summary: 'All users',
    access,
    query: z.object({ ...paging(), q, status: status.optional(), sort: sorting(['name', 'createdAt', 'lastLoginAt'], '-createdAt') }),
    handler: async ({ query }) => {
      const { rows, meta } = await admin.listUsers(query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'patch', path: '/admin/users/:id', tag, summary: 'Suspend or reactivate a user', access, params: idParams, body: z.object({ status, reason: text(200).default('') }), handler: (ctx) => admin.setUserStatus(ctx, ctx.params.id, ctx.body.status, ctx.body.reason) }),
  endpoint({ method: 'get', path: '/admin/plans', tag, summary: 'All plans, features and limits', access, handler: async () => ({ plans: await admin.listPlans(), features: FEATURES, limits: LIMITS }) }),
  endpoint({ method: 'post', path: '/admin/plans', tag, summary: 'Create a plan', access, body: planBody.extend({ key: text(40, 2).regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes.') }), handler: async (ctx) => created(await admin.createPlan(ctx, ctx.body)) }),
  endpoint({ method: 'put', path: '/admin/plans/:id', tag, summary: 'Edit a plan', access, params: idParams, body: planBody, handler: (ctx) => admin.updatePlan(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'patch', path: '/admin/plans/:id/status', tag, summary: 'Enable, disable or archive a plan', access, params: idParams, body: z.object({ status: z.enum(['active', 'disabled', 'archived']) }), handler: (ctx) => admin.setPlanStatus(ctx, ctx.params.id, ctx.body.status) }),
  endpoint({
    method: 'get',
    path: '/admin/subscriptions',
    tag,
    summary: 'What organizations subscribe to',
    access,
    query: z.object({ ...paging(), q, status: z.enum(SUBSCRIPTION_STATUSES).optional(), planId: id.optional(), sort: sorting(['createdAt', 'amount', 'currentPeriodEnd'], '-createdAt') }),
    handler: async ({ query }) => {
      const { rows, meta } = await admin.listPlatformSubscriptions(query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'post', path: '/admin/subscriptions/:id/cancel', tag, summary: 'Cancel a subscription immediately', access, params: idParams, handler: (ctx) => admin.cancelPlatformSubscription(ctx, ctx.params.id) }),
  endpoint({
    method: 'get',
    path: '/admin/payments',
    tag,
    summary: 'Payments from organizations',
    access,
    query: z.object({ ...paging(), q, status: z.enum(['succeeded', 'failed']).optional() }),
    handler: async ({ query }) => {
      const filter = { ...(query.status ? { status: query.status } : {}), ...(query.q ? { orgId: { $in: await admin.organizationIds(query.q) } } : {}) };
      const { rows, meta } = await billing.listPayments(filter, query);
      return page(await admin.withOrganizations(rows), meta);
    },
  }),
  endpoint({
    method: 'get',
    path: '/admin/audit-logs',
    tag: 'Audit logs',
    summary: 'Everything that happened on the platform',
    access,
    query: z.object({ ...paging(25), q, action: z.enum(['auth', 'user', 'organization', 'plan', 'platform', 'billing', 'team', 'customer', 'product', 'sale', 'subscription', 'export']).optional(), orgId: id.optional() }),
    handler: async ({ query }) => {
      const { orgId, ...rest } = query;
      const { rows, meta } = await listAudit(orgId ? { orgId: oid(orgId) } : {}, rest);
      const names = await admin.withOrganizations(rows.filter((r) => r.orgId).map((r) => ({ orgId: r.orgId! })));
      return page(rows.map((r) => ({ ...r, organization: names.find((n) => n.orgId === r.orgId)?.organization ?? null })), meta);
    },
  }),
  endpoint({ method: 'get', path: '/admin/settings', tag, summary: 'Platform settings', access, handler: () => platformSettings() }),
  endpoint({ method: 'put', path: '/admin/settings', tag, summary: 'Change the platform settings', access, body: z.object({ registrationOpen: z.boolean(), trialPlanKey: text(40, 1), trialDays: z.number().int().min(1).max(90), supportEmail: email, banner: text(200).default('') }), handler: (ctx) => admin.updatePlatformSettings(ctx, ctx.body) }),
  endpoint({
    method: 'get',
    path: '/admin/announcements',
    tag,
    summary: 'Notifications sent to organizations',
    access,
    query: z.object(paging(10)),
    handler: async ({ query }) => {
      const { rows, meta } = await notifications.listAnnouncements(query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'post', path: '/admin/announcements', tag, summary: 'Notify organization administrators or everybody', access, body: z.object({ title: text(160, 1), body: text(600, 1), audience: z.enum(['admins', 'everyone']) }), handler: async (ctx) => created(await notifications.announce(ctx, ctx.body)) }),
];
