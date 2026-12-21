import { test, expect } from '@playwright/test';

// Data-dependent assertions must not hardcode counts or rankings (connections, search cards, legend items, top-6 composition).
// Assert invariants instead: required items are visible, count >= N, or values match a computed result.
// For debounced search, wait for an applied-filter signal (e.g. a known non-result card becomes hidden); never assert immediately after fill().

// Keep Node-side date helpers and the browser calendar on one explicit UTC clock.
const FROZEN_NOW = new Date('2026-11-30T12:00:00Z');

test.use({ timezoneId: 'UTC' });

function dateDaysAgo(days) {
  const date = new Date(FROZEN_NOW);
  date.setUTCDate(date.getUTCDate() - days);
  return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, '0'), String(date.getUTCDate()).padStart(2, '0')].join('-');
}

function dateDaysFromNow(days) {
  const date = new Date(FROZEN_NOW);
  date.setUTCDate(date.getUTCDate() + days);
  return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, '0'), String(date.getUTCDate()).padStart(2, '0')].join('-');
}

test.beforeEach(async ({ page }) => {
  // Keep the historical-calendar fixtures on a stable date regardless of the CI runner's month.
  // setFixedTime changes Date without freezing timers or animations.
  await page.clock.setFixedTime(new Date(FROZEN_NOW));
  await page.route('https://telegram.org/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="peptides"]').click();
});

test('date helpers are anchored to the frozen clock', async () => {
  expect(dateDaysAgo(1)).toBe('2026-11-29');
  expect(dateDaysFromNow(1)).toBe('2026-12-01');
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

test('settings show a compact save status and keep technical diagnostics collapsed', async ({ page }) => {
  await page.locator('#btnSettings').click();
  const settings = page.locator('#screen-settings');
  await expect(settings).toHaveClass(/active/);

  const status = settings.locator('#syncDiagnostics');
  await expect(status.locator('#syncDiagnosticsTitle')).toHaveText('Сохранение данных');
  await expect(status.locator('#syncDiagnosticsSummary')).toBeVisible();

  const details = status.locator('details.sync-diagnostics-details');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('#syncDiagnosticsRows')).toBeHidden();

  await details.locator('summary').click();
  await expect(details.locator('#syncDiagnosticsRows')).toBeVisible();
  await expect(details.locator('#btnSyncRetry')).toBeVisible();
  await expect(details).not.toContainText(/Worker|D1|CloudStorage/);
});




test('catalog search resolves alternate names, Russian aliases and compact identifiers', async ({ page }) => {
  const search = page.locator('#catalogSearch');
  const results = page.locator('.catalog-card');

  await search.fill('Byetta');
  await expect(results.filter({ hasText: 'Exenatide' }).first()).toBeVisible();

  await search.fill('эксенатид');
  await expect(results.filter({ hasText: 'Exenatide' }).first()).toBeVisible();

  await search.fill('KNT0919');
  await expect(results.filter({ hasText: 'KNT-0919' }).first()).toBeVisible();

  await search.fill('no-such-catalogue-alias-xyz');
  await expect(results).toHaveCount(0);
  await expect(page.locator('#catalogCount')).toContainText('Найдено: 0');
});

test('catalog layout stays usable from narrow phones through desktop widths', async ({ page }) => {
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      search: document.querySelector('#catalogSearch').getBoundingClientRect().width,
      main: document.querySelector('#screen-peptides').getBoundingClientRect().width
    }));
    expect(dimensions.document, `document overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(dimensions.body, `body overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(dimensions.search, `search field collapsed at ${width}px`).toBeGreaterThan(180);
    expect(dimensions.main, `catalog screen collapsed at ${width}px`).toBeGreaterThan(240);
  }
  await page.setViewportSize({ width: 390, height: 844 });
});

test('catalog filters, search and card detail work', async ({ page }) => {
  const details = page.locator('#catalogFilterDetails');
  await details.locator('summary').click();
  const category = page.locator('#catalogCategory');
  await expect(category).toBeVisible();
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

test('injection peptide search uses tappable native radio rows and compact aliases', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  const search = dialog.locator('#f-search');
  const select = dialog.locator('#f-pep');
  const results = dialog.locator('#f-pep-results');
  const status = dialog.locator('#f-pep-status');

  await expect(status).toContainText('Показано');
  await search.fill('BPC157');
  const bpcRow = results.locator('label.pep-search-result').filter({ hasText: 'BPC-157' }).first();
  await expect(bpcRow).toBeVisible();
  await bpcRow.click();
  await expect(bpcRow.locator('input[type="radio"]')).toBeChecked();
  await expect(bpcRow.locator('input[type="radio"]')).toBeChecked();
  await expect(status).toContainText('Выбрано: BPC-157');

  await search.fill('GHKCU');
  const ghkRow = results.locator('label.pep-search-result').filter({ hasText: 'GHK-Cu' }).first();
  await expect(ghkRow).toBeVisible();
  await ghkRow.click();
  await expect(ghkRow.locator('input[type="radio"]')).toBeChecked();
  await expect(select).toHaveValue('d11');
  await expect(status).toContainText('Выбрано: GHK-Cu');

  await dialog.locator('#f-status [data-v="done"]').click();
  await expect(dialog.locator('#f-status [data-v="done"]')).toHaveClass(/on/);

  await search.fill('no-such-compound-xyz');
  await expect(status).toContainText('Совпадений не найдено');
  await expect(select).toHaveValue('');
  await expect(dialog.locator('#f-dose')).toHaveValue('');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('injection picker searches the full visible catalogue and filters by form and type', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  const search=dialog.locator('#f-search');
  const results=dialog.locator('#f-pep-results');
  const value=dialog.locator('#f-pep');
  await dialog.locator('#f-picker-type-chips [data-value="all"]').click();
  await dialog.locator('#f-picker-advanced-filters summary').click();
  await dialog.locator('#f-picker-form').selectOption('all');
  await dialog.locator('#f-picker-focus').selectOption('all');
  const total=await value.locator('option:not([value=""])').count();
  // 70 built-in records plus at least 45 curated user-submitted records.
  expect(total).toBeGreaterThanOrEqual(115);
  const typeOptions=dialog.locator('#f-picker-type option');
  await expect(typeOptions).toHaveCount(7); // All + six catalogue classes, including hormones and AAS.
  await expect(dialog.locator('#f-picker-type option[value="steroid"]')).toHaveText('ААС / анаболический стероид');
  await expect(dialog.locator('#f-picker-type option[value="hormone"]')).toHaveText('Гормон / другое');
  await expect(dialog.locator('#f-picker-focus option').nth(1)).toBeAttached();

  await dialog.locator('#f-picker-type-chips [data-value="peptide"]').click();
  await dialog.locator('#f-picker-form').selectOption('oral');
  await search.fill('RYBELSUS');
  const row=results.locator('label.pep-search-result').filter({hasText:'Semaglutide (oral; RYBELSUS)'}).first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(value).toHaveValue('d71');
  await expect(dialog.locator('#f-oral-fields')).toBeVisible();
  await expect(dialog.locator('#f-site-fields')).toBeHidden();
  await expect(dialog.locator('#f-stock-fields')).toBeHidden();
  await dialog.locator('#f-oral-form').selectOption('tablet');
  await dialog.locator('#f-oral-count').fill('2');
  await dialog.locator('#f-oral-strength').fill('3');
  await expect(dialog.locator('#f-oral-dose-preview')).toContainText('6 мг');
  await dialog.locator('#f-status [data-v="done"]').click();
  await dialog.locator('#f-save').click();
  await expect(page.locator('#todayNextEvent')).toContainText('2 табл. × 3 мг');
  await expect(page.locator('#todayNextEvent')).toContainText('итого 6 мг');
});

test('injection picker highlights exact matches, clears search, and tolerates a typo', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  const search=dialog.locator('#f-search');
  const results=dialog.locator('#f-pep-results');
  const clear=dialog.locator('#f-picker-search-clear');

  await search.fill('GHK');
  const ghk=results.locator('label.pep-search-result').filter({hasText:'GHK-Cu'}).first();
  await expect(ghk).toBeVisible();
  await expect(ghk.locator('.pep-search-result-name mark')).toContainText('GHK');
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(search).toHaveValue('');
  await expect(clear).toBeHidden();

  await search.fill('Semaglutid');
  const semaglutide=results.locator('label.pep-search-result').filter({hasText:'Semaglutide'}).first();
  await expect(semaglutide).toBeVisible();
  await expect(dialog.locator('#f-picker-count')).toContainText('Найдено:');
  await dialog.getByRole('button',{name:'Отмена'}).click();
});

test('injection picker remembers search and filters when reopened', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  await dialog.locator('#f-picker-type-chips [data-value="small_molecule"]').click();
  await dialog.locator('#f-search').fill('AICAR');
  await expect(dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'AICAR'}).first()).toBeVisible();
  await dialog.getByRole('button',{name:'Отмена'}).click();

  await page.locator('#btnAddToday').click();
  await expect(dialog.locator('#f-search')).toHaveValue('AICAR');
  await expect(dialog.locator('#f-picker-type-chips [data-value="small_molecule"]')).toHaveAttribute('aria-pressed','true');
  await expect(dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'AICAR'}).first()).toBeVisible();
  await dialog.getByRole('button',{name:'Отмена'}).click();
});

test('injectable dose stepper follows the selected unit and remembers syringe marking', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  await dialog.locator('#f-search').fill('Liraglutide');
  const row=dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'Liraglutide'}).first();
  await row.click();

  await expect(dialog.locator('#f-dose-stepper')).toBeVisible();
  await expect(dialog.locator('#f-dose-stepper [data-dose-step]')).toHaveCount(2);
  await expect(dialog.locator('#f-syringe-fields')).toBeVisible();
  const unit=await dialog.locator('#f-unit').inputValue();
  const step=unit==='мкг'||unit==='МЕ'?1:unit==='мл'?0.01:0.1;
  const initialDose=Number(await dialog.locator('#f-dose').inputValue())||1;
  const expectedDose=Number((initialDose+step).toFixed(8));
  await dialog.locator('#f-dose').fill(String(initialDose));
  await dialog.locator('#f-dose-stepper [data-dose-step="1"]').click();
  await expect(dialog.locator('#f-dose')).toHaveValue(String(expectedDose));

  await dialog.locator('#f-syringe-type').selectOption('u100-03ml');
  await dialog.locator('#f-dt').fill('2026-11-30T08:30');
  await dialog.locator('#f-save').click();

  await page.locator('#nav button[data-screen="history"]').click();
  const record=page.locator('#histList .card').filter({hasText:'Liraglutide'}).first();
  await expect(record).toContainText('U-100 · 0,3 мл');
  await expect(record).toContainText(expectedDose.toLocaleString('ru-RU',{maximumFractionDigits:6}));
});

test('history quick actions edit injection dose and date without creating another record', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const entry=page.locator('#mInj');
  await entry.locator('#f-search').fill('Liraglutide');
  await entry.locator('#f-pep-results label.pep-search-result').filter({hasText:'Liraglutide'}).first().click();
  const initialDose=await entry.locator('#f-dose').inputValue();
  if(!initialDose)await entry.locator('#f-dose').fill('1');
  await entry.locator('#f-dt').fill('2026-11-30T08:30');
  await entry.locator('#f-save').click();

  await page.locator('#nav button[data-screen="history"]').click();
  const record=page.locator('#histList .card').filter({hasText:'Liraglutide'}).first();
  await expect(record).toBeVisible();
  await expect(page.locator('#histList .card').filter({hasText:'Liraglutide'})).toHaveCount(1);

  await record.locator('[data-act="edit-dose"]').click();
  const quick=page.locator('#mQuickEdit');
  await expect(quick).toBeVisible();
  const currentDose=Number(await quick.locator('#quickEditDose').inputValue());
  const nextDose=currentDose+1;
  await quick.locator('#quickEditDose').fill(String(nextDose));
  page.once('dialog',dialog=>dialog.accept());
  await quick.locator('#quickEditSave').click();
  await expect(quick).toBeHidden();
  await expect(record).toContainText(nextDose.toLocaleString('ru-RU',{maximumFractionDigits:6}));

  await record.locator('[data-act="edit-date"]').click();
  await expect(quick).toBeVisible();
  await quick.locator('#quickEditDate').fill('2026-11-29T09:15');
  page.once('dialog',dialog=>dialog.accept());
  await quick.locator('#quickEditSave').click();
  await expect(quick).toBeHidden();
  await expect(record).toContainText('09:15');
  await expect(page.locator('#histList .card').filter({hasText:'Liraglutide'})).toHaveCount(1);
});

