import { test, expect } from '@playwright/test';

const API_ORIGIN = 'https://peptide-tracker-api.sobirovmehrubon57.workers.dev';
const TOMBSTONE_REVISION = 6;
const PIN_HASH = 'e2e-preserved-pin-hash';
const STALE_HASH = 'stale-before-tombstone';

async function installTombstoneHarness(page) {
  await page.addInitScript(({ pinHash }) => {
    // Keep the synthetic stale device snapshot across page.reload(), but do
    // not reseed it after the tombstone has cleared the first document.
    if (!sessionStorage.getItem('__pt_tombstone_seeded')) {
      sessionStorage.setItem('__pt_tombstone_seeded', '1');
      localStorage.setItem('pt_peptides', JSON.stringify([
        { id: 'custom-stale-peptide', name: 'Stale custom peptide', isCustom: true }
      ]));
      localStorage.setItem('pt_injections', JSON.stringify([
        { id: 'stale-injection', peptideId: 'custom-stale-peptide', datetimeISO: '2026-11-29T10:00:00.000Z', dose: 1, unit: 'мг' }
      ]));
      localStorage.setItem('pt_settings', JSON.stringify({
        remindersEnabled: true,
        reminderMinutesBefore: 15,
        pinHash
      }));
      localStorage.setItem('pt_vials', JSON.stringify([{ id: 'stale-vial' }]));
      localStorage.setItem('pt_courses', JSON.stringify([{ id: 'stale-course' }]));
      localStorage.setItem('pt_templates', JSON.stringify([{ id: 'stale-template' }]));
      localStorage.setItem('pt_diary', JSON.stringify([{ id: 'stale-diary', date: '2026-11-29' }]));
      localStorage.setItem('pt_api_sync_revision', '5');
      localStorage.setItem('pt_api_sync_hash', 'stale-before-tombstone');
    }

    window.__ptSyncPopups = window.__ptSyncPopups || [];
    window.__ptCloudCalls = window.__ptCloudCalls || { getKeys: 0, removeItems: [] };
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
        showPopup(options) { window.__ptSyncPopups.push(options); },
        CloudStorage: {
          getItem(_key, callback) { callback(null, null); },
          getItems(_keys, callback) { callback(null, {}); },
          setItems(_items, callback) { if (callback) callback(null); },
          getKeys(callback) {
            window.__ptCloudCalls.getKeys += 1;
            callback(null, ['pt_n', 'pt_c0', 'pt_c1', 'unrelated-key']);
          },
          removeItems(keys, callback) {
            window.__ptCloudCalls.removeItems.push([...keys]);
            if (callback) callback(null);
          }
        },
        MainButton: { show: noop, hide: noop, setText: noop, onClick: noop, offClick: noop },
        BackButton: { show: noop, hide: noop, onClick: noop, offClick: noop },
        HapticFeedback: { impactOccurred: noop, notificationOccurred: noop }
      }
    };
  }, { pinHash: PIN_HASH });

  await page.route('https://telegram.org/**', route => route.abort());
  let getCount = 0;
  let putCount = 0;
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
      getCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          payload: null,
          revision: TOMBSTONE_REVISION,
          updatedAt: 1800000000,
          deleted: true
        })
      });
      return;
    }

    if (method === 'PUT') {
      putCount += 1;
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'revision_conflict', revision: TOMBSTONE_REVISION })
      });
      return;
    }

    await route.fulfill({ status: 405, body: 'method not allowed' });
  });

  return {
    getCounts: () => ({ get: getCount, put: putCount })
  };
}

