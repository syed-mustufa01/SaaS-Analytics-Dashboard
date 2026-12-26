import { expect, type Page, test as base } from '@playwright/test';

export const PASSWORD = 'demo-tessaly-1';
export const DEMO = { admin: 'superadmin@tessaly.example', owner: 'owner@halcyon.example', analyst: 'analyst@halcyon.example', viewer: 'viewer@halcyon.example' };
export type Role = keyof typeof DEMO;

/** Fails a test when the page throws or the browser reports an error that nobody expected. */
export const test = base.extend<{ quiet: undefined }>({
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && problems.push(m.text()));
      page.on('response', (r) => r.status() >= 500 && problems.push(`${r.status()} ${r.url()}`));
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

const headers = { 'X-Requested-With': 'tessaly' };
export async function signIn(page: Page, role: Role) {
  const answer = await page.request.post('/api/v1/auth/login', { headers, data: { email: DEMO[role], password: PASSWORD } });
  expect(answer.ok()).toBe(true);
}
export const uniqueName = (word: string) => `${word} ${Math.random().toString(36).slice(2, 8)}`;

/** Registers a new organization through the pages and follows the link of the email. */
export async function register(page: Page, organization = uniqueName('Test Org')) {
  const email = `${organization.toLowerCase().replaceAll(' ', '.')}@mail.example`;
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Robin Tester');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Organization').fill(organization);
  await page.getByLabel('Password', { exact: true }).fill('a-good-passw0rd');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.locator('a[href*="/verify-email"]').click();
  await page.getByRole('button', { name: 'Confirm my address' }).click();
  await page.getByRole('link', { name: 'Log in' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('a-good-passw0rd');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/app/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return { email, organization, password: 'a-good-passw0rd' };
}
export async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).first().click();
}
