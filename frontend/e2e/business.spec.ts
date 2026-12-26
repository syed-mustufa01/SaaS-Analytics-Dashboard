import { readFile } from 'node:fs/promises';
import { choose, expect, register, signIn, test, uniqueName } from './fixtures';

test('an order, a refund and a subscription change the figures', async ({ page }) => {
  await register(page);

  await page.goto('/app/products');
  await page.getByRole('button', { name: 'New product' }).first().click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Notebook');
  await dialog.getByLabel('SKU').fill('NOTE-1');
  await dialog.getByLabel('Category').fill('Paper');
  await dialog.getByLabel('Price', { exact: true }).fill('25.50');
  await dialog.getByRole('button', { name: /add product|create|save/i }).click();
  await expect(page.getByRole('cell', { name: /Notebook NOTE-1/ })).toBeVisible();

  await page.goto('/app/customers');
  await page.getByRole('button', { name: /(new|add).* customer/i }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Ada Buyer');
  await dialog.getByLabel(/email/i).fill('ada@mail.example');
  await choose(page, 'Country', 'Germany');
  await dialog.getByRole('button', { name: /add customer|create|save/i }).click();
  await expect(page.getByText('Ada Buyer').first()).toBeVisible();

  await page.goto('/app/sales');
  await page.getByRole('button', { name: /(new|record|first).* order/i }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Customer').click();
  await page.getByRole('option', { name: /Ada Buyer/ }).click();
  await dialog.getByLabel('Product 1').click();
  await page.getByRole('option', { name: /Notebook/ }).click();
  await dialog.getByLabel('Quantity 1').fill('4');
  await expect(dialog.getByText('$102.00')).toBeVisible();
  await dialog.getByRole('button', { name: 'Record order' }).click();
  await expect(page.getByRole('dialog', { name: /new order/i })).toHaveCount(0);

  await page.goto('/app');
  const net = page.locator('dl, section, div').filter({ has: page.getByText('Net revenue', { exact: true }) }).last();
  await expect(net).toContainText('Net revenue');
  await expect(page.getByText('$102', { exact: true }).first()).toBeVisible();

  await page.goto('/app/sales');
  await page.getByRole('row', { name: /Ada Buyer/ }).getByText(/SO-/).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /refund/i }).click();
  await page.getByLabel(/amount/i).last().fill('2.00');
  await page.getByRole('button', { name: /refund/i }).last().click();
  await expect(page.getByText('Partly refunded').first()).toBeVisible();
  await page.goto('/app');
  await expect(page.getByText('$100', { exact: true }).first()).toBeVisible();
});

test('filters stay in the address and narrow the list', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/app/customers');
  await page.getByRole('searchbox', { name: /search/i }).fill('simon');
  await expect(page).toHaveURL(/q=simon/);
  await expect(page.getByRole('row').nth(1)).toContainText('Simon');
  expect(await page.getByRole('row').count()).toBeLessThan(10);
  await page.reload();
  await expect(page.getByRole('searchbox', { name: /search/i })).toHaveValue('simon');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.getByRole('row')).toHaveCount(21);
});

test('reports download as PDF and CSV', async ({ page }) => {
  await signIn(page, 'analyst');
  await page.goto('/app/reports');
  await expect(page.getByText('Orders by status')).toBeVisible();
  for (const [button, start] of [['PDF', '%PDF-'], ['CSV', '']] as const) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button, exact: true }).click()]);
    const content = (await readFile((await file.path())!)).toString('latin1');
    expect(file.suggestedFilename()).toMatch(new RegExp(`\\.${button.toLowerCase()}$`));
    expect(content.startsWith(start) && content.length > 500).toBe(true);
  }
});

test('a trial becomes a plan, moves up, and ends at the end of the period', async ({ page }) => {
  await register(page);
  await page.goto('/app/billing');
  await page.getByRole('button', { name: 'Subscribe to Starter' }).click();
  await page.getByRole('button', { name: 'Simulate the payment' }).click();
  await expect(page).toHaveURL(/\/app\/billing$/);
  await expect(page.getByRole('button', { name: 'Current plan' })).toBeVisible();
  await page.goto('/app/revenue');
  await expect(page.getByText('Revenue analytics are part of the Professional plan')).toBeVisible();
  await page.goto('/app/billing');
  await page.getByRole('button', { name: 'Upgrade to Professional' }).click();
  await page.getByRole('button', { name: 'Change plan' }).click();
  await expect(page.getByText('Plan changed.', { exact: false })).toBeVisible();
  await page.goto('/app/revenue');
  await expect(page.getByRole('heading', { name: 'What moved MRR' })).toBeVisible();
  await page.goto('/app/billing');
  await page.getByRole('button', { name: 'Cancel plan' }).click();
  await page.getByRole('button', { name: 'Cancel at the end of the period' }).click();
  await expect(page.getByRole('button', { name: 'Keep the plan' })).toBeVisible();
});

test('the super admin edits a plan and sends an announcement', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/plans');
  await page.getByRole('button', { name: 'New plan' }).click();
  const name = uniqueName('Studio');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Key').fill(name.toLowerCase().replaceAll(' ', '-'));
  await page.getByLabel('Price per month').fill('29');
  await page.getByLabel('Price per year').fill('290');
  await page.getByRole('button', { name: 'Create plan' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
  await page.getByRole('button', { name: `Actions for ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Archived').first()).toBeVisible();

  await page.goto('/admin/announcements');
  await page.getByLabel('Title').fill('Maintenance on Sunday');
  await page.getByLabel('Message').fill('Tessaly is read-only for ten minutes.');
  await page.getByRole('button', { name: 'Send announcement' }).click();
  await expect(page.getByText('Maintenance on Sunday')).toBeVisible();
  await page.context().clearCookies();
  await signIn(page, 'owner');
  await page.goto('/app/notifications');
  await expect(page.getByText('Maintenance on Sunday')).toBeVisible();
});

test('the period and the theme can be changed', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/app');
  await expect(page.getByText('Net revenue').first()).toBeVisible();
  await page.getByRole('button', { name: /last 30 days/i }).click();
  await page.getByRole('button', { name: 'Last 7 days' }).or(page.getByRole('menuitem', { name: 'Last 7 days' })).first().click();
  await expect(page).toHaveURL(/range=7d/);
  await page.goto('/app/settings');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('radio', { name: 'System' }).click();
  await choose(page, 'Date format', '09/03/2026');
  await page.goto('/app/customers');
  await expect(page.getByRole('cell', { name: /^\d\d\/\d\d\/\d{4}$/ }).first()).toBeVisible();
  await page.goto('/app/settings');
  await choose(page, 'Date format', 'Mar 9, 2026');
});
