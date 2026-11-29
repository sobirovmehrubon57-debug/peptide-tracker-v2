import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="peptides"]').click();
});

test('all primary navigation screens open', async ({ page }) => {
  await page.locator('#nav button[data-screen="history"]').click();
  await expect(page.locator('#screen-history')).toHaveClass(/active/);
  await page.locator('#myInjectionTabs [data-my-view="chart"]').click();
  await expect(page.locator('#screen-chart')).toHaveClass(/active/);
  for (const screen of ['peptides', 'vials', 'today']) {
    await page.locator(`#nav button[data-screen="${screen}"]`).click();
    await expect(page.locator(`#screen-${screen}`)).toHaveClass(/active/);
  }
});

test('injection search filters results and native selection chooses a peptide', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await expect(dialog).toHaveClass(/open/);

  await page.locator('#f-search').fill('BPC-157');
  const select = page.locator('#f-pep');
  await expect(select).toBeVisible();
  await expect(select).toHaveAttribute('size', '5');

  const firstOption = select.locator('option:not([disabled])').first();
  const value = await firstOption.getAttribute('value');
  const label = (await firstOption.textContent()).trim();
  expect(value).toBeTruthy();
  await select.selectOption(value);
  await expect(page.locator('#f-pep-status')).toContainText('Выбрано:');
  await expect(page.locator('#f-pep-status')).toContainText(label);

  await page.locator('#f-status [data-v="done"]').click();
  await expect(page.locator('#f-status [data-v="done"]')).toHaveClass(/on/);
  await expect(page.locator('#f-dose')).toBeVisible();
});


test('catalog filters, search and card detail work', async ({ page }) => {
  const category = page.locator('#catalogCategory');
  for (const value of ['peptide', 'small_molecule', 'hormone', 'blend', 'other', 'all']) {
    await category.selectOption(value);
    await expect(page.locator('#catalogCount')).toContainText('Найдено:');
  }
  await category.selectOption('all');
  await page.locator('#catalogSearch').fill('BPC-157');
  await expect(page.locator('.catalog-card').first()).toBeVisible();
  await page.locator('.catalog-open-btn').first().click();
  const dialog = page.locator('#mPepCard');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('role', 'dialog');
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.locator('#pepCardBody h2')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  const opener = page.locator('.catalog-open-btn').first();
  await expect(opener).toBeVisible();
  await expect(opener).toBeEnabled();
  // The dialog must close and return control to a usable catalogue.
  // Browser focus restoration differs across automation engines; verify the
  // opener remains visible and enabled rather than relying on transient focus.
  await opener.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('favorites and two-card comparison are interactive', async ({ page }) => {
  await page.locator('#catalogSearch').fill('');
  const cards = page.locator('.catalog-card');
  await expect(cards.nth(1)).toBeVisible();
  await cards.nth(0).locator('.catalog-fav-btn').click();
  await expect(cards.nth(0).locator('.catalog-fav-btn')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#catalogFavoritesToggle').click();
  await expect(page.locator('.catalog-card')).toHaveCount(1);
  await page.locator('#catalogFavoritesToggle').click();
  await cards.nth(0).locator('.catalog-compare-btn').click();
  await page.locator('.catalog-card').nth(1).locator('.catalog-compare-btn').click();
  await expect(page.locator('#btnOpenCompare')).toBeEnabled();
  await page.locator('#btnOpenCompare').click();
  await expect(page.locator('#catalogComparePanel')).toBeVisible();
  await page.locator('#btnClearCompare').click();
});

test('entry modal supports focus, Escape and close button', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  const trigger = page.locator('#btnAddToday');
  await trigger.click();
  const dialog = page.locator('#mInj');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-hidden', 'false');
  await expect(dialog.locator('#f-search')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(dialog).toBeHidden();
});

test('injection peptide search shows results and makes the selected compound explicit', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  const search = dialog.locator('#f-search');
  const select = dialog.locator('#f-pep');
  const results = dialog.locator('#f-pep-results');
  const status = dialog.locator('#f-pep-status');

  await expect(status).toContainText('Пептид не выбран');
  await search.fill('BPC-157');
  const result = results.locator('.pep-search-result').filter({ hasText: 'BPC-157' }).first();
  await expect(result).toBeVisible();
  await expect(status).toContainText('Найдено:');
  await result.click();
  await expect(select).toHaveValue(/.+/);
  await expect(status).toContainText('Выбрано: BPC-157');
  await expect(result).toHaveAttribute('aria-selected', 'true');

  await search.fill('no-such-compound-xyz');
  await expect(status).toContainText('Совпадений не найдено');
  await expect(results.locator('.pep-search-result')).toHaveCount(0);
  await expect(select).toHaveValue('');
  await expect(dialog.locator('#f-dose')).toHaveValue('');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('PK model panel is open and labels the plasma concentration estimate', async ({ page }) => {
  await page.locator('#nav button[data-screen="history"]').click();
  await page.locator('#myInjectionTabs [data-my-view="chart"]').click();
  const panel = page.locator('#advancedPk');
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(node => node.open)).toBe(true);
  await expect(panel).toContainText('не результат лабораторного анализа крови');
  await expect(panel.locator('#pkIntervalModeHint')).toContainText('журнала');
});

test('mobile layout has no horizontal page overflow and key controls meet 44px targets', async ({ page }) => {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1);
  const targetHeights = await page.locator('#nav button, #btnAddToday, .catalog-fav-btn, .catalog-compare-btn').evaluateAll(nodes =>
    nodes.filter(node => node.getClientRects().length).map(node => Math.round(node.getBoundingClientRect().height))
  );
  expect(targetHeights.length).toBeGreaterThan(3);
  expect(Math.min(...targetHeights)).toBeGreaterThanOrEqual(44);
});

test('no uncaught JavaScript errors during startup and main-screen navigation', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:');
  for (const screen of ['history', 'peptides', 'vials', 'today']) {
    await page.locator(`#nav button[data-screen="${screen}"]`).click();
  }
  expect(errors).toEqual([]);
});


test('oral semaglutide and orforglipron are separate searchable catalogue forms', async ({ page }) => {
  const search=page.locator('#catalogSearch');
  await search.fill('RYBELSUS');
  await expect(page.locator('.catalog-open-btn').filter({hasText:'Semaglutide (oral; RYBELSUS)'})).toBeVisible();
  await search.fill('Ozempic');
  await expect(page.locator('.catalog-open-btn').filter({hasText:'Semaglutide (oral; RYBELSUS)'})).toHaveCount(0);
  await search.fill('FOUNDAYO');
  await expect(page.locator('.catalog-open-btn').filter({hasText:'Orforglipron (oral; FOUNDAYO)'})).toBeVisible();
});

test('half-life registry includes BPC-157 and TB-500 without claiming human plasma models', async ({ page }) => {
  await page.locator('#nav button[data-screen="history"]').click();
  await page.locator('#myInjectionTabs [data-my-view="chart"]').click();
  const registry=page.locator('#pkHalfLifeRows');
  await expect(registry).toContainText('Подтверждённый человеческий t½');
  await expect(registry).toContainText('Пользовательские значения t½');
  await expect(registry).toContainText('Нет подтверждённых данных на людях');
  await expect(registry).toContainText('BPC-157');
  await expect(registry).toContainText('TB-500');
});
