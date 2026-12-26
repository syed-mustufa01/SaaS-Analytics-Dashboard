import type { z } from 'zod';
import type { Entitlements, Feature } from '../config/entitlements.js';
import type { Permission } from '../config/permissions.js';
import type { Membership, Organization, OrganizationSettings, PlatformSubscription, User } from '../models/index.js';
import type { PageMeta } from './list.js';

/**
 * Who may call an endpoint. There is no default: every endpoint has to say it,
 * and the same declaration guards the route and appears in the API docs.
 */
export type Access = 'public' | 'user' | 'platform' | { permission: Permission; feature?: Feature };
export type LimiterName = 'login' | 'register' | 'email' | 'password' | 'export';

export interface RequestMeta {
  ip: string;
  userAgent: string;
  refreshToken: string | null;
}
export interface UserContext {
  user: User;
  sessionId: string;
  orgId: Organization['_id'] | null;
}
export interface OrgContext extends UserContext {
  orgId: Organization['_id'];
  org: Organization;
  membership: Membership;
  permissions: Permission[];
  settings: OrganizationSettings;
  subscription: PlatformSubscription | null;
  entitlements: Entitlements;
}
type ContextFor<A extends Access> = A extends 'public' ? object : A extends 'user' | 'platform' ? UserContext : OrgContext;

type Schema = z.ZodType | undefined;
type Out<S> = S extends z.ZodType ? z.output<S> : undefined;

export type HandlerContext<A extends Access, P extends Schema, Q extends Schema, B extends Schema> = ContextFor<A> & {
  params: Out<P>;
  query: Out<Q>;
  body: Out<B>;
  meta: RequestMeta;
};

export interface EndpointDefinition {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** Relative to /api/v1, for example "/customers/:id". */
  path: string;
  tag: string;
  summary: string;
  access: Access;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  limiter?: LimiterName;
  /** Content type of a download. */
  produces?: string;
  // The context type is checked where the endpoint is defined.
  handler: (ctx: never) => Promise<unknown>;
}

export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  /** Without it the browser forgets the refresh cookie when it closes. */
  refreshExpires?: Date;
}

/** What a handler answers when plain data is not enough. */
export class Reply {
  constructor(
    readonly data: unknown,
    readonly options: { status?: number; meta?: PageMeta; signIn?: Tokens; signOut?: boolean; file?: { name: string; type: string; content: string | Buffer } } = {},
  ) {}
}
export const created = (data: unknown) => new Reply(data, { status: 201 });
export const page = (data: unknown, meta: PageMeta) => new Reply(data, { meta });
export const download = (name: string, type: string, content: string | Buffer) => new Reply(null, { file: { name, type, content } });
export const csvFile = (name: string, content: string) => download(`${name}.csv`, 'text/csv; charset=utf-8', content);

export function endpoint<const A extends Access, P extends Schema = undefined, Q extends Schema = undefined, B extends Schema = undefined>(
  definition: Omit<EndpointDefinition, 'access' | 'params' | 'query' | 'body' | 'handler'> & {
    access: A;
    params?: P;
    query?: Q;
    body?: B;
    handler: (ctx: HandlerContext<A, P, Q, B>) => Promise<unknown>;
  },
): EndpointDefinition {
  return definition as unknown as EndpointDefinition;
}
