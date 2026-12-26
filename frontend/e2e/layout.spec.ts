import AxeBuilder from '@axe-core/playwright';
import { expect, type Role, signIn, test } from './fixtures';

const PAGES: { role?: Role; paths: string[] }[] = [
  { paths: ['/', '/features', '/pricing', '/login', '/register', '/forgot-password', '/privacy', '/terms', '/nowhere'] },
  { role: 'owner', paths: ['/app', '/app/sales', '/app/revenue', '/app/customers', '/app/customers?view=insights', '/app/products', '/app/transactions', '/app/subscriptions', '/app/reports', '/app/team', '/app/notifications', '/app/billing', '/app/profile', '/app/settings', '/app/settings?tab=organization', '/app/settings?tab=activity'] },
  { role: 'admin', paths: ['/admin', '/admin/organizations', '/admin/users', '/admin/plans', '/admin/subscriptions', '/admin/payments', '/admin/announcements', '/admin/audit-logs', '/admin/health', '/admin/settings'] },
];
const SIZES = [{ name: 'phone', width: 360, height: 740 }, { name: 'tablet', width: 820, height: 1100 }];

for (const { role, paths } of PAGES)
  for (const size of SIZES)
    test(`${role ?? 'public'} pages fit a ${size.name}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize(size);
      if (role) await signIn(page, role);
      for (const path of paths) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await expect(page.locator('h1').first()).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
      }
    });

for (const { role, paths } of PAGES)
  for (const colorScheme of ['light', 'dark'] as const)
    test(`${role ?? 'public'} pages have no accessibility errors, ${colorScheme}`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      if (role) await signIn(page, role);
      const found: string[] = [];
      for (const path of paths) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await expect(page.locator('h1').first()).toBeVisible();
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        for (const v of violations) found.push(`${path}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`);
      }
      expect(found).toEqual([]);
    });

test('the menu opens on a phone and closes after a choice', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!);
  await signIn(page, 'owner');
  await page.goto('/app');
  await page.getByRole('button', { name: /menu/i }).first().click();
  await page.getByRole('dialog').getByRole('link', { name: 'Sales' }).click();
  await expect(page.getByRole('heading', { name: 'Sales', level: 1 })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the search finds pages and records with the keyboard', async ({ page }) => {
  await signIn(page, 'owner');
  await page.goto('/app');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('leila');
  await expect(page.getByRole('option', { name: /Leila Rossi/ })).toBeVisible();
  await page.getByRole('option', { name: /Leila Rossi/ }).click();
  await expect(page.getByRole('heading', { name: 'Leila Rossi' })).toBeVisible();
});