test('quick date edit visibly rejects a duplicate time slot', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();

  const addInjection=async time=>{
    await page.locator('#btnAddToday').click();
    const dialog=page.locator('#mInj');
    await dialog.locator('#f-search').fill('Liraglutide');
    await dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'Liraglutide'}).first().click();
    if(!(await dialog.locator('#f-dose').inputValue()))await dialog.locator('#f-dose').fill('1');
    await dialog.locator('#f-dt').fill('2026-11-30T'+time);
    await dialog.locator('#f-save').click();
  };

  await addInjection('08:00');
  await addInjection('11:00');
  await page.locator('#nav button[data-screen="history"]').click();
  const records=page.locator('#histList .card').filter({hasText:'Liraglutide'});
  await expect(records).toHaveCount(2);

  await records.first().locator('[data-act="edit-date"]').click();
  const quick=page.locator('#mQuickEdit');
  await quick.locator('#quickEditDate').fill('2026-11-30T09:30');
  await quick.locator('#quickEditSave').click();
  await expect(quick.locator('#quickEditError')).toBeVisible();
  await expect(quick.locator('#quickEditError')).toContainText('Похожая запись');
  await quick.getByRole('button',{name:'Отмена'}).click();
  await expect(records).toHaveCount(2);
});

test('injection picker shows a factual preview only after a compound is selected', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  const preview=dialog.locator('#f-pep-preview');
  await expect(preview).toBeHidden();
  await dialog.locator('#f-search').fill('GHK-Cu');
  const row=dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'GHK-Cu'}).first();
  await row.click();
  await expect(preview).toBeVisible();
  await expect(preview).toContainText('GHK-Cu');
  await expect(preview).toContainText('Пептид');
  await expect(preview).toContainText('Статус:');
  await expect(preview.getByRole('button',{name:'Подробнее в каталоге'})).toBeVisible();
  await expect(dialog.locator('#f-dose')).toHaveValue('');
  await dialog.getByRole('button',{name:'Отмена'}).click();
});

test('injection picker can find and select a curated user-submitted catalogue record', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  const search = dialog.locator('#f-search');
  const results = dialog.locator('#f-pep-results');
  const value = dialog.locator('#f-pep');

  await dialog.locator('#f-picker-type-chips [data-value="small_molecule"]').click();
  await search.fill('AICAR');
  const row = results.locator('label.pep-search-result').filter({ hasText: 'AICAR' }).first();
  await expect(row).toBeVisible();
  await row.click();

  await expect(value).toHaveValue('user_aicar');
  await expect(row.locator('input[type="radio"]')).toBeChecked();
  await expect(dialog.locator('#f-pep-status')).toContainText('Выбрано: AICAR');
  // AICAR's metadata describes IV research exposure, not a defined route for this record.
  // Do not show injection-site controls unless the route is explicitly injectable.
  await expect(dialog.locator('#f-site-fields')).toBeHidden();
  await expect(dialog.locator('#f-oral-fields')).toBeHidden();
  await expect(dialog.locator('#f-dose')).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('non-injectable dose field stays visible without syringe controls', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  await dialog.locator('#f-search').fill('AICAR');
  await dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'AICAR'}).first().click();
  await expect(dialog.locator('#f-dose')).toBeVisible();
  await expect(dialog.locator('#f-dose-stepper')).toBeVisible();
  await expect(dialog.locator('#f-dose-stepper [data-dose-step]')).toHaveCount(2);
  await expect(dialog.locator('#f-dose-stepper [data-dose-step]').first()).toBeHidden();
  await expect(dialog.locator('#f-syringe-fields')).toBeHidden();
  await dialog.getByRole('button',{name:'Отмена'}).click();
});

test('preclinical catalogue compounds can be scheduled for personal tracking', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  await dialog.locator('#f-search').fill('KNT-0919');
  const row=dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'KNT-0919'}).first();
  await expect(row).toBeVisible();
  await expect(row.locator('.pep-search-result-badge')).toHaveCount(0);
  await expect(row).toContainText('Область не указана');
  await expect(row).toContainText('доклиническая стадия');
  await row.click();
  await expect(dialog.locator('#f-pep-status')).toContainText('Личный учёт и планирование доступны');
  await expect(dialog.locator('#btnCourse')).toBeVisible();
  await expect(dialog.locator('#f-status [data-v="pending"]')).toBeEnabled();
  await expect(dialog.locator('#f-dose')).toHaveValue('');

  await dialog.locator('#f-dose').fill('1');
  await dialog.locator('#btnCourse').click();
  const schedule=page.locator('#mSchedule');
  await expect(schedule).toBeVisible();
  await schedule.locator('#c-repeat').selectOption('daily');
  await schedule.locator('#c-days').fill('1');
  await schedule.locator('#c-times').fill('09:00');
  // Use a fixed future date relative to the frozen UTC test clock. This avoids
  // native date-input timezone/keyboard differences in mobile Safari.
  await schedule.locator('#c-start').fill('2026-12-02');
  await expect(schedule.locator('#c-start')).toHaveValue('2026-12-02');
  await expect(schedule.locator('#c-gen')).toBeEnabled();
  await schedule.locator('#c-gen').click();

  const saved=await page.evaluate(()=>({
    entries:JSON.parse(localStorage.getItem('pt_injections')||'[]'),
    courses:JSON.parse(localStorage.getItem('pt_courses')||'[]')
  }));
  expect(saved.entries).toHaveLength(1);
  expect(saved.entries[0].status).toBe('pending');
  expect(saved.entries[0].peptideId).toBe('d35');
  expect(saved.entries[0].courseId).toBeTruthy();
  expect(saved.courses).toHaveLength(1);
});

test('user-submitted catalogue entries can also be added to personal schedules', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog=page.locator('#mInj');
  await dialog.locator('#f-search').fill('ACE-031');
  const row=dialog.locator('#f-pep-results label.pep-search-result').filter({hasText:'ACE-031'}).first();
  await expect(row).toBeVisible();
  await expect(row.locator('.pep-search-result-badge')).toHaveCount(0);
  await row.click();
  await expect(dialog.locator('#f-pep-status')).toContainText('Личный учёт и планирование доступны');
  await expect(dialog.locator('#btnCourse')).toBeVisible();
  await expect(dialog.locator('#f-status [data-v="pending"]')).toBeEnabled();
  await expect(dialog.locator('#f-dose')).toHaveValue('');
});

test('PK model panel is open and labels the apparent-compartment amount', async ({ page }) => {
  await page.locator('#nav button[data-screen="history"]').click();
  await page.locator('#myInjectionTabs [data-my-view="chart"]').click();
  const panel = page.locator('#advancedPk');
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(node => node.open)).toBe(true);
  await expect(panel).toContainText('не измерение и не точная суммарная масса препарата');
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

test('half-life reference explains its purpose and stays collapsed until opened', async ({ page }) => {
  await page.locator('#nav button[data-screen="history"]').click();
  await page.locator('#myInjectionTabs [data-my-view="chart"]').click();
  const details=page.locator('#pkHalfLifeRegistry');
  await expect(page.locator('.pk-reference-intro')).toContainText('не измерение вашего уровня и не прогноз эффекта');
  expect(await details.evaluate(node => node.open)).toBe(false);
  await details.locator('summary').click();
  const registry=page.locator('#pkHalfLifeRows');
  await expect(registry).toContainText('Подтверждённый человеческий t½');
  await expect(registry).toContainText('Пользовательские значения t½');
  await expect(registry).toContainText('Нет подтверждённых данных на людях');
  await expect(registry).toContainText('BPC-157');
  await expect(registry).toContainText('TB-500');
});


test('iPhone backup export opens the native share sheet with a valid JSON file', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-safari', 'The native file share flow is specific to iOS.');

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: payload => Array.isArray(payload && payload.files) &&
        payload.files.length === 1 && payload.files[0] instanceof File
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async payload => {
        const file = payload.files[0];
        window.__sharedBackup = {
          name: file.name,
          type: file.type,
          content: await file.text()
        };
      }
    });
  });
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#btnSettings').click();
  await page.locator('#btnBackupToggle').click();
  await page.locator('#btnBackupExport').click();

  await expect.poll(() => page.evaluate(() => window.__sharedBackup && window.__sharedBackup.name))
    .toMatch(/^peptide-tracker-backup-.*\.json$/);
  const backup = await page.evaluate(() => ({
    name: window.__sharedBackup.name,
    type: window.__sharedBackup.type,
    data: JSON.parse(window.__sharedBackup.content)
  }));
  expect(backup.type).toBe('application/json');
  expect(backup.data.app).toBe('peptide-tracker');
  expect(backup.data.version).toBe(5);
  for (const collection of ['peptides', 'injections', 'vials', 'courses', 'templates', 'diary']) {
    expect(Array.isArray(backup.data[collection])).toBe(true);
  }
  await expect(page.locator('#toast')).toContainText('Файл передан в выбранное приложение');
});

test('backup import rejects an incomplete snapshot without changing saved records', async ({ page }) => {
  await page.locator('#btnSettings').click();
  await page.locator('#btnBackupToggle').click();
  const before = await page.evaluate(() => localStorage.getItem('pt_injections'));
  await page.locator('#btnBackupImport').click();
  await page.locator('#fileBackup').setInputFiles({
    name: 'incomplete-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      app: 'peptide-tracker',
      version: 4,
      exportedAt: new Date().toISOString(),
      peptides: [],
      injections: [],
      settings: { remindersEnabled: true, reminderMinutesBefore: 15 },
      vials: []
    }))
  });
  await expect(page.locator('#toast')).toContainText('не соответствует текущему формату');
  expect(await page.evaluate(() => localStorage.getItem('pt_injections'))).toBe(before);
});

