import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
});

test('phone layout keeps the document still and scrolls inside the app content', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chromium', 'Phone shell is enabled for phone-sized viewports.');
  await page.locator('#nav button[data-screen="peptides"]').click();

  const metrics = await page.evaluate(() => {
    const main = document.querySelector('main');
    const nav = document.querySelector('#nav');
    return {
      documentOverflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      bodyOverflow: document.body.scrollHeight - document.body.clientHeight,
      mainClientHeight: main.clientHeight,
      mainScrollHeight: main.scrollHeight,
      mainOverflowY: getComputedStyle(main).overflowY,
      navPosition: getComputedStyle(nav).position,
      navBottom: nav.getBoundingClientRect().bottom,
      viewportHeight: window.innerHeight
    };
  });

  expect(metrics.mainOverflowY).toBe('auto');
  expect(metrics.navPosition).toBe('fixed');
  expect(metrics.mainScrollHeight).toBeGreaterThan(metrics.mainClientHeight);
  expect(metrics.documentOverflow).toBeLessThanOrEqual(1);
  expect(metrics.bodyOverflow).toBeLessThanOrEqual(1);
  expect(metrics.navBottom).toBeLessThanOrEqual(metrics.viewportHeight + 1);

  await page.locator('main').evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect.poll(() => page.locator('main').evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('mobile-native-shell-scrolled.png'), fullPage: false });
});

test('switching screens resets only the app content scroll position', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chromium', 'Phone shell is enabled for phone-sized viewports.');
  await page.locator('#nav button[data-screen="peptides"]').click();
  await page.locator('main').evaluate(element => { element.scrollTop = Math.min(600, element.scrollHeight); });
  await expect.poll(() => page.locator('main').evaluate(element => element.scrollTop)).toBeGreaterThan(0);

  await page.locator('#nav button[data-screen="today"]').click();
  await expect.poll(() => page.locator('main').evaluate(element => element.scrollTop)).toBe(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('modal locking preserves the app scroll position without moving the document', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-chromium', 'Phone shell is enabled for phone-sized viewports.');
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('main').evaluate(element => {
    const max = element.scrollHeight - element.clientHeight;
    element.scrollTop = Math.min(300, max);
  });
  const before = await page.locator('main').evaluate(element => element.scrollTop);
  expect(before).toBeGreaterThan(0);

  await page.locator('#btnAddToday').evaluate(element => element.click());
  await expect(page.locator('#mInj')).toHaveClass(/open/);
  await expect.poll(() => page.locator('main').evaluate(element => getComputedStyle(element).overflow)).toBe('hidden');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.locator('main').evaluate(element => element.scrollTop)).toBe(before);

  await page.locator('#mInj').getByRole('button', { name: 'Отмена' }).click();
  await expect(page.locator('#mInj')).not.toHaveClass(/open/);
  await expect.poll(() => page.locator('main').evaluate(element => element.scrollTop)).toBe(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
