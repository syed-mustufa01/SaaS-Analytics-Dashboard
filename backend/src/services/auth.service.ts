import {
  AuditLogModel,
  EmailVerificationTokenModel,
  InvitationModel,
  MembershipModel,
  NotificationModel,
  OrganizationModel,
  PasswordResetTokenModel,
  PlanModel,
  PlatformSubscriptionModel,
  RefreshTokenModel,
  UserModel,
  UserSettingsModel,
  type User,
} from '../models/index.js';
import { ROLE_LABELS } from '../config/permissions.js';
import { hashToken, randomToken } from '../utils/crypto.js';
import type { RequestMeta, Tokens, UserContext } from '../utils/endpoint.js';
import { AppError, badRequest, conflict, forbidden, invalid, isDuplicateKey, unauthorized } from '../utils/errors.js';
import { newId, oid, type Id } from '../utils/ids.js';
import { sendPasswordReset, sendVerification } from '../utils/mailer.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../utils/password.js';
import { password as passwordRules } from '../validators/common.js';
import { auditSystem } from './audit.service.js';
import { isRunning, loadOrgContext } from './context.service.js';
import { notifyOrg, notifyPlatform } from './notify.service.js';
import { createOrganization, deleteOrganization, platformSettings } from './organization.service.js';
import { defaultOrganization, revokeSessions, startSession, switchSession } from './session.service.js';

const HOUR = 3_600_000;

export async function createUser(input: { name: string; email: string; password: string }, verified = false): Promise<User> {
  const _id = newId();
  try {
    await UserModel.create({ _id, name: input.name, email: input.email, passwordHash: await hashPassword(input.password), emailVerifiedAt: verified ? new Date() : null });
  } catch (error) {
    if (isDuplicateKey(error)) throw conflict('There is already an account with this email address.', 'EMAIL_TAKEN');
    throw error;
  }
  await UserSettingsModel.create({ userId: _id });
  return (await UserModel.findById(_id).lean())!;
}

async function issueVerification(user: Pick<User, '_id' | 'email' | 'name'>) {
  const token = randomToken();
  await EmailVerificationTokenModel.deleteMany({ userId: user._id });
  await EmailVerificationTokenModel.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 24 * HOUR) });
  return sendVerification(user.email, user.name, token);
}

export async function register(input: { name: string; email: string; password: string; organization: string; country: string; timezone: string }) {
  if (!(await platformSettings()).registrationOpen) throw forbidden('New registrations are closed at the moment.', 'REGISTRATION_CLOSED');
  const user = await createUser(input);
  const orgId = await createOrganization(user._id, { name: input.organization, country: input.country, timezone: input.timezone });
  await auditSystem(orgId, user.name, { action: 'organization.created', summary: `Created the organization ${input.organization}`, targetType: 'organization', targetId: orgId });
  await notifyPlatform({ type: 'admin', title: 'New organization', body: `${input.organization} registered.`, link: '/admin/organizations' });
  return { email: user.email, ...(await issueVerification(user)) };
}

export async function verifyEmail(token: string) {
  const row = await EmailVerificationTokenModel.findOneAndDelete({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } }).lean();
  if (!row) throw badRequest('This link has expired or was already used.', 'INVALID_TOKEN');
  await UserModel.updateOne({ _id: row.userId, emailVerifiedAt: null }, { $set: { emailVerifiedAt: new Date() } });
}

/** Answers the same whether or not the address has an account. */
export async function resendVerification(email: string) {
  const user = await UserModel.findOne({ email }).lean();
  return user && !user.emailVerifiedAt ? issueVerification(user) : {};
}

export async function login(input: { email: string; password: string; remember: boolean }, meta: RequestMeta): Promise<Tokens> {
  const user = await UserModel.findOne({ email: input.email }).lean();
  const wrong = unauthorized('The email address or password is not correct.', 'INVALID_CREDENTIALS');
  if (!user) {
    await burnPasswordCheck(input.password);
    throw wrong;
  }
  if (!(await verifyPassword(input.password, user.passwordHash))) throw wrong;
  // Said only to somebody who knows the password.
  if (user.status !== 'active') throw forbidden('This account is suspended. Please contact support.', 'ACCOUNT_SUSPENDED');
  if (!user.emailVerifiedAt) throw forbidden('Please confirm your email address first.', 'EMAIL_NOT_VERIFIED');
  await UserModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  const orgId = await defaultOrganization(user._id);
  await AuditLogModel.create({ orgId, actorId: user._id, actorName: user.name, action: 'auth.login', summary: 'Signed in', ip: meta.ip, createdAt: new Date() });
  return startSession(user, orgId, input.remember, meta);
}