test('top-level dose entered after selecting historical dates syncs untouched rows', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  await dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'BPC-157' }).first().click();

  await dialog.locator('#f-history-toggle').click();
  await dialog.locator('#f-history-calendar [data-history-date="2026-11-03"]').click();
  await dialog.locator('#f-history-calendar [data-history-date="2026-11-07"]').click();
  let rows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('[data-history-field="dose"]')).toHaveValue('');

  await dialog.locator('#f-dose').fill('0.25');
  rows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(rows.nth(0).locator('[data-history-field="dose"]')).toHaveValue('0.25');
  await expect(rows.nth(1).locator('[data-history-field="dose"]')).toHaveValue('0.25');

  const rowDoseField = rows.nth(0).locator('[data-history-field="dose"]');
  await rowDoseField.scrollIntoViewIfNeeded();
  await rowDoseField.click();
  await rowDoseField.fill('0.4');
  await expect(rowDoseField).toHaveValue('0.4');
  await dialog.locator('#f-dose').fill('0.3');
  rows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(rows.nth(0).locator('[data-history-field="dose"]')).toHaveValue('0.4');
  await expect(rows.nth(1).locator('[data-history-field="dose"]')).toHaveValue('0.3');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('historical entry modal remains scrollable on a narrow phone viewport', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  await dialog.locator('#f-pep-results label.pep-search-result')
    .filter({ hasText: 'BPC-157' }).first().click();

  await dialog.locator('#f-history-toggle').click();
  await dialog.locator('#f-history-calendar [data-history-date="2026-11-03"]').click();
  await dialog.locator('#f-history-calendar [data-history-date="2026-11-07"]').click();

  const sheet = dialog.locator('.sheet');
  const doseField = dialog.locator('#f-history-preview [data-history-field="dose"]').first();
  const initialScroll = await sheet.evaluate(el => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    scrollTop: el.scrollTop,
    pageScrollTop: document.scrollingElement.scrollTop,
    pageBodyTop: document.body.getBoundingClientRect().top
  }));
  expect(initialScroll.scrollHeight).toBeGreaterThan(initialScroll.clientHeight);

  const sheetBox = await sheet.boundingBox();
  expect(sheetBox).not.toBeNull();
  const pageScrollTop = initialScroll.pageScrollTop;
  const hasTouch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  let cdp;
  if (browserName === 'chromium' && hasTouch) {
    cdp = await page.context().newCDPSession(page);
  } else if (browserName === 'webkit') {
    // Playwright WebKit has no touch-swipe API. Keep the sheet keyboard-reachable for
    // automated WebKit coverage; the native iPhone swipe is covered by manual device QA.
    await sheet.evaluate(el => {
      el.setAttribute('tabindex', '0');
      el.focus({ preventScroll: true });
    });

    // Verify that the iOS touch guard allows an in-range gesture and blocks overscroll
    // at both edges. Synthetic events exercise the guard only; they do not fake native scrolling.
    const dispatchTouch = (selector, startY, endY) => page.evaluate(({ selector, startY, endY }) => {
      const target = document.querySelector(selector);
      const send = (type, clientY) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'touches', { value: [{ clientY }] });
        target.dispatchEvent(event);
        return event;
      };
      send('touchstart', startY);
      return send('touchmove', endY).defaultPrevented;
    }, { selector, startY, endY });

    await sheet.evaluate(el => { el.scrollTop = 0; });
    expect(await dispatchTouch('#f-search', 120, 80)).toBe(false);
    expect(await dispatchTouch('#f-search', 80, 120)).toBe(true);
    await sheet.evaluate(el => { el.scrollTop = el.scrollHeight; });
    expect(await dispatchTouch('#f-save', 120, 80)).toBe(true);
    expect(await dispatchTouch('#f-save', 80, 120)).toBe(false);
    await sheet.evaluate(el => { el.scrollTop = 0; });
  }

  const scrollDialog = async (delta, { toBoundary = false } = {}) => {
    if (cdp) {
      const box = await sheet.boundingBox();
      // Start in the sheet's left padding, not over centered inputs/buttons. A touch
      // beginning on a form control can select text or focus the field instead of scrolling.
      const x = Math.round(box.x + 8);
      const yStart = Math.round(box.y + box.height * (delta > 0 ? 0.75 : 0.25));
      const yEnd = Math.round(box.y + box.height * (delta > 0 ? 0.25 : 0.75));
      const swipeDistance = Math.max(80, box.height * 0.5);
      const swipeCount = toBoundary ? 40 : Math.max(1, Math.ceil(Math.abs(delta) / swipeDistance));
      if (toBoundary) {
        const startTarget = await page.evaluate(({ x, y }) => {
          const element = document.elementFromPoint(x, y);
          return {
            insideSheet: Boolean(element?.closest('.sheet')),
            interactive: Boolean(element?.closest('input,button,select,textarea,a,[contenteditable="true"]'))
          };
        }, { x, y: yStart });
        expect(startTarget.insideSheet).toBe(true);
        expect(startTarget.interactive).toBe(false);
      }
      // Repeated paced touch gestures continue until live scroll metrics reach the edge.
      for (let swipe = 0; swipe < swipeCount; swipe++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart', touchPoints: [{ x, y: yStart, id: 1 }]
        });
        for (let step = 1; step <= 8; step++) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x, y: Math.round(yStart + (yEnd - yStart) * step / 8), id: 1 }]
          });
          await page.waitForTimeout(12);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(120);
        if (toBoundary && await sheet.evaluate(el =>
          Math.max(0, el.scrollHeight - el.clientHeight - el.scrollTop) <= 3
        )) break;
      }
    } else if (browserName === 'webkit') {
      // PageDown/PageUp is the available native WebKit input path in Playwright.
      await sheet.evaluate(el => el.focus({ preventScroll: true }));
      if (toBoundary && delta > 0) {
        // Re-read live metrics after every keypress. A fixed page count can miss the
        // final few CSS pixels when WebKit rounds scrollTop/clientHeight differently.
        const maxSteps = await sheet.evaluate(el =>
          Math.max(4, Math.ceil((el.scrollHeight - el.clientHeight) /
            Math.max(el.clientHeight * 0.65, 1)) + 4)
        );
        for (let step = 0; step < maxSteps; step++) {
          const position = await sheet.evaluate(el => ({
            top: el.scrollTop,
            max: Math.max(0, el.scrollHeight - el.clientHeight)
          }));
          if (position.max - position.top <= 1.5) break;
          await page.keyboard.press('PageDown');
          await page.waitForTimeout(80);
        }
      } else {
        const pageSteps = await sheet.evaluate((el, amount) =>
          Math.max(1, Math.ceil(Math.abs(amount) / Math.max(el.clientHeight * 0.8, 1))),
          delta
        );
        for (let step = 0; step < pageSteps; step++) {
          await page.keyboard.press(delta > 0 ? 'PageDown' : 'PageUp');
          await page.waitForTimeout(80);
        }
      }
    } else {
      const box = await sheet.boundingBox();
      const distance = toBoundary
        ? await sheet.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop + el.clientHeight)
        : delta;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, distance);
    }
  };

  const beforeFirstScroll = await sheet.evaluate(el => el.scrollTop);
  await scrollDialog(420);
  await expect.poll(() => sheet.evaluate(el => el.scrollTop)).toBeGreaterThan(beforeFirstScroll);
  expect(await page.evaluate(() => document.scrollingElement.scrollTop)).toBe(pageScrollTop);
  expect(await page.evaluate(() => document.body.getBoundingClientRect().top)).toBe(initialScroll.pageBodyTop);

  await doseField.scrollIntoViewIfNeeded();
  await expect(doseField).toBeInViewport();
  await doseField.click();
  await doseField.fill('0.45');
  await expect(doseField).toHaveValue('0.45');

  const afterDownScroll = await sheet.evaluate(el => el.scrollTop);
  await scrollDialog(-420);
  await expect.poll(() => sheet.evaluate(el => el.scrollTop)).toBeLessThan(afterDownScroll);

  // Reach the dialog's lower boundary, then attempt one more scroll. The page underneath
  // must not move (no scroll chaining), and both actions must remain within the viewport.
  await scrollDialog(2400, { toBoundary: true });
  await expect.poll(() => sheet.evaluate(el =>
    Math.max(0, el.scrollHeight - el.clientHeight - el.scrollTop)
  )).toBeLessThanOrEqual(3);
  const bottomScrollTop = await sheet.evaluate(el => el.scrollTop);
  await scrollDialog(700);
  // WebKit can report a fractional/rounded pixel at the boundary; tolerate at most
  // 1.5 CSS px, while still failing on any meaningful additional movement.
  await expect.poll(() => sheet.evaluate((el, expected) =>
    Math.abs(el.scrollTop - expected), bottomScrollTop
  )).toBeLessThanOrEqual(1.5);
  expect(await page.evaluate(() => document.scrollingElement.scrollTop)).toBe(pageScrollTop);
  if (cdp) await cdp.detach();

  const assertInsideViewport = async locator => {
    const box = await locator.boundingBox();
    expect(box).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y + box.height).toBeLessThanOrEqual(568);
  };
  await expect(dialog.locator('#f-save')).toBeVisible();
  await assertInsideViewport(dialog.locator('#f-save'));
  await assertInsideViewport(dialog.getByRole('button', { name: 'Отмена' }));
  await expect(dialog.getByRole('button', { name: 'Отмена' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(dialog).toBeHidden();
});

test('historical calendar supports multi-date entry with individual dose edits', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  const row = dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'BPC-157' }).first();
  await expect(row).toBeVisible();
  await row.click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');
  await dialog.locator('#f-history-toggle').click();
  await expect(dialog.locator('#f-history-calendar')).toBeVisible();
  await dialog.locator('#f-history-time').fill('09:00');

  const firstDate = dateDaysAgo(2);
  const secondDate = dateDaysAgo(4);
  await dialog.locator('[data-history-date="' + firstDate + '"]').click();
  await dialog.locator('[data-history-date="' + secondDate + '"]').click();
  const rows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(rows).toHaveCount(2);
  await rows.nth(0).locator('[data-history-field="dose"]').fill('0.5');
  await rows.nth(0).locator('[data-history-field="unit"]').selectOption('мг');
  await expect(dialog.locator('#f-status [data-v="done"]')).toHaveClass(/on/);
  await dialog.locator('#f-save').click();

  await page.locator('#nav button[data-screen="history"]').click();
  await expect(page.locator('#myInjectionSummary')).toContainText('Всего записей: 2');
  await expect(page.locator('#histList .card')).toHaveCount(2);
  await expect(page.locator('#histList')).toContainText('Сделано');
  const storage = await page.evaluate(() => ({
    courses: JSON.parse(localStorage.getItem('pt_courses') || '[]'),
    draft: localStorage.getItem('pt_historical_entry_draft')
  }));
  expect(storage).toEqual({ courses: [], draft: null });
});

test('historical weekday repeat supports Tuesday and Saturday, exclusions and reusable templates', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  await dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'BPC-157' }).first().click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');
  await dialog.locator('#f-history-toggle').click();
  await dialog.locator('#f-history-modes [data-history-mode="weekdays"]').click();
  await dialog.locator('#f-history-time').fill('09:00');
  await dialog.locator('#f-history-start').fill('2026-11-17');
  await dialog.locator('#f-history-end').fill('2026-11-28');
  await dialog.locator('#f-history-weekdays input[value="2"]').check();
  await dialog.locator('#f-history-weekdays input[value="6"]').check();
  await dialog.locator('#f-history-generate').click();

  const rows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveAttribute('data-history-date-row', '2026-11-17');
  await rows.nth(1).locator('[data-history-remove]').click();
  await expect(rows).toHaveCount(3);
  await expect(dialog.locator('#f-history-reset-exclusions')).toBeVisible();
  await rows.nth(0).locator('[data-history-field="dose"]').fill('0.3');
  await rows.nth(0).locator('[data-history-field="unit"]').selectOption('мг');
  await rows.nth(1).locator('[data-history-field="dose"]').fill('0.3');
  await rows.nth(1).locator('[data-history-field="unit"]').selectOption('мг');

  await dialog.locator('#f-history-template-name').fill('Вторник и суббота');
  await dialog.locator('#f-history-template-save').click();
  await expect(dialog.locator('#f-history-template')).toContainText('Вторник и суббота');
  await dialog.locator('#f-save').click();

  const stored = await page.evaluate(() => ({
    records: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
    templates: JSON.parse(localStorage.getItem('pt_templates') || '[]'),
    courses: JSON.parse(localStorage.getItem('pt_courses') || '[]')
  }));
  expect(stored.records).toHaveLength(3);
  expect(stored.records.every(record => record.status === 'done' && !record.courseId)).toBe(true);
  expect(stored.templates.some(template => template.name === 'Вторник и суббота' &&
    template.historyConfig && template.historyConfig.pattern === 'weekdays' &&
    template.historyConfig.excludedDates.includes('2026-11-21'))).toBe(true);
  expect(stored.courses).toHaveLength(0);

  await page.locator('#btnAddToday').click();
  await dialog.locator('#f-history-toggle').click();
  await dialog.locator('#f-history-template').selectOption({ label: 'Вторник и суббота' });
  await dialog.locator('#f-history-template-apply').click();
  const reappliedRows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(reappliedRows).toHaveCount(3);
  await expect(reappliedRows.nth(0).locator('[data-history-field="dose"]')).toHaveValue('0.3');
  await expect(reappliedRows.nth(0).locator('[data-history-field="unit"]')).toHaveValue('мг');
  await dialog.locator('#f-history-start').fill('2026-11-03');
  await dialog.locator('#f-history-end').fill('2026-11-14');
  await dialog.locator('#f-history-generate').click();
  const nextPeriodRows = dialog.locator('#f-history-preview .history-preview-row');
  await expect(nextPeriodRows).toHaveCount(4);
  await expect(nextPeriodRows.nth(0)).toHaveAttribute('data-history-date-row', '2026-11-03');
  await expect(nextPeriodRows.nth(0).locator('[data-history-field="dose"]')).toHaveValue('0.3');
  await expect(nextPeriodRows.nth(0).locator('[data-history-field="unit"]')).toHaveValue('мг');
  await expect(nextPeriodRows.nth(1).locator('[data-history-field="dose"]')).toHaveValue('250');
  await expect(nextPeriodRows.nth(1).locator('[data-history-field="unit"]')).toHaveValue('мкг');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('closing an empty history builder restores ordinary single-entry save controls', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  await dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'BPC-157' }).first().click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');

  const save = dialog.locator('#f-save');
  await dialog.locator('#f-history-toggle').click();
  await expect(save).toBeDisabled();
  await dialog.locator('#f-history-toggle').click();
  await expect(save).toBeEnabled();
  await expect(save).toHaveText('Сохранить');
  await expect(dialog.locator('#f-status [data-v="pending"]')).toHaveClass(/on/);
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('historical entry draft survives closing and reopening the form', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  await dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'BPC-157' }).first().click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');
  await dialog.locator('#f-history-toggle').click();
  await dialog.locator('#f-history-time').fill('09:00');
  await dialog.locator('[data-history-date="' + dateDaysAgo(1) + '"]').click();
  await dialog.getByRole('button', { name: 'Отмена' }).click();

  await page.locator('#btnAddToday').click();
  await expect(dialog.locator('#f-history-draft-notice')).toBeVisible();
  await dialog.locator('#f-history-resume-draft').click();
  await expect(dialog.locator('#f-history-preview .history-preview-row')).toHaveCount(1);
  await expect(dialog.locator('#f-dose')).toHaveValue('250');
  await dialog.locator('#f-save').click();

  await expect.poll(() => page.evaluate(() => localStorage.getItem('pt_historical_entry_draft'))).toBeNull();
  await page.locator('#nav button[data-screen="history"]').click();
  await expect(page.locator('#myInjectionSummary')).toContainText('Всего записей: 1');
});

