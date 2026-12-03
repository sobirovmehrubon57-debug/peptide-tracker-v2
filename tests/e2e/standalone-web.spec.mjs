import { test, expect } from '@playwright/test';

test('standalone Safari-like browser skips Telegram CloudStorage and shows injection save action', async ({ page }) => {
  await page.route('https://telegram.org/js/telegram-web-app.js', route => route.abort());
  await page.addInitScript(() => {
    const noOp = () => {};
    window.Telegram = {
      WebApp: {
        initData: '',
        CloudStorage: {
          // Deliberately never calls back: outside Telegram this API is not usable.
          getItem: noOp,
          getItems: noOp
        },
        MainButton: { setText: noOp, show: noOp, hide: noOp, onClick: noOp, offClick: noOp },
        BackButton: { show: noOp, hide: noOp, onClick: noOp, offClick: noOp },
        ready: noOp,
        expand: noOp,
        onEvent: noOp,
        offEvent: noOp,
        viewportHeight: 780,
        viewportStableHeight: 780
      }
    };
  });

  await page.goto('/');
  await expect(page.locator('#syncStatus')).not.toContainText('Проверка синхронизации', { timeout: 5000 });
  await expect(page.locator('#syncStatus')).toContainText('Локальный режим');

  await page.locator('#btnAddToday').click();
  await expect(page.locator('#mInj')).toHaveClass(/open/);
  await expect(page.locator('#f-save')).toBeVisible();
  await expect(page.locator('#f-save')).toHaveAttribute('aria-label', 'Сохранить инъекцию');
});