export async function logout(refreshToken: string | null) {
  if (!refreshToken) return;
  const row = await RefreshTokenModel.findOne({ tokenHash: hashToken(refreshToken) }).lean();
  if (row) await revokeSessions({ sessionId: row.sessionId });
}

export async function forgotPassword(email: string) {
  const user = await UserModel.findOne({ email, status: 'active' }).lean();
  if (!user) return {};
  const token = randomToken();
  await PasswordResetTokenModel.deleteMany({ userId: user._id });
  await PasswordResetTokenModel.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + HOUR) });
  return sendPasswordReset(user.email, user.name, token);
}

export async function resetPassword(token: string, password: string) {
  const row = await PasswordResetTokenModel.findOneAndDelete({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } }).lean();
  if (!row) throw badRequest('This link has expired or was already used.', 'INVALID_TOKEN');
  // Whoever opened the link controls the address, so it counts as confirmed.
  await UserModel.updateOne({ _id: row.userId }, { $set: { passwordHash: await hashPassword(password), emailVerifiedAt: new Date() } });
  await revokeSessions({ userId: row.userId });
}

export async function confirmPassword(user: User, password: string, path = 'password') {
  if (!(await verifyPassword(password, user.passwordHash))) throw invalid(path, 'This password is not correct.');
}

export async function changePassword(ctx: UserContext, current: string, next: string) {
  await confirmPassword(ctx.user, current, 'currentPassword');
  await UserModel.updateOne({ _id: ctx.user._id }, { $set: { passwordHash: await hashPassword(next) } });
  await revokeSessions({ userId: ctx.user._id, sessionId: { $ne: ctx.sessionId } });
}

/** Everything the web app needs to draw itself for this person. The server checks all of it again on each request. */
export async function describeSession(ctx: UserContext) {
  const { user } = ctx;
  const [settings, memberships, platform] = await Promise.all([UserSettingsModel.findOne({ userId: user._id }).lean(), MembershipModel.find({ userId: user._id }).lean(), platformSettings()]);
  const organizations = await OrganizationModel.find({ _id: { $in: memberships.map((m) => m.orgId) } }, { name: 1, logo: 1, status: 1 }).lean();
  let organization = null;
  let organizationIssue: string | null = null;
  if (ctx.orgId) {
    try {
      const org = await loadOrgContext(ctx);
      const plan = org.subscription && (await PlanModel.findById(org.subscription.planId).lean());
      organization = {
        id: String(org.orgId),
        name: org.org.name,
        slug: org.org.slug,
        logo: org.org.logo,
        role: org.membership.role,
        roleLabel: ROLE_LABELS[org.membership.role],
        permissions: org.permissions,
        entitlements: org.entitlements,
        currency: org.settings.currency,
        timezone: org.settings.timezone,
        subscription: org.subscription && plan ? { status: org.subscription.status, running: isRunning(org.subscription), planName: plan.name, trialEndsAt: org.subscription.trialEndsAt, cancelAtPeriodEnd: org.subscription.cancelAtPeriodEnd, currentPeriodEnd: org.subscription.currentPeriodEnd } : null,
      };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      organizationIssue = error.code;
    }
  }
  return {
    user: { id: String(user._id), name: user.name, email: user.email, avatar: user.avatar, jobTitle: user.jobTitle, isSuperAdmin: user.platformRole === 'super_admin', createdAt: user.createdAt },
    preferences: { theme: settings?.theme ?? 'system', dateFormat: settings?.dateFormat ?? 'MMM D, YYYY', mutedNotifications: settings?.mutedNotifications ?? [] },
    organization,
    organizationIssue,
    organizations: memberships.flatMap((m) => {
      const org = organizations.find((o) => String(o._id) === String(m.orgId));
      return org ? [{ id: String(org._id), name: org.name, logo: org.logo, role: ROLE_LABELS[m.role], available: m.status === 'active' && org.status === 'active' }] : [];
    }),
    banner: platform.banner,
    supportEmail: platform.supportEmail,
  };
}

export async function switchOrganization(ctx: UserContext, orgId: string) {
  // Goes through the same checks as every request, so only a live membership works.
  await loadOrgContext({ ...ctx, orgId: oid(orgId) });
  await switchSession(ctx.sessionId, oid(orgId));
}

// --------------------------------------------------------- invitations

async function openInvitation(token: string) {
  const invitation = await InvitationModel.findOne({ tokenHash: hashToken(token), status: 'pending', expiresAt: { $gt: new Date() } }).lean();
  const org = invitation && (await OrganizationModel.findOne({ _id: invitation.orgId, status: 'active' }).lean());
  if (!invitation || !org) throw badRequest('This invitation has expired or was withdrawn.', 'INVALID_TOKEN');
  return { invitation, org };
}