test('journal records can be edited and deleted after backdating', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('BPC157');
  const row = dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'BPC-157' }).first();
  await expect(row).toBeVisible();
  await row.click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');
  await dialog.locator('#f-dt').fill(dateDaysAgo(4) + 'T10:00');
  await dialog.locator('#f-status [data-v="done"]').click();
  await dialog.locator('#f-save').click();

  await page.locator('#nav button[data-screen="history"]').click();
  let entry = page.locator('#histList .card').filter({ hasText: 'BPC-157' }).first();
  await expect(entry).toBeVisible();
  await entry.locator('[data-act="edit"]').click();
  await expect(dialog.locator('#f-bulk-fields')).toBeHidden();
  await dialog.locator('#f-dt').fill(dateDaysAgo(3) + 'T11:30');
  await dialog.locator('#f-note').fill('исправлено');
  await dialog.locator('#f-save').click();
  entry = page.locator('#histList .card').filter({ hasText: 'BPC-157' }).first();
  await expect(entry).toContainText('исправлено');

  page.once('dialog', confirmation => confirmation.accept());
  await entry.locator('[data-act="del"]').click();
  await expect(page.locator('#histList .card').filter({ hasText: 'BPC-157' })).toHaveCount(0);
});


test('clearing local data requires the confirmation word and empties every user collection', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('pt_injections', JSON.stringify([{ id: 'test-injection' }]));
    localStorage.setItem('pt_vials', JSON.stringify([{ id: 'test-stock' }]));
    localStorage.setItem('pt_courses', JSON.stringify([{ id: 'test-course' }]));
    localStorage.setItem('pt_templates', JSON.stringify([{ id: 'test-template' }]));
    localStorage.setItem('pt_diary', JSON.stringify([{ id: 'test-diary', date: '2026-11-29' }]));
  });
  await page.reload();
  await page.locator('#btnSettings').click();
  await page.locator('#btnWipe').click();
  await expect(page.locator('#wipe-ok')).toBeDisabled();
  await page.locator('#wipe-input').fill('УДАЛИТЬ');
  await page.locator('#wipe-ok').click();
  await expect(page.locator('#toast')).toContainText('Локальные данные на этом устройстве очищены');
  const stored = await page.evaluate(() => ({
    injections: JSON.parse(localStorage.getItem('pt_injections')),
    vials: JSON.parse(localStorage.getItem('pt_vials')),
    courses: JSON.parse(localStorage.getItem('pt_courses')),
    templates: JSON.parse(localStorage.getItem('pt_templates')),
    diary: JSON.parse(localStorage.getItem('pt_diary'))
  }));
  expect(stored).toEqual({ injections: [], vials: [], courses: [], templates: [], diary: [] });
});


test('sync diagnostics show technical state only and disable retry while offline', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('sync-diagnostics-private-fixture', 'do-not-render-this-private-note'));
  await page.locator('#btnSettings').click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
  });
  const panel = page.locator('#syncDiagnostics');
  await expect(panel).toBeVisible();
  await panel.locator('.sync-diagnostics-details > summary').click();
  await expect(panel).toContainText('Нет подключения');
  await expect(page.locator('#btnSyncRetry')).toBeDisabled();
  await expect(panel).not.toContainText('do-not-render-this-private-note');
  await expect(panel).not.toContainText('initData');
  await expect(panel).not.toContainText('telegram_user_id');
});

test('schedule wizard creates interval events, shows a calendar, pauses and edits future plans', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('Exenatide');
  const row = dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'Exenatide' }).first();
  await expect(row).toBeVisible();
  await row.click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');
  await dialog.locator('#btnCourse').click();

  const schedule = page.locator('#mSchedule');
  await expect(schedule).toBeVisible();
  await schedule.locator('#c-repeat').selectOption('interval');
  const tomorrow = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  });
  await schedule.locator('#c-start').fill(tomorrow);
  await schedule.locator('#c-days').fill('8');
  await schedule.locator('#c-interval').fill('3');
  await schedule.locator('#c-times').fill('09:00');
  await expect(schedule.locator('#c-preview')).toContainText('Будет создано 3 событий');
  await schedule.locator('#c-gen').click();
  await expect(schedule).toBeHidden();

  await page.locator('#nav button[data-screen="history"]').click();
  let course = page.locator('#courseList .card').filter({ hasText: 'Exenatide' }).first();
  await expect(course).toBeVisible();
  await course.locator('[data-a="calendar"]').click();
  await expect(course.locator('.course-calendar')).toBeVisible();
  await expect(course.locator('.course-calendar-day.has-events')).toHaveCount(3);

  await course.locator('[data-a="pause"]').click();
  course = page.locator('#courseList .card').filter({ hasText: 'Exenatide' }).first();
  await expect(course).toContainText('Расписание приостановлено');
  await course.locator('[data-a="pause"]').click();
  course = page.locator('#courseList .card').filter({ hasText: 'Exenatide' }).first();
  await expect(course).not.toContainText('Расписание приостановлено');

  await course.locator('[data-a="edit"]').click();
  await expect(schedule).toBeVisible();
  await schedule.locator('#c-interval').fill('2');
  await expect(schedule.locator('#c-preview')).toContainText('Будет создано 4 событий');
  page.once('dialog', confirmation => confirmation.accept());
  await schedule.locator('#c-gen').click();
  await expect(schedule).toBeHidden();
  course = page.locator('#courseList .card').filter({ hasText: 'Exenatide' }).first();
  await expect(course).toContainText('4 событий');
});


test('new schedules contain no preselected pattern, duration or times', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const dialog = page.locator('#mInj');
  await dialog.locator('#f-search').fill('Exenatide');
  const row = dialog.locator('#f-pep-results label.pep-search-result').filter({ hasText: 'Exenatide' }).first();
  await expect(row).toBeVisible();
  await row.click();
  await dialog.locator('#f-dose').fill('250');
  await dialog.locator('#f-unit').selectOption('мкг');
  await dialog.locator('#btnCourse').click();

  const schedule = page.locator('#mSchedule');
  await expect(schedule).toBeVisible();
  await expect(schedule.locator('#c-repeat')).toHaveValue('');
  await expect(schedule.locator('#c-start')).toHaveValue('');
  await expect(schedule.locator('#c-days')).toHaveValue('');
  await expect(schedule.locator('#c-interval')).toHaveValue('');
  await expect(schedule.locator('#c-times')).toHaveValue('');
  await expect(schedule.locator('#c-gen')).toBeDisabled();
  await expect(schedule.locator('#c-timezone-note')).toContainText('часовому поясу устройства');
});

 
test('nonclinical PK rows expose their own source links in the peptide detail card', async ({ page }) => {
  await page.locator('#catalogSearch').fill('Hexarelin');
  const opener = page.locator('.catalog-open-btn[aria-label="Открыть карточку Hexarelin"]');
  await expect(opener).toBeVisible();
  await opener.click();

  const dialog = page.locator('#mPepCard');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('#pepCardBody h2')).toHaveText('Hexarelin');
  const animals = dialog.locator('.pk-panel .pk-animal');
  await expect(animals).toHaveCount(2);
  const links = animals.locator('.pk-field-source');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/8545255/');
  await expect(links.nth(1)).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/10611139/');
  await expect(links.nth(0)).toHaveAttribute('rel', 'noopener noreferrer');
});


test('wellbeing diary saves cleanly, edits by id and deletes only the selected entry', async ({ page }) => {
  const historical = {
    id: 'older-diary-record',
    date: '2026-11-25',
    weight: 78,
    sleep: 7,
    mood: 3,
    symptom: 'старая заметка',
    symptomSeverity: 2,
    legacyField: 'must-survive-edit'
  };
  await page.evaluate(record => localStorage.setItem('pt_diary', JSON.stringify([record])), historical);
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#btnStats').click();
  await expect(page.locator('#screen-stats')).toHaveClass(/active/);
  await expect(page.locator('[data-diary-edit="older-diary-record"]')).toBeVisible();

  await page.locator('#d-w').fill('80');
  await page.locator('#d-s').fill('8');
  await page.locator('#d-m').selectOption('4');
  await page.locator('#d-symptom').fill('новая заметка');
  await page.locator('#d-severity').selectOption('3');
  await page.locator('#d-save').click();
  await expect(page.locator('#d-w')).toHaveValue('');
  await expect(page.locator('#d-s')).toHaveValue('');
  await expect(page.locator('#d-m')).toHaveValue('');
  await expect(page.locator('#d-symptom')).toHaveValue('');
  await expect(page.locator('#d-severity')).toHaveValue('');

  let records = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_diary') || '[]'));
  expect(records).toHaveLength(2);
  const todayRecord = records.find(record => record.date === '2026-11-30');
  expect(todayRecord).toBeTruthy();
  const todayId = todayRecord.id;

  // A second save for the same date updates the existing record, not a duplicate.
  await page.locator('#d-w').fill('79');
  await page.locator('#d-save').click();
  records = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_diary') || '[]'));
  expect(records).toHaveLength(2);
  expect(records.find(record => record.date === '2026-11-30').id).toBe(todayId);
  expect(records.find(record => record.date === '2026-11-30').weight).toBe(79);

  await page.locator('[data-diary-edit="older-diary-record"]').click();
  await expect(page.locator('#d-w')).toHaveValue('78');
  await expect(page.locator('#d-symptom')).toHaveValue('старая заметка');
  await page.locator('#d-w').fill('77');
  await page.locator('#d-save').click();
  records = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_diary') || '[]'));
  expect(records).toHaveLength(2);
  const editedHistorical = records.find(record => record.id === 'older-diary-record');
  expect(editedHistorical.date).toBe('2026-11-25');
  expect(editedHistorical.weight).toBe(77);
  expect(editedHistorical.legacyField).toBe('must-survive-edit');

  page.once('dialog', confirmation => confirmation.accept());
  await page.locator('[data-diary-delete="' + todayId + '"]').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('pt_diary') || '[]').length)).toBe(1);
  records = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_diary') || '[]'));
  expect(records[0].id).toBe('older-diary-record');
  expect(records[0].legacyField).toBe('must-survive-edit');
});


