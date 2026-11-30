import { test, expect } from '@playwright/test';

const API_ORIGIN = 'https://peptide-tracker-api.sobirovmehrubon57.workers.dev';

test('reconnect does not auto-resolve or overwrite a D1 revision conflict', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'This deterministic conflict lifecycle test runs once in Chromium.');

  let syncReads = 0;
  let syncWrites = 0;

  await page.addInitScript(() => {
    localStorage.setItem('pt_injections', '[]');
    const noop = () => {};
    window.Telegram = {
      WebApp: {
        initData: 'synthetic-e2e-init-data',
        initDataUnsafe: { user: { id: 123456789, first_name: 'Synthetic' } },
        viewportHeight: 800,
        viewportStableHeight: 800,
        themeParams: {},
        ready: noop,
        expand: noop,
        onEvent: noop,
        CloudStorage: {
          getItem(_key, callback) { callback(null, null); },
          getItems(_keys, callback) { callback(null, {}); },
          setItems(_items, callback) { if (callback) callback(null); }
        },
        MainButton: { show: noop, hide: noop, setText: noop, onClick: noop, offClick: noop },
        BackButton: { show: noop, hide: noop, onClick: noop, offClick: noop },
        HapticFeedback: { impactOccurred: noop, notificationOccurred: noop }
      }
    };
  });

  await page.route('https://telegram.org/**', route => route.abort());
  await page.route(API_ORIGIN + '/**', async route => {
    const url = new URL(route.request().url());
    const method = route.request().method();

    if (url.pathname === '/health') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, service: 'peptide-tracker-api', database: 'connected' })
      });
      return;
    }

    if (url.pathname !== '/api/v1/sync') {
      await route.fulfill({ status: 404, body: 'not found' });
      return;
    }

    if (method === 'GET') {
      syncReads += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ payload: null, revision: 0, updatedAt: null, deleted: false })
      });
      return;
    }

    if (method === 'PUT') {
      syncWrites += 1;
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'revision_conflict', revision: 1 })
      });
      return;
    }

    await route.fulfill({ status: 405, body: 'method not allowed' });
  });

  await page.goto('/');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await expect.poll(() => syncReads).toBe(1);
  await expect.poll(() => syncWrites).toBe(1);
  await expect(page.locator('#syncStatus')).toContainText('Синхронизация приостановлена');

  await page.evaluate(() => window.dispatchEvent(new Event('online')));

  await expect(page.locator('#syncStatus')).toContainText('Синхронизация приостановлена');
  await expect.poll(() => syncReads).toBe(1);
  await expect.poll(() => syncWrites).toBe(1);
});
