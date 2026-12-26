import { inTransaction } from '../config/db.js';
import {
  AuditLogModel,
  CounterModel,
  CustomerModel,
  CustomerSubscriptionModel,
  InvitationModel,
  InvoiceModel,
  MembershipModel,
  MrrEventModel,
  NotificationModel,
  OrganizationModel,
  OrganizationSettingsModel,
  PaymentModel,
  PlanModel,
  PlatformSettingsModel,
  PlatformSubscriptionModel,
  ProductModel,
  RoleModel,
  SaleModel,
  TransactionModel,
  type PlatformSettings,
} from '../models/index.js';
import { newId, type Id } from '../utils/ids.js';

export async function platformSettings(): Promise<PlatformSettings> {
  return (await PlatformSettingsModel.findOneAndUpdate({ _id: 'platform' }, { $setOnInsert: { _id: 'platform' } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean())!;
}

const slugify = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'organization';

export async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await OrganizationModel.exists({ slug }))) return slug;
  }
}

/** A new organization with its settings, its first administrator and a trial that needs no card. */
export async function createOrganization(userId: Id, input: { name: string; country: string; timezone: string }): Promise<Id> {
  const [settings, slug] = await Promise.all([platformSettings(), uniqueSlug(input.name)]);
  const plan = await PlanModel.findOne({ key: settings.trialPlanKey, status: 'active' }).lean();
  const orgId = newId();
  const now = new Date();
  await inTransaction(async (session) => {
    await OrganizationModel.create([{ _id: orgId, name: input.name, slug, country: input.country }], { session });
    await OrganizationSettingsModel.create([{ orgId, timezone: input.timezone }], { session });
    await MembershipModel.create([{ orgId, userId, role: 'org_admin' }], { session });
    if (plan) {
      const trialEndsAt = new Date(now.getTime() + settings.trialDays * 86_400_000);
      await PlatformSubscriptionModel.create(
        [{ orgId, planId: plan._id, interval: 'month', amount: plan.priceMonthly, status: 'trialing', currentPeriodStart: now, currentPeriodEnd: trialEndsAt, trialEndsAt }],
        { session },
      );
    }
  });
  return orgId;
}

/** Removes an organization and everything that belongs to it. */
export async function deleteOrganization(orgId: Id) {
  await inTransaction(async (session) => {
    const own = { orgId };
    await TransactionModel.deleteMany(own, { session });
    await SaleModel.deleteMany(own, { session });
    await MrrEventModel.deleteMany(own, { session });
    await CustomerSubscriptionModel.deleteMany(own, { session });
    await CustomerModel.deleteMany(own, { session });
    await ProductModel.deleteMany(own, { session });
    await InvitationModel.deleteMany(own, { session });
    await NotificationModel.deleteMany(own, { session });
    await RoleModel.deleteMany(own, { session });
    await PaymentModel.deleteMany(own, { session });
    await InvoiceModel.deleteMany(own, { session });
    await PlatformSubscriptionModel.deleteMany(own, { session });
    await AuditLogModel.deleteMany(own, { session });
    await OrganizationSettingsModel.deleteMany(own, { session });
    await MembershipModel.deleteMany(own, { session });
    await CounterModel.deleteMany({ _id: { $regex: `^${String(orgId)}:` } }, { session });
    await OrganizationModel.deleteOne({ _id: orgId }, { session });
  });
}
