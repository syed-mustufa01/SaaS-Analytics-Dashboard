import type { PipelineStage } from 'mongoose';
import { CustomerModel, CustomerSubscriptionModel, PAYING_STATUSES, type Customer, type CustomerStatus } from '../models/index.js';
import { dayIn } from '../utils/dates.js';
import { countryName } from '../utils/countries.js';
import { toCsv } from '../utils/csv.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { conflict, invalid, isDuplicateKey, notFound, planRequired } from '../utils/errors.js';
import { newId, oid, type Id } from '../utils/ids.js';
import { contains, pageMeta, paginate, sortOf, type Page } from '../utils/list.js';
import { toDecimal } from '../utils/money.js';
import { recentActivity } from './analytics.service.js';
import { audit } from './audit.service.js';
import { requireFeature } from './context.service.js';
import { checkMilestones } from './domainEvents.js';
import { notifyOrg } from './notify.service.js';

type Ctx = OrgContext & { meta: RequestMeta };
export interface CustomerFilter {
  q: string;
  status?: CustomerStatus;
  country?: string;
  planId?: string;
  archived: boolean;
}

/** What a customer paid, less refunds, over orders and subscriptions. */
const spentStages: PipelineStage.FacetPipelineStage[] = [
  { $lookup: { from: 'transactions', localField: '_id', foreignField: 'customerId', as: 'tx' } },
  {
    $addFields: {
      spent: {
        $sum: {
          $map: {
            input: '$tx',
            as: 't',
            in: { $cond: [{ $ne: ['$$t.status', 'succeeded'] }, 0, { $cond: [{ $eq: ['$$t.type', 'charge'] }, '$$t.amount', { $multiply: ['$$t.amount', -1] }] }] },
          },
        },
      },
    },
  },
  { $project: { tx: 0 } },
];

type Row = Customer & { spent: number };
async function plansOf(orgId: Id, customerIds: Id[]) {
  const rows = await CustomerSubscriptionModel.find({ orgId, customerId: { $in: customerIds }, status: { $in: ['trialing', ...PAYING_STATUSES] } }, { customerId: 1, planName: 1 }).lean();
  const names = new Map<string, string[]>();
  for (const r of rows) names.set(String(r.customerId), [...(names.get(String(r.customerId)) ?? []), r.planName]);
  return names;
}

const view = (c: Row, plans: Map<string, string[]>) => ({
  id: String(c._id),
  name: c.name,
  email: c.email,
  company: c.company,
  country: c.country,
  status: c.status,
  plan: plans.get(String(c._id))?.join(', ') ?? null,
  spent: c.spent,
  registeredAt: c.registeredAt,
  lastActivityAt: c.lastActivityAt,
  archived: Boolean(c.archivedAt),
});

async function filterOf(ctx: OrgContext, f: CustomerFilter) {
  if (f.country || f.planId) requireFeature(ctx.entitlements, 'advanced_filtering');
  const onPlan = f.planId ? await CustomerSubscriptionModel.distinct('customerId', { orgId: ctx.orgId, productId: oid(f.planId), status: { $ne: 'canceled' } }) : null;
  return {
    orgId: ctx.orgId,
    archivedAt: f.archived ? { $ne: null } : null,
    ...(f.status ? { status: f.status } : {}),
    ...(f.country ? { country: f.country } : {}),
    ...(onPlan ? { _id: { $in: onPlan } } : {}),
    ...(f.q ? { $or: [{ name: contains(f.q) }, { email: contains(f.q) }, { company: contains(f.q) }] } : {}),
  };
}

export async function listCustomers(ctx: OrgContext, query: CustomerFilter & Page & { sort: string }) {
  const filter = await filterOf(ctx, query);
  const order = { $sort: sortOf(query.sort) };
  // Sorting by money needs the sum for everybody; otherwise it is only worked out for the page on screen.
  const stages = query.sort.endsWith('spent') ? [...spentStages, order, ...paginate(query)] : [order, ...paginate(query), ...spentStages];
  const [rows, total] = await Promise.all([CustomerModel.aggregate<Row>([{ $match: filter }, ...(stages as PipelineStage[])]), CustomerModel.countDocuments(filter)]);
  const plans = await plansOf(ctx.orgId, rows.map((r) => r._id));
  return { rows: rows.map((r) => view(r, plans)), meta: pageMeta(query, total) };
}

async function own(orgId: Id, id: string) {
  const customer = await CustomerModel.findOne({ _id: oid(id), orgId }).lean();
  if (!customer) throw notFound('Customer');
  return customer;
}

