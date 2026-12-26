import { ADMIN_ONLY_PERMISSIONS, ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, ORG_ROLES, PERMISSIONS, ROLE_LABELS, type OrgRole, type Permission } from '../config/permissions.js';
import { InvitationModel, MembershipModel, RefreshTokenModel, RoleModel, UserModel } from '../models/index.js';
import { hashToken, randomToken } from '../utils/crypto.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { AppError, conflict, invalid, notFound, planRequired } from '../utils/errors.js';
import { oid, sameId, type Id } from '../utils/ids.js';
import { sendInvitation } from '../utils/mailer.js';
import { audit } from './audit.service.js';
import { notifyOrg, notifyUsers } from './notify.service.js';
import { permissionsOf } from './context.service.js';

type Ctx = OrgContext & { meta: RequestMeta };
const WEEK = 7 * 86_400_000;

/** People and open invitations both take a seat. */
export async function seatsUsed(orgId: Id) {
  const [members, invitations] = await Promise.all([MembershipModel.countDocuments({ orgId }), InvitationModel.countDocuments({ orgId, status: 'pending', expiresAt: { $gt: new Date() } })]);
  return members + invitations;
}

async function requireSeat(ctx: OrgContext) {
  const limit = ctx.entitlements.limits.teamMembers;
  if (limit !== null && (await seatsUsed(ctx.orgId)) >= limit) {
    throw planRequired(`Your plan includes ${limit} team member${limit === 1 ? '' : 's'}. Upgrade to add more.`, 'teamMembers');
  }
}

export async function listTeam(ctx: OrgContext, query: { q: string; role?: OrgRole; status?: 'active' | 'suspended' }) {
  const memberships = await MembershipModel.find({ orgId: ctx.orgId, ...(query.role ? { role: query.role } : {}), ...(query.status ? { status: query.status } : {}) }).sort({ createdAt: 1 }).lean();
  const ids = memberships.map((m) => m.userId);
  const [users, activity] = await Promise.all([
    UserModel.find({ _id: { $in: ids } }, { name: 1, email: 1, avatar: 1, jobTitle: 1 }).lean(),
    RefreshTokenModel.aggregate<{ _id: Id; at: Date }>([{ $match: { userId: { $in: ids }, orgId: ctx.orgId } }, { $group: { _id: '$userId', at: { $max: '$lastUsedAt' } } }]),
  ]);
  const needle = query.q.toLowerCase();
  const members = memberships.flatMap((m) => {
    const user = users.find((u) => sameId(u._id, m.userId));
    if (!user || (needle && !`${user.name} ${user.email}`.toLowerCase().includes(needle))) return [];
    return [{ id: String(m._id), userId: String(m.userId), name: user.name, email: user.email, avatar: user.avatar, jobTitle: user.jobTitle, role: m.role, status: m.status, joinedAt: m.createdAt, lastActiveAt: activity.find((a) => sameId(a._id, m.userId))?.at ?? null }];
  });
  return { members, seats: { used: await seatsUsed(ctx.orgId), limit: ctx.entitlements.limits.teamMembers } };
}

export async function listInvitations(orgId: Id) {
  const rows = await InvitationModel.find({ orgId, status: 'pending' }).sort({ lastSentAt: -1 }).lean();
  return rows.map((r) => ({ id: String(r._id), email: r.email, role: r.role, invitedBy: r.invitedByName, lastSentAt: r.lastSentAt, expiresAt: r.expiresAt, expired: r.expiresAt <= new Date() }));
}

export async function invite(ctx: Ctx, input: { email: string; role: OrgRole }) {
  const existing = await UserModel.findOne({ email: input.email }, { _id: 1, platformRole: 1 }).lean();
  if (existing && (await MembershipModel.exists({ orgId: ctx.orgId, userId: existing._id }))) throw invalid('email', 'This person is already in your team.');
  const now = new Date();
  if (await InvitationModel.exists({ orgId: ctx.orgId, email: input.email, status: 'pending', expiresAt: { $gt: now } })) throw invalid('email', 'This person already has an open invitation.');
  await requireSeat(ctx);
  await InvitationModel.updateMany({ orgId: ctx.orgId, email: input.email, status: 'pending' }, { $set: { status: 'revoked' } });
  const token = randomToken();
  await InvitationModel.create({ orgId: ctx.orgId, email: input.email, role: input.role, tokenHash: hashToken(token), invitedBy: ctx.user._id, invitedByName: ctx.user.name, expiresAt: new Date(now.getTime() + WEEK), lastSentAt: now });
  await audit(ctx, { action: 'team.invited', summary: `Invited ${input.email} as ${ROLE_LABELS[input.role]}`, targetType: 'invitation' });
  await notifyOrg(ctx.orgId, 'team:manage', { type: 'team', title: 'Invitation sent', body: `${ctx.user.name} invited ${input.email}.`, link: '/app/team' });
  if (existing) await notifyUsers([existing._id], null, { type: 'team', title: `Join ${ctx.org.name}`, body: `${ctx.user.name} invited you. Open the link in your email to accept.` });
  return sendInvitation(input.email, ctx.org.name, ctx.user.name, token);
}