export async function describeInvitation(token: string) {
  const { invitation, org } = await openInvitation(token);
  return {
    email: invitation.email,
    organization: org.name,
    role: ROLE_LABELS[invitation.role],
    invitedBy: invitation.invitedByName,
    hasAccount: Boolean(await UserModel.exists({ email: invitation.email })),
  };
}

export async function acceptInvitation(input: { token: string; name: string; password: string }, meta: RequestMeta): Promise<Tokens> {
  const { invitation, org } = await openInvitation(input.token);
  let user: User | null = await UserModel.findOne({ email: invitation.email }).lean();
  if (user) {
    if (user.status !== 'active') throw forbidden('This account is suspended.', 'ACCOUNT_SUSPENDED');
    await confirmPassword(user, input.password);
  } else {
    if (!input.name) throw invalid('name', 'Enter your name.');
    const strong = passwordRules.safeParse(input.password);
    if (!strong.success) throw invalid('password', strong.error.issues[0]!.message);
    user = await createUser({ name: input.name, email: invitation.email, password: input.password }, true);
  }
  // Claims the invitation first, so two clicks cannot use it twice.
  const claimed = await InvitationModel.findOneAndUpdate({ _id: invitation._id, status: 'pending' }, { $set: { status: 'accepted' } }).lean();
  if (!claimed) throw badRequest('This invitation was already used.', 'INVALID_TOKEN');
  await MembershipModel.updateOne({ orgId: org._id, userId: user._id }, { $setOnInsert: { orgId: org._id, userId: user._id, role: invitation.role, status: 'active' } }, { upsert: true });
  await UserModel.updateOne({ _id: user._id, emailVerifiedAt: null }, { $set: { emailVerifiedAt: new Date() } });
  await auditSystem(org._id, user.name, { action: 'team.joined', summary: `${user.name} joined as ${ROLE_LABELS[invitation.role]}`, targetType: 'user', targetId: user._id });
  await notifyOrg(org._id, 'team:manage', { type: 'team', title: 'Invitation accepted', body: `${user.name} joined your team.`, link: '/app/team' });
  return startSession(user, org._id, false, meta);
}

// ----------------------------------------------------- account deletion

/** Works out what deleting the account would do to organizations, and refuses what would leave others stranded. */
async function organizationsToDelete(userId: Id): Promise<Id[]> {
  const memberships = await MembershipModel.find({ userId }).lean();
  const gone: Id[] = [];
  for (const m of memberships) {
    const others = await MembershipModel.find({ orgId: m.orgId, userId: { $ne: userId } }).lean();
    if (!others.length) {
      const paid = await PlatformSubscriptionModel.exists({ orgId: m.orgId, status: { $in: ['active', 'past_due', 'trialing'] }, stripeSubscriptionId: { $ne: null }, cancelAtPeriodEnd: false });
      if (paid) throw conflict('Cancel your Tessaly subscription before you delete your account.', 'SUBSCRIPTION_RUNNING');
      gone.push(m.orgId);
    } else if (m.role === 'org_admin' && !others.some((o) => o.role === 'org_admin' && o.status === 'active')) {
      throw conflict('Make somebody else an administrator of your organization first.', 'LAST_ADMIN');
    }
  }
  return gone;
}

export async function deleteAccount(ctx: UserContext, password: string) {
  await confirmPassword(ctx.user, password);
  const userId = ctx.user._id;
  if (ctx.user.platformRole === 'super_admin' && (await UserModel.countDocuments({ platformRole: 'super_admin', status: 'active' })) <= 1) {
    throw conflict('The last platform administrator cannot be deleted.', 'LAST_ADMIN');
  }
  for (const orgId of await organizationsToDelete(userId)) await deleteOrganization(orgId);
  await Promise.all([
    MembershipModel.deleteMany({ userId }),
    NotificationModel.deleteMany({ userId }),
    UserSettingsModel.deleteMany({ userId }),
    PasswordResetTokenModel.deleteMany({ userId }),
    EmailVerificationTokenModel.deleteMany({ userId }),
    RefreshTokenModel.deleteMany({ userId }),
  ]);
  await UserModel.deleteOne({ _id: userId });
}

export async function exportAccount(ctx: UserContext) {
  const { passwordHash: _hash, ...user } = ctx.user;
  const [settings, memberships, notifications, activity] = await Promise.all([
    UserSettingsModel.findOne({ userId: user._id }).lean(),
    MembershipModel.find({ userId: user._id }).lean(),
    NotificationModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(1000).lean(),
    AuditLogModel.find({ actorId: user._id }).sort({ createdAt: -1 }).limit(5000).lean(),
  ]);
  return { exportedAt: new Date(), user, settings, memberships, notifications, activity };
}