async function expectTombstoneApplied(page) {
  await expect(page.locator('#toast')).toContainText('Удалённые данные очищены', { timeout: 15_000 });
  await expect(page.locator('#syncStatus')).toContainText('Данные синхронизированы с сервером');

  const state = await page.evaluate(() => ({
    injections: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
    vials: JSON.parse(localStorage.getItem('pt_vials') || '[]'),
    courses: JSON.parse(localStorage.getItem('pt_courses') || '[]'),
    templates: JSON.parse(localStorage.getItem('pt_templates') || '[]'),
    diary: JSON.parse(localStorage.getItem('pt_diary') || '[]'),
    peptides: JSON.parse(localStorage.getItem('pt_peptides') || '[]'),
    settings: JSON.parse(localStorage.getItem('pt_settings') || '{}'),
    revision: localStorage.getItem('pt_api_sync_revision'),
    hash: localStorage.getItem('pt_api_sync_hash')
  }));

  expect(state.injections).toEqual([]);
  expect(state.vials).toEqual([]);
  expect(state.courses).toEqual([]);
  expect(state.templates).toEqual([]);
  expect(state.diary).toEqual([]);
  expect(state.peptides.filter(peptide => peptide && peptide.isCustom)).toEqual([]);
  expect(state.settings.pinHash).toBe(PIN_HASH);
  expect(state.revision).toBe(String(TOMBSTONE_REVISION));
  expect(state.hash).toMatch(/^[a-f0-9]{64}$/);
  expect(state.hash).not.toBe(STALE_HASH);

  await expect(page.locator('#wipe-ok')).toHaveCount(1);
  await expect(page.locator('#mWipe')).toBeHidden();
  await expect(page.locator('#syncStatus')).not.toContainText('Ошибка');
  await expect.poll(() => page.evaluate(() => window.__ptSyncPopups.length)).toBe(0);
  await expect.poll(() => page.evaluate(() => window.__ptCloudCalls.getKeys)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__ptCloudCalls.removeItems.length)).toBe(1);
  const removed = await page.evaluate(() => window.__ptCloudCalls.removeItems);
  expect(removed).toEqual([['pt_n', 'pt_c0', 'pt_c1']]);
}

test.describe('Tombstone propagation', () => {
  test('device B clears user data when it receives tombstone from server', async ({ page }) => {
    const sync = await installTombstoneHarness(page);

    await page.goto('/');
    await expectTombstoneApplied(page);

    expect(sync.getCounts()).toEqual({ get: 1, put: 0 });
  });

  test('client does not send stale data after receiving tombstone', async ({ page }) => {
    const sync = await installTombstoneHarness(page);

    await page.goto('/');
    await expectTombstoneApplied(page);

    // Wait beyond the normal debounced server-sync interval to catch an
    // accidental stale upload or a retry loop after tombstone processing.
    await page.waitForTimeout(2500);
    expect(sync.getCounts()).toEqual({ get: 1, put: 0 });
    await expect(page.locator('#syncStatus')).toContainText('Данные синхронизированы с сервером');
  });

  test('device B remains empty after restart following tombstone', async ({ page }) => {
    const sync = await installTombstoneHarness(page);

    await page.goto('/');
    await expectTombstoneApplied(page);
    expect(sync.getCounts()).toEqual({ get: 1, put: 0 });

    await page.reload();
    await expect(page.locator('#syncStatus')).toContainText('Данные синхронизированы с сервером');
    const state = await page.evaluate(() => ({
      injections: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
      vials: JSON.parse(localStorage.getItem('pt_vials') || '[]'),
      courses: JSON.parse(localStorage.getItem('pt_courses') || '[]'),
      templates: JSON.parse(localStorage.getItem('pt_templates') || '[]'),
      diary: JSON.parse(localStorage.getItem('pt_diary') || '[]'),
      peptides: JSON.parse(localStorage.getItem('pt_peptides') || '[]'),
      settings: JSON.parse(localStorage.getItem('pt_settings') || '{}'),
      revision: localStorage.getItem('pt_api_sync_revision'),
      hash: localStorage.getItem('pt_api_sync_hash')
    }));

    expect(state.injections).toEqual([]);
    expect(state.vials).toEqual([]);
    expect(state.courses).toEqual([]);
    expect(state.templates).toEqual([]);
    expect(state.diary).toEqual([]);
    expect(state.peptides.filter(peptide => peptide && peptide.isCustom)).toEqual([]);
    expect(state.settings.pinHash).toBe(PIN_HASH);
    expect(state.revision).toBe(String(TOMBSTONE_REVISION));
    expect(state.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(sync.getCounts()).toEqual({ get: 2, put: 0 });
  });
});
