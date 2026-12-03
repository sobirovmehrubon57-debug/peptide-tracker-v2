import { test, expect } from '@playwright/test';

test('doctor report requires a period, previews the exact custom-effect section and generates a real PDF', async ({ page }) => {
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.waitForFunction(() => window.PTReportPdfPromise && typeof window.PTReportPdfPromise.then === 'function');

  await page.locator('#btnStats').click();
  await expect(page.locator('#screen-stats')).toHaveClass(/active/);
  await expect(page.locator('#reportFrom')).toHaveAttribute('type', 'date');
  await expect(page.locator('#reportTo')).toHaveAttribute('type', 'date');

  await page.locator('#btnPrintReport').click();
  await expect(page.locator('#reportError')).toContainText('Выберите дату начала');
  await page.locator('#reportFrom').fill('2026-11-01');
  await page.locator('#reportTo').fill('2026-11-30');
  await page.locator('#btnPrintReport').click();

  await expect(page.locator('#mReportPreview')).toBeVisible();
  await expect(page.locator('#reportPreviewSummary')).toContainText('01.11.2026');
  await expect(page.locator('#reportPreviewOther')).toContainText('Свободных записей «Другое» нет');
  await page.locator('#mReportPreview button[data-close]').click();

  const generated = await page.evaluate(async () => {
    const module = await window.PTReportPdfPromise;
    const result = await module.generateDoctorReportPdf(
      { peptides: [], injections: [], diary: [] },
      {
        from: '2026-11-01',
        to: '2026-11-30',
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        now: Date.now()
      }
    );
    return {
      header: Array.from(result.bytes.slice(0, 5)),
      size: result.bytes.length,
      period: result.report.period
    };
  });
  expect(generated.header).toEqual([37, 80, 68, 70, 45]);
  expect(generated.size).toBeGreaterThan(1000);
  expect(generated.period.from).toBe('2026-11-01');
  expect(generated.period.to).toBe('2026-11-30');
});