export async function getCustomer(ctx: OrgContext, id: string) {
  const customer = await own(ctx.orgId, id);
  const [[withSpent], plans, activity] = await Promise.all([
    CustomerModel.aggregate<Row>([{ $match: { _id: customer._id, orgId: ctx.orgId } }, ...(spentStages as PipelineStage[])]),
    plansOf(ctx.orgId, [customer._id]),
    recentActivity(ctx.orgId, customer._id, 12),
  ]);
  return {
    ...view(withSpent!, plans),
    notes: [...customer.notes].reverse().map((n) => ({ id: String(n._id), body: n.body, author: n.authorName, createdAt: n.createdAt })),
    activity,
  };
}

export interface CustomerInput {
  name: string;
  email: string;
  company: string;
  country: string;
  status: CustomerStatus;
}

export async function requireCustomerRoom(ctx: OrgContext, adding = 1) {
  const limit = ctx.entitlements.limits.customers;
  if (limit !== null && (await CustomerModel.countDocuments({ orgId: ctx.orgId, archivedAt: null })) + adding > limit) {
    throw planRequired(limit ? `Your plan includes ${limit} customers. Upgrade to add more.` : 'Choose a plan to add customers.', 'customers');
  }
}

const duplicateEmail = (error: unknown) => (isDuplicateKey(error) ? invalid('email', 'There is already a customer with this email address. It may be archived.') : error);

export async function createCustomer(ctx: Ctx, input: CustomerInput) {
  await requireCustomerRoom(ctx);
  const _id = newId();
  const now = new Date();
  try {
    await CustomerModel.create({ _id, orgId: ctx.orgId, ...input, registeredAt: now, lastActivityAt: now });
  } catch (error) {
    throw duplicateEmail(error);
  }
  await audit(ctx, { action: 'customer.created', summary: `Added the customer ${input.name}`, targetType: 'customer', targetId: _id });
  await notifyOrg(ctx.orgId, 'customers:read', { type: 'customer_new', title: 'New customer', body: `${input.name}${input.company ? ` from ${input.company}` : ''} was added.`, link: `/app/customers/${String(_id)}` });
  await checkMilestones(ctx.orgId, ctx.settings.currency);
  return { id: String(_id) };
}

export async function updateCustomer(ctx: Ctx, id: string, input: Partial<CustomerInput>) {
  const customer = await own(ctx.orgId, id);
  try {
    await CustomerModel.updateOne({ _id: customer._id, orgId: ctx.orgId }, { $set: input });
  } catch (error) {
    throw duplicateEmail(error);
  }
  await audit(ctx, { action: 'customer.updated', summary: `Edited the customer ${input.name ?? customer.name}`, targetType: 'customer', targetId: id });
}

export async function archiveCustomer(ctx: Ctx, id: string, archived: boolean) {
  const customer = await own(ctx.orgId, id);
  if (archived && (await CustomerSubscriptionModel.exists({ orgId: ctx.orgId, customerId: customer._id, status: { $ne: 'canceled' } }))) {
    throw conflict('Cancel the running subscription of this customer first.', 'SUBSCRIPTION_RUNNING');
  }
  if (!archived) await requireCustomerRoom(ctx);
  await CustomerModel.updateOne({ _id: customer._id, orgId: ctx.orgId }, { $set: { archivedAt: archived ? new Date() : null } });
  await audit(ctx, { action: archived ? 'customer.archived' : 'customer.restored', summary: `${archived ? 'Archived' : 'Restored'} the customer ${customer.name}`, targetType: 'customer', targetId: id });
}

export async function addNote(ctx: Ctx, id: string, body: string) {
  await own(ctx.orgId, id);
  await CustomerModel.updateOne({ _id: oid(id), orgId: ctx.orgId }, { $push: { notes: { _id: newId(), body, authorName: ctx.user.name, createdAt: new Date() } } });
}
export async function deleteNote(ctx: Ctx, id: string, noteId: string) {
  await own(ctx.orgId, id);
  await CustomerModel.updateOne({ _id: oid(id), orgId: ctx.orgId }, { $pull: { notes: { _id: oid(noteId) } } });
}

export async function exportCustomers(ctx: Ctx, filter: CustomerFilter) {
  const rows = await CustomerModel.aggregate<Row>([{ $match: await filterOf(ctx, filter) }, { $sort: { registeredAt: -1, _id: -1 } }, ...(spentStages as PipelineStage[])]);
  const plans = await plansOf(ctx.orgId, rows.map((r) => r._id));
  await audit(ctx, { action: 'export.customers', summary: `Exported ${rows.length} customers` });
  const day = (at: Date) => dayIn(ctx.settings.timezone, at);
  return toCsv([
    ['Name', 'Email', 'Company', 'Country', 'Status', 'Plan', `Total spent (${ctx.settings.currency})`, 'Registered', 'Last activity'],
    ...rows.map((c) => [c.name, c.email, c.company, countryName(c.country), c.status, plans.get(String(c._id))?.join(', ') ?? '', toDecimal(c.spent), day(c.registeredAt), day(c.lastActivityAt)]),
  ]);
}
