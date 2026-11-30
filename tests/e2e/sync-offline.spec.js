import { test, expect } from '@playwright/test';

const API_ORIGIN = 'https://peptide-tracker-api.sobirovmehrubon57.workers.dev';

test('initial D1 sync retries automatically when connectivity returns', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'This deterministic connectivity lifecycle test runs once in Chromium.');

  let syncReads = 0;
  let syncWrites = 0;

  await page.addInitScript(() => {
    window.__ptOnline = false;
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => window.__ptOnline
    });
    window.__ptSetOnline = value => {
      window.__ptOnline = Boolean(value);
      window.dispatchEvent(new Event(value ? 'online' : 'offline'));
    };

    // An existing local journal skips Telegram CloudStorage bootstrap so this
    // test isolates the Worker/D1 first-sync retry path.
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
      if (syncReads === 1) {
        await route.abort('failed');
        return;
      }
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
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, revision: 1, updatedAt: 1800000000 })
      });
      return;
    }

    await route.fulfill({ status: 405, body: 'method not allowed' });
  });

  await page.goto('/');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await expect.poll(() => syncReads).toBe(1);
  await expect(page.locator('#syncStatus')).toContainText('Нет связи с сервером');

  await page.evaluate(() => window.__ptSetOnline(true));

  await expect.poll(() => syncReads).toBe(2);
  await expect.poll(() => syncWrites).toBe(1);
  await expect(page.locator('#syncStatus')).toContainText('Данные синхронизированы с сервером');
});
