import mongoose from 'mongoose';
import request, { type Test } from 'supertest';
import { afterAll, beforeAll } from 'vitest';

const { createApp } = await import('../src/app.js');
const { connectDatabase } = await import('../src/config/db.js');
const { ensureDefaults } = await import('../src/seed/defaults.js');
const { ensureIndexes } = await import('../src/seed/indexes.js');
export const models = await import('../src/models/index.js');
const { hashPassword } = await import('../src/utils/password.js');
const { newId, oid } = await import('../src/utils/ids.js');
export { newId, oid };

export const app = createApp();
export const PASSWORD = 'correct-horse-7';

export function useDatabase() {
  beforeAll(async () => {
    await connectDatabase();
    if (!mongoose.connection.name.startsWith('tessaly_test_')) throw new Error('The tests must run on a test database.');
    await ensureIndexes();
    await ensureDefaults();
  });
  afterAll(async () => {
    // Never drop anything but a database made for these tests.
    if (mongoose.connection.name.startsWith('tessaly_test_')) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export class Client {
  private agent = request.agent(app);
  call(method: Method, path: string): Test {
    return this.agent[method](`/api/v1${path}`).set('X-Requested-With', 'tessaly');
  }
  get = (path: string, query: object = {}) => this.call('get', path).query(query);
  post = (path: string, body: object = {}) => this.call('post', path).send(body);
  put = (path: string, body: object = {}) => this.call('put', path).send(body);
  patch = (path: string, body: object = {}) => this.call('patch', path).send(body);
  del = (path: string) => this.call('delete', path);
  async signIn(email: string, password = PASSWORD, remember = false) {
    const res = await this.post('/auth/login', { email, password, remember });
    if (res.status !== 200) throw new Error(`Sign-in failed: ${JSON.stringify(res.body)}`);
    return this;
  }
}

let counter = 0;
export const unique = (prefix = 'x') => `${prefix}${++counter}`;
const passwordHash = await hashPassword(PASSWORD);

export async function makeUser(over: object = {}) {
  const email = `${unique('user')}@test.example`;
  const [user] = await models.UserModel.create([{ name: 'Test Person', email, passwordHash, emailVerifiedAt: new Date(), ...over }]);
  await models.UserSettingsModel.create({ userId: user!._id });
  return { _id: user!._id, email: user!.email };
}

export async function makeMember(orgId: mongoose.Types.ObjectId, role: 'org_admin' | 'analyst' | 'viewer') {
  const user = await makeUser({ name: `Test ${role}` });
  const [membership] = await models.MembershipModel.create([{ orgId, userId: user._id, role }]);
  return { ...user, membershipId: String(membership!._id), client: await new Client().signIn(user.email) };
}

/** An organization on a paid plan with a signed-in administrator. */
export async function makeOrg(plan: 'starter' | 'professional' | 'enterprise' | null = 'enterprise', settings: object = {}) {
  const orgId = newId();
  await models.OrganizationModel.create({ _id: orgId, name: unique('Org '), slug: unique('org-') });
  await models.OrganizationSettingsModel.create({ orgId, currency: 'USD', timezone: 'UTC', ...settings });
  if (plan) {
    const row = (await models.PlanModel.findOne({ key: plan }).lean())!;
    await models.PlatformSubscriptionModel.create({ orgId, planId: row._id, interval: 'month', amount: row.priceMonthly, status: 'active', currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000), stripeSubscriptionId: unique('sub_sandbox_') });
  }
  const admin = await makeMember(orgId, 'org_admin');
  return { orgId, admin, client: admin.client };
}

export async function makeCustomer(client: Client, over: object = {}): Promise<string> {
  const res = await client.post('/customers', { name: unique('Customer '), email: `${unique('c')}@test.example`, country: 'US', ...over });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.id;
}
export async function makeProduct(client: Client, over: object = {}): Promise<string> {
  const res = await client.post('/products', { name: unique('Product '), sku: unique('SKU-'), category: 'Things', billing: 'one_time', price: 10_000, ...over });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.id;
}
export async function makeSale(client: Client, customerId: string, productId: string, over: object = {}): Promise<string> {
  const res = await client.post('/sales', { customerId, items: [{ productId, quantity: 1 }], soldAt: new Date().toISOString(), ...over });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  return res.body.data.id;
}
export const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
