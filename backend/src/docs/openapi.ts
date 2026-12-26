import { z } from 'zod';
import { FEATURES } from '../config/entitlements.js';
import { PERMISSIONS } from '../config/permissions.js';
import { endpoints } from '../routes/index.js';
import type { EndpointDefinition } from '../utils/endpoint.js';

type Json = Record<string, unknown>;
const schemaOf = (schema: z.ZodType): Json => {
  const { $schema: _version, ...json } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json;
  return json;
};

function parameters(schema: z.ZodType | undefined, where: 'path' | 'query') {
  if (!schema) return [];
  const { properties = {}, required = [] } = schemaOf(schema) as { properties?: Record<string, Json>; required?: string[] };
  return Object.entries(properties).map(([name, property]) => ({ name, in: where, required: where === 'path' || required.includes(name), schema: property }));
}

const describeAccess = (def: EndpointDefinition) =>
  def.access === 'public'
    ? 'No sign-in needed.'
    : def.access === 'user'
      ? 'Any signed-in user.'
      : def.access === 'platform'
        ? 'Platform administrators only.'
        : `Needs the permission \`${def.access.permission}\` (${PERMISSIONS[def.access.permission]})${def.access.feature ? ` and a plan with \`${def.access.feature}\` (${FEATURES[def.access.feature]})` : ''}.`;

const error = (description: string) => ({ description, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } });

export function openApiDocument(): Json {
  const paths: Record<string, Json> = {};
  for (const def of endpoints) {
    const path = def.path.replace(/:(\w+)/g, '{$1}');
    paths[path] ??= {};
    paths[path][def.method] = {
      tags: [def.tag],
      summary: def.summary,
      description: describeAccess(def),
      operationId: `${def.method}${def.path.replace(/[/:-]+(\w)/g, (_m, c: string) => c.toUpperCase())}`,
      security: def.access === 'public' ? [] : [{ session: [] }],
      parameters: [...parameters(def.params, 'path'), ...parameters(def.query, 'query')],
      ...(def.body ? { requestBody: { required: true, content: { 'application/json': { schema: schemaOf(def.body) } } } } : {}),
      responses: {
        '200': def.produces
          ? { description: 'The file', content: { [def.produces]: { schema: { type: 'string', format: 'binary' } } } }
          : { description: 'Success', content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } } },
        ...(def.access === 'public' ? {} : { '401': error('Not signed in') }),
        ...(typeof def.access === 'object' || def.access === 'platform' ? { '403': error('Not allowed for this role') } : {}),
        ...(typeof def.access === 'object' && def.access.feature ? { '402': error('Not included in the plan') } : {}),
        ...(def.params ? { '404': error('Not found, or it belongs to another organization') } : {}),
        ...(def.body || def.query ? { '422': error('The request is not valid') } : {}),
        ...(def.limiter ? { '429': error('Too many attempts') } : {}),
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Tessaly API',
      version: '1.0.0',
      description:
        'Amounts are whole minor units (4900 is 49.00). Sign in with `POST /auth/login`; the browser then sends the session cookies. Requests that change something need the header `X-Requested-With: tessaly`. The organization always comes from the session, never from the request.',
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'tessaly_access' } },
      schemas: {
        Success: {
          type: 'object',
          required: ['success', 'data'],
          properties: { success: { const: true }, data: {}, meta: { type: 'object', properties: { page: { type: 'integer' }, pageSize: { type: 'integer' }, total: { type: 'integer' }, pages: { type: 'integer' } } } },
        },
        Error: {
          type: 'object',
          required: ['success', 'error'],
          properties: { success: { const: false }, error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} } } },
        },
      },
    },
    paths,
  };
}