export async function resendInvitation(ctx: Ctx, id: string) {
  const token = randomToken();
  const now = new Date();
  // The old link stops working, because only one token is stored.
  const row = await InvitationModel.findOneAndUpdate({ _id: oid(id), orgId: ctx.orgId, status: 'pending' }, { $set: { tokenHash: hashToken(token), lastSentAt: now, expiresAt: new Date(now.getTime() + WEEK) } }).lean();
  if (!row) throw notFound('Invitation');
  await audit(ctx, { action: 'team.invitation_resent', summary: `Sent the invitation for ${row.email} again`, targetType: 'invitation', targetId: id });
  return sendInvitation(row.email, ctx.org.name, ctx.user.name, token);
}

export async function revokeInvitation(ctx: Ctx, id: string) {
  const row = await InvitationModel.findOneAndUpdate({ _id: oid(id), orgId: ctx.orgId, status: 'pending' }, { $set: { status: 'revoked' } }).lean();
  if (!row) throw notFound('Invitation');
  await audit(ctx, { action: 'team.invitation_revoked', summary: `Withdrew the invitation for ${row.email}`, targetType: 'invitation', targetId: id });
}

async function member(ctx: OrgContext, id: string) {
  const membership = await MembershipModel.findOne({ _id: oid(id), orgId: ctx.orgId }).lean();
  const user = membership && (await UserModel.findById(membership.userId, { name: 1 }).lean());
  if (!membership || !user) throw notFound('Team member');
  return { membership, name: user.name };
}

/** An organization always keeps an active administrator. */
async function keepAnAdmin(orgId: Id, exceptId: Id) {
  if (!(await MembershipModel.exists({ orgId, _id: { $ne: exceptId }, role: 'org_admin', status: 'active' }))) throw conflict('Your organization needs at least one active administrator.', 'LAST_ADMIN');
}

export async function updateMember(ctx: Ctx, id: string, input: { role?: OrgRole; status?: 'active' | 'suspended' }) {
  const { membership, name } = await member(ctx, id);
  if (sameId(membership.userId, ctx.user._id)) throw conflict('You cannot change your own role or status.', 'OWN_MEMBERSHIP');
  const demoted = (input.role && input.role !== 'org_admin') || input.status === 'suspended';
  if (membership.role === 'org_admin' && demoted) await keepAnAdmin(ctx.orgId, membership._id);
  await MembershipModel.updateOne({ _id: membership._id, orgId: ctx.orgId }, { $set: input });
  if (input.role && input.role !== membership.role) {
    await audit(ctx, { action: 'team.role_changed', summary: `Changed ${name} from ${ROLE_LABELS[membership.role]} to ${ROLE_LABELS[input.role]}`, targetType: 'user', targetId: membership.userId });
    await notifyUsers([membership.userId], ctx.orgId, { type: 'team', title: 'Your role changed', body: `You are now ${ROLE_LABELS[input.role]} in ${ctx.org.name}.` });
  }
  if (input.status && input.status !== membership.status) {
    await audit(ctx, { action: input.status === 'suspended' ? 'team.suspended' : 'team.reactivated', summary: `${input.status === 'suspended' ? 'Suspended' : 'Reactivated'} ${name}`, targetType: 'user', targetId: membership.userId });
  }
}

export async function removeMember(ctx: Ctx, id: string) {
  const { membership, name } = await member(ctx, id);
  if (sameId(membership.userId, ctx.user._id)) throw conflict('You cannot remove yourself.', 'OWN_MEMBERSHIP');
  if (membership.role === 'org_admin') await keepAnAdmin(ctx.orgId, membership._id);
  await MembershipModel.deleteOne({ _id: membership._id, orgId: ctx.orgId });
  await RefreshTokenModel.updateMany({ userId: membership.userId, orgId: ctx.orgId }, { $set: { orgId: null } });
  await audit(ctx, { action: 'team.removed', summary: `Removed ${name} from the team`, targetType: 'user', targetId: membership.userId });
}

export async function listRoles(ctx: OrgContext) {
  const roles = await Promise.all(
    ORG_ROLES.map(async (key) => ({ key, label: ROLE_LABELS[key], editable: key !== 'org_admin', permissions: await permissionsOf(ctx.orgId, key, ctx.entitlements), defaults: DEFAULT_ROLE_PERMISSIONS[key] })),
  );
  return { roles, permissions: ALL_PERMISSIONS.map((key) => ({ key, label: PERMISSIONS[key], adminOnly: ADMIN_ONLY_PERMISSIONS.includes(key) })) };
}

export async function updateRole(ctx: Ctx, key: OrgRole, permissions: Permission[]) {
  if (key === 'org_admin') throw conflict('Administrators always have every permission.', 'ROLE_FIXED');
  const refused = permissions.filter((p) => ADMIN_ONLY_PERMISSIONS.includes(p));
  if (refused.length) throw new AppError(422, 'VALIDATION_ERROR', 'Only administrators can have these permissions.', refused);
  await RoleModel.updateOne({ orgId: ctx.orgId, key }, { $set: { permissions } }, { upsert: true });
  await audit(ctx, { action: 'team.permissions_changed', summary: `Changed what the role ${ROLE_LABELS[key]} can do`, targetType: 'role', targetId: key });
}
