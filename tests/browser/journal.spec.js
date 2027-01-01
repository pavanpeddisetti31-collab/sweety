import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';

test('sign-in, dashboard and form pass automated WCAG A/AA checks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good to see you.' })).toBeVisible();
  let results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect
    .soft(
      results.violations.flatMap((v) =>
        v.nodes.map((n) => ({ rule: v.id, target: n.target, message: n.failureSummary })),
      ),
    )
    .toEqual([]);
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page.getByRole('heading', { name: /Hello, Alex/ })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Add reading', exact: true }).first(),
  ).toBeEnabled();
  results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect
    .soft(
      results.violations.flatMap((v) =>
        v.nodes.map((n) => ({ rule: v.id, target: n.target, message: n.failureSummary })),
      ),
    )
    .toEqual([]);
  await page.getByRole('button', { name: 'Add reading', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect
    .soft(
      results.violations.flatMap((v) =>
        v.nodes.map((n) => ({ rule: v.id, target: n.target, message: n.failureSummary })),
      ),
    )
    .toEqual([]);
});
test('demo, reports, responsive layout and submission screenshots', async ({ page }) => {
  await mkdir('screenshots', { recursive: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good to see you.' })).toBeVisible();
  await page.screenshot({ path: 'screenshots/01-sign-in.png', fullPage: true });
  await page.getByRole('button', { name: 'Explore the demo' }).click();
  await expect(page.getByRole('heading', { name: /Hello, Alex/ })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Add reading', exact: true }).first(),
  ).toBeEnabled();
  await page.getByLabel('Chart period').selectOption('monthly');
  await expect(page.getByText('Loading your journal…')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/02-overview-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Add reading', exact: true }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: 'screenshots/03-add-reading.png', fullPage: true });
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Previous month report' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/sweety-monthly-/);
  await page.screenshot({ path: 'screenshots/04-reports.png', fullPage: true });
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Daily report' })).toBeVisible();
  await page.getByRole('button', { name: 'My journal', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText(/Page 2 of/)).toBeVisible();
  await page.screenshot({ path: 'screenshots/05-journal.png', fullPage: true });
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Loading your journal…')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'screenshots/06-overview-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('button', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'See the bigger picture.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('new account, empty state, validation, CRUD and persistence', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Your name', { exact: true }).fill('Preview Reviewer');
  await page
    .getByLabel('Email address', { exact: true })
    .fill(`reviewer-${Date.now()}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill('PreviewPassword!2027');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hello, Preview/ })).toBeVisible();
  await expect(page.getByText('Your patterns will appear here.')).toBeVisible();
  await page.getByRole('button', { name: 'Add reading', exact: true }).first().click();
  await page.getByRole('button', { name: 'Save reading', exact: true }).click();
  await expect(page.getByText('Please enter a glucose value.')).toBeVisible();
  await page.getByRole('spinbutton').fill('601');
  await page.getByRole('button', { name: 'Save reading', exact: true }).click();
  await expect(page.getByText(/Value must be a whole number/)).toBeVisible();
  await page.getByRole('spinbutton').fill('108');
  await page.getByRole('button', { name: 'Save reading', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Edit Morning (fasting) reading', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Edit Morning (fasting) reading', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Edit Morning (fasting) reading', exact: true }).click();
  await page.getByRole('spinbutton').fill('112');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('112', { exact: true }).first()).toBeVisible();
  // Duplicate the occupied slot through the form: the server rejects it clearly.
  await page.getByRole('button', { name: 'Add reading', exact: true }).first().click();
  await page.getByRole('radio', { name: /Morning \(fasting\)/ }).check();
  await page.getByRole('spinbutton').fill('120');
  await page.getByRole('button', { name: 'Save reading', exact: true }).click();
  await expect(page.getByText(/You already have a Morning/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Delete Morning (fasting) reading', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Delete this reading?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep reading' }).click();
  await page.getByRole('button', { name: 'Delete Morning (fasting) reading', exact: true }).click();
  await page.getByRole('button', { name: 'Delete reading', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Edit Morning (fasting) reading', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Good to see you.' })).toBeVisible();
});