test('catalogue detail presents evidence, safety context and usable source links on mobile and desktop', async ({ page }) => {
  await page.locator('#catalogSearch').fill('BPC-157');
  await page.locator('.catalog-open-btn').first().click();
  const dialog = page.locator('#mPepCard');
  const body = dialog.locator('#pepCardBody');
  await expect(dialog).toBeVisible();
  await expect(body.locator('.catalog-quick-summary')).toBeVisible();
  await expect(body.locator('.catalog-summary-tile')).toHaveCount(3);
  await expect(body.locator('.catalog-education-panel')).toBeVisible();
  await expect(body.locator('.catalog-education-panel')).toContainText('Что известно об эффективности');
  await expect(body.locator('.catalog-education-panel')).toContainText('Безопасность и ограничения');
  const sources = body.locator('.catalog-education-source');
  await expect(sources.first()).toBeVisible();
  const sourceCount = await sources.count();
  expect(sourceCount).toBeGreaterThan(0);
  for (let i = 0; i < sourceCount; i++) {
    await expect(sources.nth(i)).toHaveAttribute('href', /^https:\/\//);
    await expect(sources.nth(i)).toHaveAttribute('rel', /noopener/);
  }

  for (const width of [320, 360, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await body.evaluate(node => ({
      client: node.clientWidth,
      scroll: node.scrollWidth,
      panel: node.querySelector('.catalog-education-panel').getBoundingClientRect().width
    }));
    expect(dimensions.scroll, `catalogue detail overflow at ${width}px`).toBeLessThanOrEqual(dimensions.client + 1);
    expect(dimensions.panel, `education panel collapsed at ${width}px`).toBeGreaterThan(200);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});


test('catalogue list cards show research evidence breakdown and remain responsive', async ({ page }) => {
  await page.locator('#catalogSearch').fill('BPC-157');
  const firstCard = page.locator('.catalog-card').first();
  const summary = firstCard.locator('.catalog-research-summary');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('Животные модели');
  await expect(summary).toContainText('Ограниченные данные у людей');
  await expect(summary).toContainText('ссылок на источники');

  const cards = page.locator('.catalog-card');
  const cardCount = await cards.count();
  expect(cardCount).toBeGreaterThan(0);
  await expect(cards.first().locator('.catalog-research-summary')).toBeVisible();

  for (const width of [320, 360, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.locator('#screen-peptides').evaluate(node => ({
      client: node.clientWidth,
      scroll: node.scrollWidth
    }));
    expect(dimensions.scroll, `catalogue list overflow at ${width}px`).toBeLessThanOrEqual(dimensions.client + 1);
  }
});


test('today dashboard shows the next event, day timeline and dated wellbeing values without changing records', async ({ page }) => {
  const fixtures = await page.evaluate(() => {
    const now = new Date();
    const at = offsetMinutes => {
      const date = new Date(now.getTime() + offsetMinutes * 60 * 1000);
      const pad = value => String(value).padStart(2, '0');
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
        'T' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':00';
    };
    const today = at(0).slice(0, 10);
    const yesterday = new Date(now.getTime() - 86400000);
    const yesterdayKey = yesterday.getFullYear() + '-' + String(yesterday.getMonth() + 1).padStart(2, '0') +
      '-' + String(yesterday.getDate()).padStart(2, '0');
    return {
      injections: [
        { id: 'today-overdue', peptideId: 'd1', dose: 250, unit: 'мкг', datetimeISO: at(-60), status: 'pending' },
        { id: 'today-next', peptideId: 'd1', dose: 250, unit: 'мкг', datetimeISO: at(60), status: 'pending' },
        { id: 'today-done', peptideId: 'd1', dose: 250, unit: 'мкг', datetimeISO: at(-120), status: 'done' }
      ],
      diary: [
        { id: 'diary-old', date: yesterdayKey, weight: 79, sleep: 6.5, symptom: '' },
        { id: 'diary-new', date: today, weight: 80, sleep: 7.5, symptom: 'Небольшая заметка' }
      ]
    };
  });
  await page.evaluate(data => {
    localStorage.setItem('pt_injections', JSON.stringify(data.injections));
    localStorage.setItem('pt_diary', JSON.stringify(data.diary));
  }, fixtures);
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="today"]').click();

  await expect(page.locator('#todayNextEvent')).toContainText('BPC-157');
  await expect(page.locator('#todayNextEvent')).toContainText('через');
  await expect(page.locator('#todayNextEvent')).toContainText('Просрочено');
  await expect(page.locator('#todayNextEvent')).toContainText('План');
  await expect(page.locator('#todayNextEvent')).toContainText('Просрочено');
  await expect(page.locator('#todayNextEvent')).toContainText('Выполнено');
  await expect(page.locator('#todayWellbeing')).toContainText('Моё состояние');
  await expect(page.locator('#todayWellbeing')).toContainText('80 кг');
  await expect(page.locator('#todayWellbeing')).toContainText('+1 кг к прошлой записи');
  await expect(page.locator('#todayWellbeing')).toContainText('7.5 ч');

  const saved = await page.evaluate(() => ({
    injections: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
    diary: JSON.parse(localStorage.getItem('pt_diary') || '[]')
  }));
  // Reminder bookkeeping may add remindedAt to overdue pending records;
  // verify that all user-entered injection fields and diary entries remain intact.
  expect(saved.injections.map(({ remindedAt, ...record }) => record)).toEqual(fixtures.injections);
  expect(saved.diary).toEqual(fixtures.diary);
});


test('today plan includes future course injections in one compact expandable block', async ({ page }) => {
  const fixtures = await page.evaluate(() => {
    const dateAt = offset => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      date.setHours(12, 0, 0, 0);
      return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0') + 'T12:00:00';
    };
    return {
      injections: [
        { id: 'plan-tomorrow', peptideId: 'd1', dose: 300, unit: 'мкг', datetimeISO: dateAt(1), status: 'pending', courseId: 'course-plan' },
        { id: 'plan-next-day', peptideId: 'd1', dose: 325, unit: 'мкг', datetimeISO: dateAt(2), status: 'pending', courseId: 'course-plan' },
        { id: 'plan-later', peptideId: 'd1', dose: 350, unit: 'мкг', datetimeISO: dateAt(3), status: 'pending', courseId: 'course-plan' }
      ],
      courses: [{ id: 'course-plan', name: 'BPC-157 · расписание · 3 событий', paused: false, schedule: { pattern: 'interval' } }]
    };
  });
  await page.evaluate(({ injections, courses }) => {
    localStorage.setItem('pt_injections', JSON.stringify(injections));
    localStorage.setItem('pt_courses', JSON.stringify(courses));
  }, fixtures);
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="today"]').click();

  const plan = page.locator('#todayNextEvent');
  await expect(plan).toContainText('План');
  await expect(plan).toContainText('BPC-157');
  await expect(plan).toContainText('Показать весь план');
  await expect(plan).not.toContainText('Пока нет ближайших событий');
  await expect(page.locator('#screen-today #courseList')).toHaveCount(0);
  await plan.locator('details.today-plan-details > summary').click();
  await expect(plan.locator('.today-plan-date-group')).toHaveCount(2);
  await expect(plan).toContainText('Завтра');
  const saved = await page.evaluate(() => ({
    injections: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
    courses: JSON.parse(localStorage.getItem('pt_courses') || '[]')
  }));
  expect(saved).toEqual(fixtures);
});

test('today plan shows the nearest future course event when today has no injections', async ({ page }) => {
  const fixture = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(9, 30, 0, 0);
    const datetimeISO = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0') + 'T09:30:00';
    return {
      injections: [{ id: 'future-only', peptideId: 'd1', dose: 250, unit: 'мкг', datetimeISO, status: 'pending', courseId: 'course-future' }],
      courses: [{ id: 'course-future', name: 'BPC-157 · расписание · 1 событие', paused: false, schedule: { pattern: 'interval' } }]
    };
  });
  await page.evaluate(data => {
    localStorage.setItem('pt_injections', JSON.stringify(data.injections));
    localStorage.setItem('pt_courses', JSON.stringify(data.courses));
  }, fixture);
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="today"]').click();
  await expect(page.locator('#todayOverview')).toContainText('Пока нет запланированных записей');
  await expect(page.locator('#todayNextEvent')).toContainText('Завтра');
  await expect(page.locator('#todayNextEvent')).toContainText('BPC-157');
  const saved = await page.evaluate(() => ({
    injections: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
    courses: JSON.parse(localStorage.getItem('pt_courses') || '[]')
  }));
  expect(saved).toEqual(fixture);
});



test('today compact plan keeps an overdue pending event visible for action', async ({ page }) => {
  const fixture = await page.evaluate(() => {
    const date = new Date();
    date.setHours(0, 1, 0, 0);
    if (date.getTime() >= Date.now()) date.setTime(Date.now() - 60 * 1000);
    const datetimeISO = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0') + 'T' + String(date.getHours()).padStart(2, '0') + ':' +
      String(date.getMinutes()).padStart(2, '0') + ':00';
    return {
      injections: [{ id: 'overdue-plan-event', peptideId: 'd1', dose: 250, unit: 'мкг', datetimeISO, status: 'pending' }],
      courses: []
    };
  });
  await page.evaluate(data => {
    localStorage.setItem('pt_injections', JSON.stringify(data.injections));
    localStorage.setItem('pt_courses', JSON.stringify(data.courses));
  }, fixture);
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="today"]').click();

  const plan = page.locator('#todayNextEvent');
  await expect(plan).toContainText('BPC-157');
  await expect(plan).toContainText('Просрочено');
  await expect(plan.locator('[data-plan-status="done"]')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pt_injections') || '[]'));
  // Reminder bookkeeping is internal; user-entered injection fields must remain unchanged.
  expect(saved.map(({ remindedAt, ...record }) => record)).toEqual(fixture.injections);
});

test('today compact plan keeps all ten previously saved future course events without duplicates', async ({ page }) => {
  const fixture = await page.evaluate(() => {
    const injections = Array.from({ length: 10 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() + index + 1);
      date.setHours(9, 30, 0, 0);
      const datetimeISO = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0') + 'T09:30:00';
      return { id: 'existing-future-' + index, peptideId: 'd1', dose: 250 + index, unit: 'мкг', datetimeISO, status: 'pending', courseId: 'existing-course' };
    });
    return {
      injections,
      courses: [{ id: 'existing-course', name: 'BPC-157 · расписание · 10 событий', paused: false, schedule: { pattern: 'interval', intervalDays: 1 } }]
    };
  });
  await page.evaluate(data => {
    localStorage.setItem('pt_injections', JSON.stringify(data.injections));
    localStorage.setItem('pt_courses', JSON.stringify(data.courses));
  }, fixture);
  await page.reload();
  await expect(page.locator('#catalogCount')).toContainText('Найдено:', { timeout: 15_000 });
  await page.locator('#nav button[data-screen="today"]').click();

  const plan = page.locator('#todayNextEvent');
  await expect(plan).toContainText('BPC-157');
  await expect(plan.locator('.today-plan-details > summary')).toContainText('Показать весь план');
  await expect(plan.locator('.today-plan-details > summary span')).toHaveText('9');
  await plan.locator('.today-plan-details > summary').click();
  await expect(plan.locator('.today-plan-row')).toHaveCount(9);
  await expect(plan.locator('.today-plan-date-group')).toHaveCount(9);

  const saved = await page.evaluate(() => ({
    injections: JSON.parse(localStorage.getItem('pt_injections') || '[]'),
    courses: JSON.parse(localStorage.getItem('pt_courses') || '[]')
  }));
  expect(saved).toEqual(fixture);
});

test('today dashboard remains within the viewport and quick actions work across device widths', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      screen: document.querySelector('#screen-today').scrollWidth,
      client: document.querySelector('#screen-today').clientWidth
    }));
    expect(dimensions.document, `document overflow at ${width}px`).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(dimensions.screen, `today screen overflow at ${width}px`).toBeLessThanOrEqual(dimensions.client + 1);
    await expect(page.locator('#btnAddToday')).toBeVisible();
    await expect(page.locator('#btnTodayWeight')).toBeVisible();
    await expect(page.locator('#btnTodayDiary')).toHaveCount(0);
    await expect(page.locator('#btnTodayHistory')).toBeVisible();
  }
  await expect(page.locator('#todayNextEvent')).toBeVisible();
  await expect(page.locator('#todayList')).toHaveCount(0);
  await expect(page.locator('#todayTimeline')).toHaveCount(0);
  await expect(page.locator('#todayNextEvent [data-today-diary-open]')).toHaveCount(0);
  await expect(page.locator('#todayDiaryPreview [data-today-diary-open]')).toHaveCount(0);
  await expect(page.locator('#todayWellbeing [data-today-open-diary]')).toHaveCount(0);
  await page.locator('#btnTodayHistory').click();
  await expect(page.locator('#screen-history')).toHaveClass(/active/);
  await expect(page.locator('#courseList')).toBeAttached();
});


test('injection picker displays clean stacked compound labels on mobile', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const results = page.locator('#f-pep-results');
  await expect(results).toBeVisible();
  const first = results.locator('.pep-search-result').first();
  await expect(first.locator('.pep-search-result-copy')).toBeVisible();
  await expect(first.locator('.pep-search-result-name')).toBeVisible();
  await expect(first.locator('.pep-search-result-meta')).toBeVisible();
  await expect(first.locator('.pep-search-result-context')).toBeVisible();
  await expect(first.locator('.pep-search-result-badge')).toHaveCount(0);
  const boxes = await Promise.all([
    first.locator('.pep-search-result-name').boundingBox(),
    first.locator('.pep-search-result-meta').boundingBox(),
    first.locator('.pep-search-result-context').boundingBox()
  ]);
  expect(boxes[1].y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height - 1);
  expect(boxes[2].y).toBeGreaterThanOrEqual(boxes[1].y + boxes[1].height - 1);
});


