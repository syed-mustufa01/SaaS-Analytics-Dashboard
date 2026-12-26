import { entitlementsOf, FEATURES, type Entitlements, type Feature } from '../config/entitlements.js';
import { DEFAULT_ROLE_PERMISSIONS, type OrgRole, type Permission } from '../config/permissions.js';
import {
  MembershipModel,
  OrganizationModel,
  OrganizationSettingsModel,
  PlanModel,
  PlatformSubscriptionModel,
  RefreshTokenModel,
  RoleModel,
  UserModel,
  type Plan,
  type PlatformSubscription,
} from '../models/index.js';
import type { Access, OrgContext, UserContext } from '../utils/endpoint.js';
import { forbidden, planRequired, unauthorized } from '../utils/errors.js';
import type { Id } from '../utils/ids.js';

/** A trial that ran out no longer grants anything, even before the scheduled job has closed it. */
export const isRunning = (s: PlatformSubscription | null | undefined, now = new Date()): s is PlatformSubscription =>
  Boolean(s && (s.status === 'active' || s.status === 'past_due' || (s.status === 'trialing' && s.trialEndsAt && s.trialEndsAt > now)));

export async function currentSubscription(orgId: Id): Promise<{ subscription: PlatformSubscription | null; plan: Plan | null }> {
  const subscription = await PlatformSubscriptionModel.findOne({ orgId, status: { $in: ['trialing', 'active', 'past_due'] } }).lean();
  const plan = subscription ? await PlanModel.findById(subscription.planId).lean() : null;
  return { subscription, plan };
}

export async function entitlementsFor(orgId: Id): Promise<Entitlements> {
  const { subscription, plan } = await currentSubscription(orgId);
  return entitlementsOf(isRunning(subscription) ? plan : null);
}

/** The organization's own version of a role if its plan allows one, otherwise the platform default. */
export async function permissionsOf(orgId: Id, role: OrgRole, entitlements: Entitlements): Promise<Permission[]> {
  if (role === 'org_admin') return DEFAULT_ROLE_PERMISSIONS.org_admin;
  const rows = await RoleModel.find({ key: role, orgId: { $in: [orgId, null] } }).lean();
  const own = entitlements.features.includes('custom_permissions') ? rows.find((r) => r.orgId) : undefined;
  return (own ?? rows.find((r) => !r.orgId))?.permissions ?? DEFAULT_ROLE_PERMISSIONS[role];
}

export async function loadUserContext(userId: string, sessionId: string): Promise<UserContext> {
  const [user, session] = await Promise.all([
    UserModel.findById(userId).lean(),
    RefreshTokenModel.findOne({ sessionId, rotatedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }).lean(),
  ]);
  // Checked on every request, so signing out or suspending somebody works at once and not when a token expires.
  if (!user || !session || String(session.userId) !== userId) throw unauthorized('Your session has ended. Please sign in again.', 'SESSION_ENDED');
  if (user.status !== 'active') throw unauthorized('This account is suspended.', 'ACCOUNT_SUSPENDED');
  return { user, sessionId, orgId: session.orgId };
}

/** The organization always comes from the session and a live membership, never from the request. */
export async function loadOrgContext(base: UserContext): Promise<OrgContext> {
  if (!base.orgId) throw forbidden('You are not in an organization.', 'NO_ORGANIZATION');
  const { orgId } = base;
  const [org, membership, settings, { subscription, plan }] = await Promise.all([
    OrganizationModel.findById(orgId).lean(),
    MembershipModel.findOne({ orgId, userId: base.user._id }).lean(),
    OrganizationSettingsModel.findOne({ orgId }).lean(),
    currentSubscription(orgId),
  ]);
  if (!org || !settings || !membership) throw forbidden('You are no longer a member of this organization.', 'NO_ORGANIZATION');
  if (membership.status !== 'active') throw forbidden('Your access to this organization is suspended.', 'MEMBERSHIP_SUSPENDED');
  if (org.status !== 'active') throw forbidden('This organization is suspended. Please contact support.', 'ORGANIZATION_SUSPENDED');
  const entitlements = entitlementsOf(isRunning(subscription) ? plan : null);
  const permissions = await permissionsOf(orgId, membership.role, entitlements);
  return { ...base, orgId, org, membership, settings, subscription, entitlements, permissions };
}

export function requireFeature(entitlements: Entitlements, feature: Feature) {
  if (entitlements.features.includes(feature)) return;
  throw planRequired(`Your plan does not include this: ${FEATURES[feature].toLowerCase()}.`, feature);
}

/** The one place that decides whether a signed-in request may go on. */
export async function authorize(access: Access, session: { userId: string; sessionId: string } | null): Promise<object> {
  if (access === 'public') return {};
  if (!session) throw unauthorized();
  const base = await loadUserContext(session.userId, session.sessionId);
  if (access === 'user') return base;
  if (access === 'platform') {
    if (base.user.platformRole !== 'super_admin') throw forbidden('Only platform administrators can do this.');
    return base;
  }
  const context = await loadOrgContext(base);
  if (!context.permissions.includes(access.permission)) throw forbidden('Your role does not allow this.', 'MISSING_PERMISSION');
  if (access.feature) requireFeature(context.entitlements, access.feature);
  return context;
}
