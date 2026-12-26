import { CustomerModel, CustomerSubscriptionModel, OrganizationModel, OrganizationSettingsModel, ProductModel, SaleModel, TransactionModel, UserModel, UserSettingsModel, type UserSettings } from '../models/index.js';
import { isTimeZone } from '../utils/dates.js';
import type { OrgContext, RequestMeta, UserContext } from '../utils/endpoint.js';
import { conflict, invalid } from '../utils/errors.js';
import type { Id } from '../utils/ids.js';
import type { Currency } from '../utils/money.js';
import { audit } from './audit.service.js';

export async function updateProfile(ctx: UserContext, input: { name?: string; jobTitle?: string; avatar?: string | null }) {
  await UserModel.updateOne({ _id: ctx.user._id }, { $set: input });
}
export async function updatePreferences(ctx: UserContext, input: Partial<Pick<UserSettings, 'theme' | 'dateFormat' | 'mutedNotifications'>>) {
  await UserSettingsModel.updateOne({ userId: ctx.user._id }, { $set: input }, { upsert: true });
}

/** With amounts on record, another currency would silently change what they mean. */
export const currencyLocked = async (orgId: Id) =>
  Boolean((await ProductModel.exists({ orgId })) ?? (await SaleModel.exists({ orgId })) ?? (await TransactionModel.exists({ orgId })));

export async function organizationSettings(ctx: OrgContext) {
  const { org, settings } = ctx;
  return {
    name: org.name,
    slug: org.slug,
    logo: org.logo,
    industry: org.industry,
    website: org.website,
    country: org.country,
    createdAt: org.createdAt,
    currency: settings.currency,
    timezone: settings.timezone,
    currencyLocked: await currencyLocked(ctx.orgId),
  };
}

export async function updateOrganization(ctx: OrgContext & { meta: RequestMeta }, input: { name?: string; logo?: string | null; industry?: string; website?: string; country?: string; currency?: Currency; timezone?: string }) {
  const { currency, timezone, ...profile } = input;
  if (timezone && !isTimeZone(timezone)) throw invalid('timezone', 'Choose a time zone.');
  if (currency && currency !== ctx.settings.currency && (await currencyLocked(ctx.orgId))) {
    throw conflict('The currency is fixed once there are products or sales, because amounts are never converted.', 'CURRENCY_LOCKED');
  }
  if (Object.keys(profile).length) await OrganizationModel.updateOne({ _id: ctx.orgId }, { $set: profile });
  if (currency || timezone) await OrganizationSettingsModel.updateOne({ orgId: ctx.orgId }, { $set: { ...(currency ? { currency } : {}), ...(timezone ? { timezone } : {}) } });
  await audit(ctx, { action: 'organization.updated', summary: 'Changed the organization settings', targetType: 'organization', targetId: ctx.orgId });
}

export async function exportOrganization(ctx: OrgContext & { meta: RequestMeta }) {
  const own = { orgId: ctx.orgId };
  const [customers, products, sales, transactions, subscriptions] = await Promise.all([
    CustomerModel.find(own).lean(),
    ProductModel.find(own).lean(),
    SaleModel.find(own).lean(),
    TransactionModel.find(own).lean(),
    CustomerSubscriptionModel.find(own).lean(),
  ]);
  await audit(ctx, { action: 'export.organization', summary: 'Exported all data of the organization' });
  return { exportedAt: new Date(), amountsIn: `${ctx.settings.currency}, minor units`, organization: ctx.org, customers, products, sales, transactions, subscriptions };
}