test('injection picker exposes compact class chips and expandable extra filters', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const chips = page.locator('#f-picker-type-chips');
  await expect(chips.locator('button')).toHaveCount(7);
  const all = chips.locator('[data-value="all"]');
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  const steroid = chips.locator('[data-value="steroid"]');
  await steroid.click();
  await expect(steroid).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#f-picker-count')).toHaveText(/^Найдено: \d+$/);
  const filters = page.locator('#f-picker-advanced-filters');
  await expect(filters).not.toHaveAttribute('open', '');
  await filters.locator('summary').click();
  await expect(page.locator('#f-picker-form')).toBeVisible();
  await expect(page.locator('#f-picker-focus')).toBeVisible();
});


test('injection picker favorites and recent filters return the expected compounds', async ({ page }) => {
  await page.locator('#nav button[data-screen="today"]').click();
  await page.locator('#btnAddToday').click();
  const results = page.locator('#f-pep-results');
  const first = results.locator('.pep-search-result').first();
  const firstName = await first.locator('.pep-search-result-name').textContent();
  const favoriteButton = results.locator('.pep-search-result-item').first().locator('.pep-search-result-favorite');
  await expect(favoriteButton).toHaveAttribute('aria-pressed', 'false');
  await favoriteButton.click();
  await expect(results.locator('.pep-search-result-item').first().locator('.pep-search-result-favorite')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#f-picker-quick-actions [data-filter="favorites"]').click();
  await expect(results.locator('.pep-search-result')).toHaveCount(1);
  await expect(results.locator('.pep-search-result-name')).toHaveText(firstName);
  await page.locator('#f-picker-quick-actions [data-filter="all"]').click();
  const chosen = results.locator('.pep-search-result').first();
  const chosenName = await chosen.locator('.pep-search-result-name').textContent();
  await chosen.locator('input[type="radio"]').check();
  await expect(page.locator('#f-pep-status')).toContainText('Выбрано:');
  await page.locator('#f-picker-quick-actions [data-filter="recent"]').click();
  await expect(results.locator('.pep-search-result')).toHaveCount(1);
  await expect(results.locator('.pep-search-result-name')).toHaveText(chosenName);
});


test('Molecular Intelligence dashboard, advanced filters and scientific profile render', async ({ page }, testInfo) => {
  const isDesktop = testInfo.project.name === 'desktop-chromium';
  const isIphone = testInfo.project.name === 'iphone-safari';
  if (isDesktop) await page.setViewportSize({ width: 1280, height: 800 });
  if (isIphone) await page.setViewportSize({ width: 390, height: 844 });
  const metrics = page.locator('#catalogIntelligenceMetrics .catalog-metric');
  await expect(metrics).toHaveCount(4);
  await expect(page.locator('.catalog-intelligence-hero')).toBeVisible();

  // Capture the real catalogue overview before opening any compound card.
  // Keep the search active so the full-page baseline includes actual result cards.
  await page.locator('#catalogSearch').fill('GHRP');
  const overviewCards = page.locator('.catalog-card');
  const nonGhrpCard = overviewCards.filter({
    has: page.locator('.catalog-open-btn', { hasText: /^Tirzepatide$/ })
  });
  // This known non-result disappearing proves the debounced filter has been applied.
  await expect(nonGhrpCard).toBeHidden({ timeout: 15_000 });
  const ghrp2Card = overviewCards.filter({
    has: page.locator('.catalog-open-btn', { hasText: /^GHRP-2$/ })
  });
  const ghrp6Card = overviewCards.filter({
    has: page.locator('.catalog-open-btn', { hasText: /^GHRP-6$/ })
  });
  await expect(ghrp2Card).toBeVisible();
  await expect(ghrp6Card).toBeVisible();
  expect(await overviewCards.count()).toBeGreaterThanOrEqual(2);
  const overviewFilters = page.locator('#catalogFilterDetails');
  await overviewFilters.evaluate(element => { element.open = true; });
  await expect(page.locator('#catalogCategory')).toBeVisible();
  await expect(page.locator('#catalogEvidenceGrade')).toBeVisible();
  await expect(page.locator('#catalogHumanPk')).toBeVisible();
  await expect(page.locator('#catalogSources')).toBeVisible();
  await expect(page.locator('#catalogProfile')).toBeVisible();
  if (isDesktop) {
    await page.screenshot({ path: testInfo.outputPath('catalog-desktop-overview.png'), fullPage: true });
  } else if (isIphone) {
    await page.screenshot({ path: testInfo.outputPath('catalog-mobile-overview.png'), fullPage: true });
  }
  await page.locator('#catalogSearch').fill('');

  const filters = page.locator('#catalogFilterDetails');
  await filters.evaluate(element => { element.open = true; });
  await page.locator('#catalogEvidenceGrade').selectOption('preclinical');
  await expect(page.locator('#catalogCount')).toContainText('Найдено:');
  await page.locator('#catalogEvidenceGrade').selectOption('all');

  await page.locator('#catalogSearch').fill('Ipamorelin');
  const ipamorelinCard = page.locator('.catalog-card').filter({ has: page.locator('.catalog-open-btn', { hasText: /^Ipamorelin$/ }) });
  await expect(ipamorelinCard).toBeVisible();
  await ipamorelinCard.locator('.catalog-open-btn').click();
  const body = page.locator('#pepCardBody');
  await expect(body.locator('h2')).toHaveText('Ipamorelin');
  const relatedDiagnostic = await page.evaluate(() => {
    const intelligence = window.PT_CATALOG_INTELLIGENCE;
    const byName = name => peptides.find(candidate => candidate && candidate.name === name) || null;
    const byId = id => peptides.find(candidate => candidate && candidate.id === id) || null;
    const related = item => item ? intelligence.related(item, peptides) : [];
    const ipamorelin = byName('Ipamorelin');
    const combo = byId('user_cjc_ipamorelin_combo');
    const cjcNoDac = byName('CJC-1295 (без DAC)');
    const cjcDac = byName('CJC-1295 (с DAC)');
    const relationToCombo = item => {
      const match = related(item).find(candidate => candidate.id === 'user_cjc_ipamorelin_combo');
      return match ? { relation: match.relation, relationType: match.relationType, relationTypes: match.relationTypes } : null;
    };
    const lengths = peptides.map(candidate => related(candidate).length);
    const buckets = { '0': 0, '1': 0, '2': 0, '3-5': 0, '6': 0, '7-10': 0, '11+': 0 };
    lengths.forEach(length => {
      if (length <= 2) buckets[String(length)] += 1;
      else if (length <= 5) buckets['3-5'] += 1;
      else if (length === 6) buckets['6'] += 1;
      else if (length <= 10) buckets['7-10'] += 1;
      else buckets['11+'] += 1;
    });
    const maximum = Math.max(...lengths);
    const maximumItems = peptides.filter(candidate => related(candidate).length === maximum)
      .map(({ id, name }) => ({ id, name }));
    return {
      peptideCount: peptides.length,
      ipamorelin: {
        id: ipamorelin && ipamorelin.id, relatedCount: related(ipamorelin).length,
        combo: relationToCombo(ipamorelin),
        topSix: related(ipamorelin).slice(0, 6).map(({ id, name, relationType, relationTypes }) => ({ id, name, relationType, relationTypes }))
      },
      combo: {
        id: combo && combo.id, name: combo && combo.name, target: combo && combo.target,
        componentIds: combo && combo.componentIds, relatedCount: related(combo).length,
        components: related(combo).filter(candidate => ['d3', 'd4'].includes(candidate.id))
          .map(({ id, name, relation, relationType, relationTypes }) => ({ id, name, relation, relationType, relationTypes }))
      },
      cjcNoDac: cjcNoDac ? { id: cjcNoDac.id, name: cjcNoDac.name, relatedCount: related(cjcNoDac).length, combo: relationToCombo(cjcNoDac) } : null,
      cjcDac: cjcDac ? { id: cjcDac.id, name: cjcDac.name, relatedCount: related(cjcDac).length, combo: relationToCombo(cjcDac) } : null,
      relatedDistribution: { buckets, maximum, maximumItems },
      combinationCount: peptides.filter(candidate => Array.isArray(candidate.componentIds) && candidate.componentIds.length > 0).length
    };
  });
  const p3RuntimeDiagnostic = await page.evaluate(() => {
    const intelligence = window.PT_CATALOG_INTELLIGENCE;
    const allPeptides = peptides.map(p => ({
      id: p.id, name: p.name, target: p.target, mechanism: p.mechanism,
      actionClass: p.actionClass, componentIds: p.componentIds, aliases: p.aliases
    }));
    const normalize = intelligence.normalize;
    const targetGroups = new Map();
    allPeptides.forEach(item => {
      const key = normalize(item.target);
      if (!key) return;
      if (!targetGroups.has(key)) targetGroups.set(key, []);
      targetGroups.get(key).push(item);
    });
    const targetMatches = [...targetGroups.entries()]
      .filter(([, items]) => items.length > 1)
      .map(([normalizedTarget, items]) => ({
        normalizedTarget,
        receptor: items[0].target,
        members: items.map(({ id, name, target, componentIds }) => ({ id, name, target, componentIds: componentIds || [] })),
        pairs: items.flatMap((left, index) => items.slice(index + 1).map(right => ({
          leftId: left.id, leftName: left.name, rightId: right.id, rightName: right.name,
          target: left.target
        })))
      }));
    const targetPairCount = targetMatches.reduce((sum, group) => sum + group.pairs.length, 0);
    const get = name => allPeptides.find(p => p.name === name);
    const byId = id => allPeptides.find(p => p.id === id);
    const ghrp = allPeptides.filter(p => /GHRP/i.test(p.name || ''));
    const ghrh = allPeptides.filter(p => /GHRH/i.test(p.name || ''));
    const glp1 = allPeptides.filter(p => /GLP.?1/i.test((p.name || '') + ' ' + (p.target || '')));
    const glp2 = allPeptides.filter(p => /GLP.?2/i.test((p.name || '') + ' ' + (p.target || '')));
    const fgfr4 = allPeptides.filter(p => /FGFR.?4/i.test((p.target || '') + ' ' + (p.mechanism || '')));
    const infigratinib = get('Infigratinib');
    const combinations = allPeptides.filter(p => Array.isArray(p.componentIds) && p.componentIds.length);
    const regressionResults = [
      ['Erdafitinib', 'KIN-3248'],
      ['Infigratinib', 'Pemigatinib'],
      ['Liraglutide', 'Semaglutide']
    ].map(([sourceName, expectedName]) => {
      const source = peptides.find(p => p.name === sourceName);
      const ranked = source ? intelligence.related(source, peptides) : [];
      const expected = ranked.find(p => p.name === expectedName);
      return {
        sourceName, expectedName, sourceFound: Boolean(source),
        candidateInTopSix: ranked.slice(0, 6).some(p => p.name === expectedName),
        candidateMatchQuality: expected ? expected.matchQuality : null,
        topSix: ranked.slice(0, 6).map(({ id, name, relationType, matchQuality }) =>
          ({ id, name, relationType, matchQuality }))
      };
    });
    const negativeChecks = {
      ghrpVsGhrh: { ghrpTargets: [...new Set(ghrp.map(p => p.target).filter(Boolean))], ghrhTargets: [...new Set(ghrh.map(p => p.target).filter(Boolean))],
        distinctNormalizedTargets: ghrp.every(a => ghrh.every(b => normalize(a.target) !== normalize(b.target))) },
      glp1VsGlp2: { glp1Targets: [...new Set(glp1.map(p => p.target).filter(Boolean))], glp2Targets: [...new Set(glp2.map(p => p.target).filter(Boolean))],
        distinctNormalizedTargets: glp1.every(a => glp2.every(b => normalize(a.target) !== normalize(b.target))) },
      combinations: combinations.map(p => ({ id: p.id, name: p.name, target: p.target, componentIds: p.componentIds,
        componentRelations: intelligence.related(p, peptides).filter(r => p.componentIds.includes(r.id)).map(r => ({ id: r.id, relationType: r.relationType })) })),
      fgfr4VsInfigratinib: infigratinib ? { infigratinibTarget: infigratinib.target,
        fgfr4Targets: [...new Set(fgfr4.map(p => p.target).filter(Boolean))],
        sharesExactTarget: fgfr4.some(p => normalize(p.target) === normalize(infigratinib.target)) } : { infigratinibFound: false }
    };
    return {
      peptideCount: allPeptides.length,
      allPeptides,
      targetPairCount,
      targetMatches,
      negativeChecks,
      regressionResults,
      relatedCounts: allPeptides.map(item => {
        const live = peptides.find(p => p.id === item.id);
        return { id: item.id, name: item.name, relatedCount: intelligence.related(live, peptides).length };
      })
    };
  });
  console.log('[P3_RUNTIME_ALL_PEPTIDES] ' + JSON.stringify(p3RuntimeDiagnostic));
  expect(p3RuntimeDiagnostic.peptideCount).toBe(146);
  for (const regression of p3RuntimeDiagnostic.regressionResults) {
    expect(regression.sourceFound, `missing runtime source: ${regression.sourceName}`).toBe(true);
    expect(regression.candidateInTopSix, `${regression.expectedName} missing from top-6 of ${regression.sourceName}`).toBe(true);
    expect(regression.candidateMatchQuality, `${regression.sourceName} → ${regression.expectedName} must be exact`).toBe(0);
  }
  expect(p3RuntimeDiagnostic.negativeChecks.ghrpVsGhrh.distinctNormalizedTargets).toBe(true);
  expect(p3RuntimeDiagnostic.negativeChecks.glp1VsGlp2.distinctNormalizedTargets).toBe(true);
  expect(p3RuntimeDiagnostic.negativeChecks.combinations.every(combo =>
    combo.componentRelations.every(relation => relation.relationType === 'component')
  )).toBe(true);
  if (p3RuntimeDiagnostic.negativeChecks.fgfr4VsInfigratinib.infigratinibFound !== false) {
    expect(p3RuntimeDiagnostic.negativeChecks.fgfr4VsInfigratinib.sharesExactTarget).toBe(false);
  }
  console.log('[P7_RELATED_DIAGNOSTIC] ' + JSON.stringify(relatedDiagnostic));
  await expect(body.locator('.catalog-profile-panel')).toBeVisible();
  await expect(body.locator('.catalog-related-panel')).toBeVisible();
  const expected = await page.evaluate(() => {
    const item = peptides.find(p => p.name === 'Ipamorelin');
    return PT_CATALOG_INTELLIGENCE.related(item, peptides).length;
  });
  expect(expected).toBeGreaterThanOrEqual(6);
  await expect(body.locator('.catalog-related-count')).toHaveText(`${expected} связей · показано 6`);
  await expect(body.locator('.catalog-related-item')).toHaveCount(6);
  const hiddenCount = expected - 6;
  const mod100 = hiddenCount % 100;
  const mod10 = hiddenCount % 10;
  const hiddenCountWord = mod100 >= 11 && mod100 <= 14 ? 'связей'
    : mod10 === 1 ? 'связь'
      : mod10 >= 2 && mod10 <= 4 ? 'связи' : 'связей';
  const hiddenCountSuffix = hiddenCount === 1 ? 'не показана' : 'не показаны';
  await expect(body.locator('.catalog-related-more')).toHaveText(
    `Ещё ${hiddenCount} ${hiddenCountWord} ${hiddenCountSuffix} на графе`
  );
  const comboComponentRelations = await page.evaluate(() => {
    const combo = peptides.find(p => p.id === 'user_cjc_ipamorelin_combo');
    return PT_CATALOG_INTELLIGENCE.related(combo, peptides)
      .filter(candidate => ['d3', 'd4'].includes(candidate.id))
      .map(candidate => ({ id: candidate.id, relationType: candidate.relationType, relation: candidate.relation }));
  });
  expect(comboComponentRelations).toEqual([
    { id: 'd3', relationType: 'component', relation: 'Содержит компонент' },
    { id: 'd4', relationType: 'component', relation: 'Содержит компонент' }
  ]);
  const ipamorelinComboRelation = await page.evaluate(() => {
    const item = peptides.find(p => p.name === 'Ipamorelin');
    return PT_CATALOG_INTELLIGENCE.related(item, peptides).find(candidate => candidate.id === 'user_cjc_ipamorelin_combo');
  });
  expect(ipamorelinComboRelation).toMatchObject({
    relationType: 'component',
    relation: 'Входит в состав',
    relationTypes: expect.arrayContaining(['component'])
  });
  await expect(body.locator('.catalog-profile-track').first()).toHaveAttribute('role', 'progressbar');
  const graphNode = body.locator('.catalog-network-hit').first();
  await expect(graphNode).toBeVisible();
  const graphEdges = body.locator('.catalog-network-edge');
  await expect(graphEdges.first()).toHaveAttribute('data-relation-type', /^(target|mechanism|class|component)$/);
  const activeTypes = await graphEdges.evaluateAll(edges => [...new Set(
    edges.map(edge => edge.getAttribute('data-relation-type')).filter(Boolean)
  )]);
  const legendItems = body.locator('.catalog-network-legend-item');
  await expect(legendItems).toHaveCount(activeTypes.length);

  for (const type of activeTypes) {
    await expect(body.locator('.catalog-network-legend-swatch[data-relation-type="' + type + '"]')).toBeVisible();
  }

  const knownTypes = ['target', 'mechanism', 'class', 'component'];
  for (const type of knownTypes.filter(type => !activeTypes.includes(type))) {
    await expect(body.locator('.catalog-network-legend-item .catalog-network-legend-swatch[data-relation-type="' + type + '"]')).toHaveCount(0);
  }
  if (activeTypes.includes('component')) {
    const componentLegend = body.locator(
      '.catalog-network-legend-item:has(.catalog-network-legend-swatch[data-relation-type="component"])'
    );
    await expect(componentLegend).toHaveCount(1);
    await expect(componentLegend).toHaveText('Компонент');
  }
  await expect(body.locator('.catalog-related-item').filter({ hasText: 'Входит в состав' })).toHaveCount(1);

  const modalDomDiagnostic = await body.evaluate(element => {
    const chain = [];
    let current = element;
    while (current) {
      chain.unshift(current.tagName.toLowerCase() + (current.id ? '#' + current.id : ''));
      current = current.parentElement;
    }
    const catalogueScreen = document.querySelector('#screen-peptides');
    return {
      chain: chain.join(' > '),
      catalogueScreenExists: Boolean(catalogueScreen),
      catalogueScreenContainsCard: Boolean(catalogueScreen && catalogueScreen.contains(element)),
      modalOpen: document.querySelector('#mPepCard').classList.contains('open')
    };
  });
  console.log('[MI_CARD_DOM_DIAGNOSTIC] ' + JSON.stringify(modalDomDiagnostic));
  expect(modalDomDiagnostic.catalogueScreenExists).toBe(true);
  expect(modalDomDiagnostic.catalogueScreenContainsCard).toBe(false);
  expect(modalDomDiagnostic.modalOpen).toBe(true);

  const computedStyles = await body.evaluate(element => {
    const style = selector => {
      const node = element.querySelector(selector);
      if (!node) return null;
      const css = getComputedStyle(node);
      return {
        fill: css.fill, stroke: css.stroke, strokeWidth: css.strokeWidth,
        strokeDasharray: css.strokeDasharray, color: css.color,
        background: css.backgroundColor, padding: css.padding, border: css.border,
        minHeight: css.minHeight, display: css.display, gap: css.gap,
        width: css.width, maxWidth: css.maxWidth
      };
    };
    return {
      networkNode: style('.catalog-network-node'),
      networkEdge: style('.catalog-network-edge'),
      networkCore: style('.catalog-network-core'),
      relatedCount: style('.catalog-related-count'),
      relatedItem: style('.catalog-related-item'),
      profilePanel: style('.catalog-profile-panel'),
      networkLegend: style('.catalog-network-legend'),
      networkSvg: style('.catalog-network-svg'),
      themeVariables: {
        violet: getComputedStyle(document.querySelector('#mPepCard')).getPropertyValue('--catalog-violet').trim(),
        cyan: getComputedStyle(document.querySelector('#mPepCard')).getPropertyValue('--catalog-cyan').trim(),
        blue: getComputedStyle(document.querySelector('#mPepCard')).getPropertyValue('--catalog-blue').trim()
      }
    };
  });
  console.log('[MI_CARD_COMPUTED_STYLE] ' + JSON.stringify(computedStyles));
  expect(computedStyles.themeVariables).toEqual({ violet: '#8b5cf6', cyan: '#37d6d0', blue: '#5b8cff' });
  expect(computedStyles.networkNode.fill).toBe('rgb(34, 33, 59)');
  expect(computedStyles.networkNode.stroke).toBe('rgb(55, 214, 208)');
  expect(computedStyles.networkNode.strokeWidth).toBe('1.5px');
  expect(computedStyles.networkEdge.stroke).not.toBe('none');
  expect(parseFloat(computedStyles.networkEdge.strokeWidth)).toBeGreaterThan(0);
  expect(computedStyles.networkCore.fill).toBe('rgb(48, 33, 76)');
  expect(computedStyles.networkCore.stroke).toBe('rgb(139, 92, 246)');
  expect(computedStyles.relatedCount.color).toBe('rgb(55, 214, 208)');
  expect(computedStyles.relatedCount.padding).toBe('5px 8px');
  expect(computedStyles.relatedItem.background).not.toBe('rgba(0, 0, 0, 0)');
  expect(computedStyles.relatedItem.border).not.toBe('0px none rgb(0, 0, 0)');
  expect(computedStyles.relatedItem.minHeight).toBe('43px');
  expect(computedStyles.profilePanel.padding).toBe('14px');
  expect(computedStyles.profilePanel.border).not.toBe('0px none rgb(0, 0, 0)');
  expect(computedStyles.profilePanel.background).not.toBe('rgba(0, 0, 0, 0)');
  expect(computedStyles.networkLegend.display).toBe('flex');
  expect(computedStyles.networkLegend.gap).toBe('8px 14px');
  expect(computedStyles.networkSvg.maxWidth).toBe(isDesktop ? '180px' : '160px');
  expect(parseFloat(computedStyles.networkSvg.width)).toBeGreaterThan(0);

  const emptyGraphStyle = await body.evaluate(element => {
    const panel = document.createElement('section');
    panel.className = 'catalog-related-panel';
    panel.innerHTML = '<div class="catalog-panel-heading"><h3>Связанные молекулы</h3></div><p class="muted small">В текущих структурированных данных нет подтверждённых связей для визуализации.</p>';
    element.appendChild(panel);
    const css = getComputedStyle(panel);
    const paragraph = getComputedStyle(panel.querySelector('.muted'));
    const styles = { padding: css.padding, border: css.border, background: css.backgroundColor, paragraphMargin: paragraph.margin };
    panel.remove();
    return styles;
  });
  console.log('[MI_EMPTY_GRAPH_COMPUTED_STYLE] ' + JSON.stringify(emptyGraphStyle));
  expect(emptyGraphStyle.padding).toBe('14px');
  expect(emptyGraphStyle.border).not.toBe('0px none rgb(0, 0, 0)');
  expect(emptyGraphStyle.background).not.toBe('rgba(0, 0, 0, 0)');
  expect(emptyGraphStyle.paragraphMargin).toBe('10px 0px 0px');

  await body.locator('.catalog-related-panel').evaluate(panel => {
    const sheet = panel.closest('.sheet');
    const panelTop = panel.getBoundingClientRect().top - sheet.getBoundingClientRect().top + sheet.scrollTop;
    sheet.scrollTop = Math.max(0, panelTop - 8);
  });
  await expect(body.locator('.catalog-related-count')).toBeInViewport();
  await body.locator('.catalog-related-panel').scrollIntoViewIfNeeded();
  if (isDesktop) await page.screenshot({ path: testInfo.outputPath('catalog-desktop-ipamorelin.png') });
  else if (isIphone) await page.screenshot({ path: testInfo.outputPath('catalog-mobile-ipamorelin.png') });
  await graphNode.click();
  await expect(body.locator('h2')).not.toHaveText('Ipamorelin');
  await page.locator('#mPepCard button[data-close]').click();
  await expect(page.locator('#mPepCard')).toBeHidden();

  await page.locator('#catalogSearch').fill('CJC-1295 + Ipamorelin');
  const comboCard = page.locator('.catalog-card').filter({
    has: page.locator('.catalog-open-btn', { hasText: /^CJC-1295 \+ Ipamorelin$/ })
  });
  await expect(comboCard).toBeVisible();
  await comboCard.locator('.catalog-open-btn').click();
  await expect(body.locator('h2')).toHaveText('CJC-1295 + Ipamorelin');
  await expect(body.locator('.catalog-related-panel')).toBeVisible();
  for (const componentName of ['CJC-1295 (без DAC)', 'Ipamorelin']) {
    const componentRow = body.locator('.catalog-related-item').filter({ hasText: componentName });
    await expect(componentRow).toHaveCount(1);
    await expect(componentRow).toContainText('Содержит компонент');
  }
  const comboExpected = await page.evaluate(() => {
    const combo = peptides.find(candidate => candidate.id === 'user_cjc_ipamorelin_combo');
    return PT_CATALOG_INTELLIGENCE.related(combo, peptides).length;
  });
  await expect(body.locator('.catalog-related-count')).toContainText(String(comboExpected));
  await body.locator('.catalog-related-panel').scrollIntoViewIfNeeded();
  if (isDesktop) {
    await page.screenshot({ path: testInfo.outputPath('catalog-desktop-cjc-ipamorelin.png') });
    await page.locator('#mPepCard button[data-close]').click();
    await expect(page.locator('#mPepCard')).toBeHidden();
    await page.locator('#catalogSearch').fill('Liraglutide');
    const liraglutideCard = page.locator('.catalog-card').filter({
      has: page.locator('.catalog-open-btn', { hasText: /^Liraglutide$/ })
    });
    await expect(liraglutideCard).toBeVisible();
    await liraglutideCard.locator('.catalog-open-btn').click();
    await expect(body.locator('h2')).toHaveText('Liraglutide');
    await expect(body.locator('.catalog-related-panel')).toBeVisible();
    await body.locator('.catalog-related-panel').scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath('catalog-desktop-liraglutide-baseline.png') });
  } else if (isIphone) {
    await page.screenshot({ path: testInfo.outputPath('catalog-mobile-cjc-ipamorelin.png') });
  }
});

