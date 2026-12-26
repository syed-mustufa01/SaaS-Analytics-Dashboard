import { z } from 'zod';
import { ALL_PERMISSIONS, ORG_ROLES } from '../config/permissions.js';
import { listAudit } from '../services/audit.service.js';
import { search } from '../services/search.service.js';
import * as settings from '../services/settings.service.js';
import * as team from '../services/team.service.js';
import { created, download, endpoint, page } from '../utils/endpoint.js';
import { CURRENCIES } from '../utils/money.js';
import { country, email, idParams, paging, picture, search as q, text } from '../validators/common.js';

const org = 'Organizations';
const tag = 'Team management';
const role = z.enum(ORG_ROLES);
const website = z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Use an address like https://example.com.' })]);

export const organizationEndpoints = [
  endpoint({ method: 'get', path: '/organization', tag: org, summary: 'Profile and settings of your organization', access: { permission: 'org:manage' }, handler: (ctx) => settings.organizationSettings(ctx) }),
  endpoint({
    method: 'patch',
    path: '/organization',
    tag: org,
    summary: 'Change profile, logo, currency or time zone',
    access: { permission: 'org:manage' },
    body: z.object({ name: text(100, 1).optional(), logo: picture.optional(), industry: text(80).optional(), website: website.optional(), country: country.optional(), currency: z.enum(CURRENCIES).optional(), timezone: z.string().max(60).optional() }),
    handler: (ctx) => settings.updateOrganization(ctx, ctx.body),
  }),
  endpoint({
    method: 'get',
    path: '/organization/export',
    tag: org,
    summary: 'Download all data of the organization',
    access: { permission: 'org:manage', feature: 'advanced_organization' },
    limiter: 'export',
    produces: 'application/json',
    handler: async (ctx) => download(`${ctx.org.slug}-data.json`, 'application/json', JSON.stringify(await settings.exportOrganization(ctx))),
  }),
  endpoint({
    method: 'get',
    path: '/organization/activity',
    tag: 'Audit logs',
    summary: 'What happened in your organization',
    access: { permission: 'audit:read', feature: 'advanced_organization' },
    query: z.object({ ...paging(20), q, action: z.enum(['team', 'customer', 'product', 'sale', 'subscription', 'billing', 'organization', 'export', 'auth']).optional() }),
    handler: async (ctx) => {
      const { rows, meta } = await listAudit({ orgId: ctx.orgId }, ctx.query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'get', path: '/search', tag: org, summary: 'Search customers, products, sales and transactions', access: { permission: 'analytics:read' }, query: z.object({ q: text(100, 2) }), handler: (ctx) => search(ctx, ctx.query.q) }),

  endpoint({ method: 'get', path: '/team', tag, summary: 'Members and seats', access: { permission: 'team:read' }, query: z.object({ q, role: role.optional(), status: z.enum(['active', 'suspended']).optional() }), handler: (ctx) => team.listTeam(ctx, ctx.query) }),
  endpoint({
    method: 'get',
    path: '/team/activity',
    tag,
    summary: 'Recent changes to the team',
    access: { permission: 'team:manage' },
    query: z.object(paging(10)),
    handler: async (ctx) => {
      const { rows, meta } = await listAudit({ orgId: ctx.orgId }, { ...ctx.query, q: '', action: 'team' });
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'patch', path: '/team/:id', tag, summary: 'Change the role of a member, suspend or reactivate', access: { permission: 'team:manage' }, params: idParams, body: z.object({ role: role.optional(), status: z.enum(['active', 'suspended']).optional() }), handler: (ctx) => team.updateMember(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'delete', path: '/team/:id', tag, summary: 'Remove a member', access: { permission: 'team:manage' }, params: idParams, handler: (ctx) => team.removeMember(ctx, ctx.params.id) }),
  endpoint({ method: 'get', path: '/invitations', tag, summary: 'Open invitations', access: { permission: 'team:manage' }, handler: (ctx) => team.listInvitations(ctx.orgId) }),
  endpoint({ method: 'post', path: '/invitations', tag, summary: 'Invite somebody by email', access: { permission: 'team:manage' }, limiter: 'email', body: z.object({ email, role }), handler: async (ctx) => created(await team.invite(ctx, ctx.body)) }),
  endpoint({ method: 'post', path: '/invitations/:id/resend', tag, summary: 'Send an invitation again with a new link', access: { permission: 'team:manage' }, limiter: 'email', params: idParams, handler: (ctx) => team.resendInvitation(ctx, ctx.params.id) }),
  endpoint({ method: 'delete', path: '/invitations/:id', tag, summary: 'Withdraw an invitation', access: { permission: 'team:manage' }, params: idParams, handler: (ctx) => team.revokeInvitation(ctx, ctx.params.id) }),
  endpoint({ method: 'get', path: '/roles', tag, summary: 'What each role may do', access: { permission: 'team:read' }, handler: (ctx) => team.listRoles(ctx) }),
  endpoint({ method: 'put', path: '/roles/:key', tag, summary: 'Change what a role may do', access: { permission: 'org:manage', feature: 'custom_permissions' }, params: z.object({ key: role }), body: z.object({ permissions: z.array(z.enum(ALL_PERMISSIONS)).max(50) }), handler: (ctx) => team.updateRole(ctx, ctx.params.key, [...new Set(ctx.body.permissions)]) }),
];
