import { expect, test } from '@playwright/test';

test('loads cleanly, self-contained, with a build stamp and provenance', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const foreign: string[] = [];
  const origin = new URL(baseURL ?? '').origin;
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('requestfailed', (request) => errors.push(`request failed: ${request.url()}`));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== origin) foreign.push(request.url());
  });

  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('footer')).toContainText(/commit [0-9a-f]{7}/);
  await expect(page.locator('footer')).toContainText('License');

  const version = await (await page.request.get('./version.json')).json();
  expect(version.commit).toMatch(/^[0-9a-f]{40}$/);

  await expect(page.locator('body')).not.toContainText('TODO');
  expect(errors, 'console errors and failed requests').toEqual([]);
  expect(foreign, 'requests to other origins').toEqual([]);
});

test('core feature works on the real data', async ({ page }) => {
  await page.goto('./');
  const stats = page.locator('#stats');
  await expect(page.locator('#status')).toContainText('MachineSight 0.2.0 (C17, WebAssembly)');
  await expect(stats).toContainText('93.3%');
  await expect(stats).toContainText('1,073 / 1,150 ok machine rows');
  await expect(stats).toContainText('1,057');
  await expect(page.locator('#intervals tbody tr')).toHaveCount(14);
  await expect(page.locator('#unverified')).toContainText('47');
  await expect(page.locator('#unverified')).toContainText('131');
  await expect(page.locator('#prov')).toContainText('estimated-min-median-abs-diff-shift-13000ms');

  // A wide tolerance leaves nothing to flag; the engine re-runs in the browser.
  await page.locator('#tol').fill('20000');
  await expect(page.locator('#intervals tbody')).toContainText('No comparable disagreement found.');
  // Restoring the rule restores the result.
  await page.locator('#tol').fill('100');
  await expect(page.locator('#intervals tbody tr')).toHaveCount(14);

  // A rejected sidecar is reported, not silently ignored.
  await page.locator('#skew').fill('-5');
  await expect(page.locator('#status')).toContainText('Input rejected');
});

test('usable at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(1);
});

test('still renders when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
      },
    });
  });
  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await page.getByRole('button', { name: /theme/i }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
});