test('Safari graph hit-area edge opens the exact related molecule', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-safari', 'SVG edge hit-area regression is targeted at WebKit Safari.');
  await page.locator('#catalogSearch').fill('Ipamorelin');
  const ipamorelinCard = page.locator('.catalog-card').filter({
    has: page.locator('.catalog-open-btn', { hasText: /^Ipamorelin$/ })
  });
  await expect(ipamorelinCard).toBeVisible();
  await ipamorelinCard.locator('.catalog-open-btn').click();

  const dialog = page.locator('#mPepCard');
  await expect(dialog.locator('#pepCardBody h2')).toHaveText('Ipamorelin');
  const hitArea = dialog.locator('.catalog-network-hit[data-related-id="user_cjc_ipamorelin_combo"] .catalog-network-hit-area');
  await expect(hitArea).toHaveCount(1);

  const bounds = await hitArea.boundingBox();
  expect(bounds).not.toBeNull();
  const scale = bounds.width / 52.4;
  const clickPosition = {
    x: bounds.width / 2 + 24 * scale,
    y: bounds.height / 2
  };
  const clickPoint = {
    x: bounds.x + clickPosition.x,
    y: bounds.y + clickPosition.y
  };

  await hitArea.click({ position: clickPosition });

  await expect(dialog.locator('#pepCardBody h2')).toHaveText('CJC-1295 + Ipamorelin');
});


