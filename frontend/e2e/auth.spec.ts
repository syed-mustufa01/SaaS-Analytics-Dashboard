import { DEMO, expect, PASSWORD, register, signIn, test } from './fixtures';

test('a new organization registers, confirms the address and starts empty', async ({ page }) => {
  const { organization } = await register(page);
  await page.goto('/app');
  await expect(page.getByText(organization).first()).toBeVisible();
  await expect(page.getByText(/trial/i).first()).toBeVisible();
  await page.goto('/app/customers');
  await expect(page.getByText(/no customers yet/i)).toBeVisible();
});

test('a wrong password is refused, the right one opens the page asked for', async ({ page }) => {
  await page.goto('/app/revenue');
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email address').fill(DEMO.owner);
  await page.getByLabel('Password', { exact: true }).fill('not-the-passw0rd');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/app\/revenue/);
  await expect(page.getByRole('heading', { name: 'Revenue', level: 1 })).toBeVisible();
});

test('a forgotten password is reset with the link, once', async ({ page, context }) => {
  const { email } = await register(page);
  await context.clearCookies();
  await page.goto('/forgot-password');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: /send/i }).click();
  const link = (await page.locator('a[href*="/reset-password"]').getAttribute('href'))!;
  await page.goto(link);
  await page.getByLabel('New password').fill('another-passw0rd');
  await page.getByLabel('Repeat the password').fill('another-passw0rd');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your password is changed')).toBeVisible();
  await context.clearCookies();
  await page.goto(link);
  await page.getByLabel('New password').fill('a-third-passw0rd');
  await page.getByLabel('Repeat the password').fill('a-third-passw0rd');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText(/no longer|expired|not valid|used/i).first()).toBeVisible();
});

test('logging out closes the pages', async ({ page }) => {
  await signIn(page, 'analyst');
  await page.goto('/app');
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('menuitem', { name: /log out/i }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
});

test('an expired access token is renewed without a trace', async ({ page, context }) => {
  await signIn(page, 'viewer');
  const access = (await context.cookies()).find((c) => /access/.test(c.name))!;
  await context.clearCookies({ name: access.name });
  await page.goto('/app/sales');
  await expect(page.getByRole('heading', { name: 'Sales', level: 1 })).toBeVisible();
});

test('a viewer sees neither the links nor the pages of others', async ({ page }) => {
  await signIn(page, 'viewer');
  await page.goto('/app');
  const menu = page.getByRole('navigation').first();
  await expect(menu.getByRole('link', { name: 'Sales' })).toBeVisible();
  for (const name of ['Revenue', 'Customers', 'Billing', 'Team']) await expect(menu.getByRole('link', { name })).toHaveCount(0);
  await page.goto('/app/revenue');
  await expect(page.getByText(/not have access|your role/i).first()).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Platform overview' })).toHaveCount(0);
  await page.goto('/app/sales');
  await expect(page.getByRole('button', { name: 'New order' })).toHaveCount(0);
});

test('an invited colleague joins with the role of the invitation', async ({ page, browser }) => {
  await register(page);
  await page.goto('/app/team');
  await page.getByRole('button', { name: 'Invite' }).click();
  const email = `colleague.${Date.now()}@mail.example`;
  await page.getByRole('dialog').getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = (await page.getByRole('dialog').locator('a[href*="invitation"]').getAttribute('href'))!;
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByLabel(/your name/i).fill('Sam Colleague');
  await other.getByLabel('Choose a password').fill('colleague-passw0rd');
  await other.getByRole('button', { name: /join|accept/i }).click();
  await expect(other).toHaveURL(/\/app/);
  await other.goto('/app/profile');
  await expect(other.getByText(/^Analyst, with Tessaly/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('cell', { name: /Sam Colleague colleague/ })).toBeVisible();
});
