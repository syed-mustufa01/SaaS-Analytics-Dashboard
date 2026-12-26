import { AuditLogModel } from '../models/index.js';
import type { RequestMeta, UserContext } from '../utils/endpoint.js';
import type { Id } from '../utils/ids.js';
import { contains, pageMeta, skipOf, type Page } from '../utils/list.js';

export interface AuditEntry {
  action: string;
  summary: string;
  targetType?: string;
  targetId?: string | Id;
}

const write = (orgId: Id | null, actor: { id: Id | null; name: string }, entry: AuditEntry, ip = '') =>
  AuditLogModel.create({
    orgId,
    actorId: actor.id,
    actorName: actor.name,
    action: entry.action,
    summary: entry.summary.slice(0, 400),
    targetType: entry.targetType ?? '',
    targetId: String(entry.targetId ?? ''),
    ip,
    createdAt: new Date(),
  });

/** Records an action in the organization the session is looking at. */
export const audit = (ctx: UserContext & { meta: RequestMeta }, entry: AuditEntry) => write(ctx.orgId, { id: ctx.user._id, name: ctx.user.name }, entry, ctx.meta.ip);
/** Records an action of a platform administrator, visible to the organization it concerns, if any. */
export const auditPlatform = (ctx: UserContext & { meta: RequestMeta }, orgId: Id | null, entry: AuditEntry) =>
  write(orgId, { id: ctx.user._id, name: `${ctx.user.name} (Tessaly)` }, entry, ctx.meta.ip);
export const auditSystem = (orgId: Id | null, name: string, entry: AuditEntry) => write(orgId, { id: null, name }, entry);

export async function listAudit(scope: { orgId?: Id }, query: Page & { q: string; action?: string; actorId?: Id }) {
  const filter = {
    ...scope,
    ...(query.actorId ? { actorId: query.actorId } : {}),
    ...(query.action ? { action: { $regex: `^${query.action}\\.` } } : {}),
    ...(query.q ? { $or: [{ summary: contains(query.q) }, { actorName: contains(query.q) }] } : {}),
  };
  const [rows, total] = await Promise.all([
    AuditLogModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skipOf(query)).limit(query.pageSize).lean(),
    AuditLogModel.countDocuments(filter),
  ]);
  return {
    rows: rows.map((r) => ({ id: String(r._id), orgId: r.orgId && String(r.orgId), actor: r.actorName, action: r.action, summary: r.summary, targetType: r.targetType, ip: r.ip, createdAt: r.createdAt })),
    meta: pageMeta(query, total),
  };
}