// 2D structure coverage is deterministic: PubChem image responses are mocked;
// assertions validate the configured CID URL and the image error fallback.
async function openCatalogueCard(page, query, exactName) {
  await page.locator('#catalogSearch').fill(query);
  const escapedName = exactName.replaceAll('(', '\\(').replaceAll(')', '\\)');
  const exactNamePattern = new RegExp('^\\s*' + escapedName + '\\s*$');
  const opener = page.locator('.catalog-open-btn').filter({ hasText: exactNamePattern }).first();
  await expect(opener).toBeVisible();
  await opener.click();
  await expect(page.locator('#mPepCard')).toBeVisible();
  await expect(page.locator('#pepCardBody h2')).toHaveText(exactName);
}

test.describe('2D structure', () => {
  test('BPC-157 renders verified PubChem 2D image and handles image error', async ({ page }, testInfo) => {
    await page.route('https://pubchem.ncbi.nlm.nih.gov/**', route => route.abort());
    await page.route('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/9941957/PNG**', route => route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140" viewBox="0 0 240 140"><rect width="240" height="140" rx="12" fill="#fff" stroke="#9ca3af"/><text x="120" y="62" text-anchor="middle" fill="#111827" font-size="18" font-family="sans-serif" font-weight="700">MOCK IMAGE</text><text x="120" y="88" text-anchor="middle" fill="#4b5563" font-size="11" font-family="sans-serif">NOT A MOLECULAR STRUCTURE</text></svg>'
    }));
    await openCatalogueCard(page, 'BPC-157', 'BPC-157');
    const panel = page.locator('#pepCardBody .catalog-2d');
    await expect(panel).toBeVisible();
    const image = panel.locator('img');
    await expect(image).toHaveAttribute('src', /pubchem\.ncbi\.nlm\.nih\.gov\/rest\/pug\/compound\/cid\/9941957/);
    await expect(image).toHaveAttribute('loading', 'lazy');
    await expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect(image).toHaveAttribute('alt', '2D-структура: BPC-157');
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
    await expect(panel.locator('.catalog-2d-note')).toContainText('PubChem');
    await expect(panel.locator('.catalog-2d-note')).toContainText('Не отражает');
    if (testInfo.project.name === 'desktop-chromium') {
      await page.screenshot({ path: testInfo.outputPath('catalog-bpc-157-2d-desktop.png') });
    } else if (testInfo.project.name === 'iphone-safari') {
      await page.screenshot({ path: testInfo.outputPath('catalog-bpc-157-2d-mobile.png') });
    }
    await image.dispatchEvent('error');
    await expect(panel.locator('.catalog-2d-empty')).toHaveText('Структура временно недоступна');
  });

  test('non-peptide Testosterone has no 2D structure section', async ({ page }, testInfo) => {
    await openCatalogueCard(page, 'Testosterone Enanthate', 'Testosterone Enanthate');
    await expect(page.locator('#pepCardBody .catalog-2d')).toHaveCount(0);
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toHaveCount(0);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.locator('#pepCardBody h2').scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath('catalog-testosterone-no-2d-desktop.png') });
    }
  });

  test('Deltaran identity conflict uses the no-structure fallback', async ({ page }, testInfo) => {
    await openCatalogueCard(page, 'Deltaran', 'Deltaran');
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toContainText('Структура не указана');
    await expect(page.locator('#pepCardBody .catalog-2d img')).toHaveCount(0);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.locator('#pepCardBody .catalog-2d-fallback').scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath('catalog-deltaran-no-2d-desktop.png') });
    }
  });

  test('CJC-1295 without DAC candidate is not rendered', async ({ page }, testInfo) => {
    await openCatalogueCard(page, 'CJC-1295 (без DAC)', 'CJC-1295 (без DAC)');
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toContainText('Структура не указана');
    await expect(page.locator('#pepCardBody .catalog-2d img')).toHaveCount(0);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.locator('#pepCardBody .catalog-2d-fallback').scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath('catalog-cjc-1295-without-dac-no-2d-desktop.png') });
    }
  });

  test('CJC-1295 with DAC renders only the verified CID 91971820', async ({ page }, testInfo) => {
    await page.route('https://pubchem.ncbi.nlm.nih.gov/**', route => route.abort());
    await openCatalogueCard(page, 'CJC-1295 (с DAC)', 'CJC-1295 (с DAC)');
    const panel = page.locator('#pepCardBody .catalog-2d');
    await expect(panel).toBeVisible();
    const image = panel.locator('img');
    await expect(image).toHaveAttribute('src', /pubchem\.ncbi\.nlm\.nih\.gov\/rest\/pug\/compound\/cid\/91971820/);
    if (testInfo.project.name === 'desktop-chromium') {
      await image.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath('catalog-cjc-1295-with-dac-2d-desktop.png') });
    }
  });

  test('Retatrutide without CID uses the no-structure fallback', async ({ page }) => {
    await openCatalogueCard(page, 'Retatrutide', 'Retatrutide');
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toContainText('Структура не указана');
    await expect(page.locator('#pepCardBody .catalog-2d img')).toHaveCount(0);
  });
});
);
  const opener = page.locator('.catalog-open-btn').filter({ hasText: exactNamePattern }).first();
  await expect(opener).toBeVisible();
  await opener.click();
  await expect(page.locator('#mPepCard')).toBeVisible();
  await expect(page.locator('#pepCardBody h2')).toHaveText(exactName);
}

test.describe('2D structure', () => {
  test('BPC-157 renders verified PubChem 2D image and handles image error', async ({ page }, testInfo) => {
    await page.route('https://pubchem.ncbi.nlm.nih.gov/**', route => route.abort());
    await page.route('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/9941957/PNG**', route => route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l0sAAAAASUVORK5CYII=', 'base64')
    }));
    await openCatalogueCard(page, 'BPC-157', 'BPC-157');
    const panel = page.locator('#pepCardBody .catalog-2d');
    await expect(panel).toBeVisible();
    const image = panel.locator('img');
    await expect(image).toHaveAttribute('src', /pubchem\.ncbi\.nlm\.nih\.gov\/rest\/pug\/compound\/cid\/9941957/);
    await expect(image).toHaveAttribute('loading', 'lazy');
    await expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect(image).toHaveAttribute('alt', '2D-структура: BPC-157');
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
    await expect(panel.locator('.catalog-2d-note')).toContainText('PubChem');
    await expect(panel.locator('.catalog-2d-note')).toContainText('Не отражает');
    if (testInfo.project.name === 'desktop-chromium') {
      await page.screenshot({ path: testInfo.outputPath('catalog-bpc-157-2d-desktop.png'), fullPage: true });
    } else if (testInfo.project.name === 'iphone-safari') {
      await page.screenshot({ path: testInfo.outputPath('catalog-bpc-157-2d-mobile.png'), fullPage: true });
    }
    await image.dispatchEvent('error');
    await expect(panel.locator('.catalog-2d-empty')).toHaveText('Структура временно недоступна');
  });

  test('non-peptide Testosterone has no 2D structure section', async ({ page }, testInfo) => {
    await openCatalogueCard(page, 'Testosterone Enanthate', 'Testosterone Enanthate');
    await expect(page.locator('#pepCardBody .catalog-2d')).toHaveCount(0);
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toHaveCount(0);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.screenshot({ path: testInfo.outputPath('catalog-testosterone-no-2d-desktop.png'), fullPage: true });
    }
  });

  test('Deltaran identity conflict uses the no-structure fallback', async ({ page }, testInfo) => {
    await openCatalogueCard(page, 'Deltaran', 'Deltaran');
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toContainText('Структура не указана');
    await expect(page.locator('#pepCardBody .catalog-2d img')).toHaveCount(0);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.screenshot({ path: testInfo.outputPath('catalog-deltaran-no-2d-desktop.png'), fullPage: true });
    }
  });

  test('CJC-1295 without DAC candidate is not rendered', async ({ page }, testInfo) => {
    await openCatalogueCard(page, 'CJC-1295 (без DAC)', 'CJC-1295 (без DAC)');
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toContainText('Структура не указана');
    await expect(page.locator('#pepCardBody .catalog-2d img')).toHaveCount(0);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.screenshot({ path: testInfo.outputPath('catalog-cjc-1295-without-dac-no-2d-desktop.png'), fullPage: true });
    }
  });

  test('CJC-1295 with DAC renders only the verified CID 91971820', async ({ page }, testInfo) => {
    await page.route('https://pubchem.ncbi.nlm.nih.gov/**', route => route.abort());
    await openCatalogueCard(page, 'CJC-1295 (с DAC)', 'CJC-1295 (с DAC)');
    const panel = page.locator('#pepCardBody .catalog-2d');
    await expect(panel).toBeVisible();
    await expect(panel.locator('img')).toHaveAttribute('src', /pubchem\.ncbi\.nlm\.nih\.gov\/rest\/pug\/compound\/cid\/91971820/);
    if (testInfo.project.name === 'desktop-chromium') {
      await page.screenshot({ path: testInfo.outputPath('catalog-cjc-1295-with-dac-2d-desktop.png'), fullPage: true });
    }
  });

  test('Retatrutide without CID uses the no-structure fallback', async ({ page }) => {
    await openCatalogueCard(page, 'Retatrutide', 'Retatrutide');
    await expect(page.locator('#pepCardBody .catalog-2d-fallback')).toContainText('Структура не указана');
    await expect(page.locator('#pepCardBody .catalog-2d img')).toHaveCount(0);
  });
});
