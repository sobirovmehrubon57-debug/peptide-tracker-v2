import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');

test('pen calculator and stock summary live in the supplies screen, not the catalogue', () => {
  const catalogStart = html.indexOf('id="screen-peptides"');
  const suppliesStart = html.indexOf('id="screen-vials"');
  const calculatorStart = html.indexOf('id="stockCalculator"');
  const calculatorEnd = html.indexOf('</details>', calculatorStart);
  assert.ok(catalogStart >= 0 && suppliesStart > catalogStart);
  assert.ok(calculatorStart > suppliesStart);
  assert.ok(calculatorEnd > calculatorStart);
  assert.ok(calculatorStart < html.indexOf('id="vialList"'));
  assert.equal((html.match(/id="stockCalculator"/g) || []).length, 1);
  assert.equal((html.match(/id="stock-calc-form"/g) || []).length, 1);
});

test('historical entry controls have narrow-screen stacked layout rules', () => {
  assert.match(css, /\.history-entry-time-row\s*\{[^}]*display:grid/s);
  assert.match(css, /#f-history-range-fields>\.row\s*\{[^}]*display:grid/s);
  assert.match(css, /\.history-template-save \.row\s*\{[^}]*display:grid/s);
  assert.match(css, /@media\s*\(max-width:\s*520px\)[\s\S]*?\.history-entry-time-row[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /#f-history-template-apply\s*\{[^}]*width:100%/);
});

test('stock calculator form keeps its existing field IDs and data model hooks', () => {
  for (const id of ['calc-total-mg','calc-total-ml','calc-total-units','calc-max-single','calc-target-dose-mg','calc-remaining-ml','calc-syringe-type','calc-save-pen','calc-reset']) {
    assert.equal((html.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id + ' must remain unique');
  }
});


test('standalone browser exposes the in-form save button and never waits on Telegram CloudStorage', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /const TG = telegramWebApp/);
  assert.match(app, /if \(isTG && TG\.MainButton\)/);
  assert.match(app, /\$\('#f-save'\)\.hidden = false/);
  assert.match(app, /const CS = isTG && TG && TG\.CloudStorage/);
  assert.match(app, /const initialTelegramRestore = isTG && !LocalStateStorage\.hasStoredInjectionState\(localStorage\)/);
  assert.match(app, /classList\.toggle\('standalone-browser', !isTG\)/);
  assert.match(css, /html\.standalone-browser #mInj \.sheet>\.btn-row:last-child\{position:sticky/);
});

test('unified visual system loads after the base stylesheet and covers every app screen', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  const baseLink = html.indexOf('./css/app.css');
  const visualLink = html.indexOf('./css/design-system.css');
  assert.ok(baseLink >= 0 && visualLink > baseLink, 'design system must load after the existing styles');
  for (const screen of ['today','history','peptides','chart','vials','stats','admin','settings']) {
    assert.ok(visual.includes('#screen-' + screen), 'visual system must include ' + screen);
  }
  assert.ok(visual.includes('--pt-radius-card'));
  assert.ok(visual.includes('nav button.active'));
  assert.ok(visual.includes('prefers-reduced-motion'));
});

test('unified visual system keeps keyboard focus and compact mobile navigation visible', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  assert.ok(visual.includes(':focus-visible'));
  assert.ok(visual.includes('env(safe-area-inset-bottom)'));
  assert.ok(visual.includes('@media (max-width: 430px)'));
});


test('danger actions retain readable text and syringe model buttons avoid theme-transition artifacts', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  assert.match(visual, /\.btn-danger\s*\{[^}]*color:\s*var\(--text\)/s);
  assert.match(visual, /#sv-model-seg button\s*\{[^}]*transition:\s*none/s);
});


test('Today and My Journal have dedicated responsive visual hierarchy', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  for (const selector of [
    '#screen-today .today-overview',
    '#screen-today .today-next-card',
    '#screen-today .today-quick-actions',
    '#screen-history .my-injection-tabs',
    '#screen-history #histRange',
    '#screen-history #histList > .card'
  ]) {
    assert.ok(visual.includes(selector), 'missing screen-specific design rule: ' + selector);
  }
  assert.match(visual, /@media \(max-width: 350px\)/);
});


test('catalogue list and expanded evidence cards have dedicated responsive design rules', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  for (const selector of [
    '#screen-peptides #catalogSearch',
    '#screen-peptides .catalog-card',
    '#screen-peptides .catalog-research-summary',
    '#mPepCard .catalog-quick-summary',
    '#mPepCard .pk-panel',
    '#mPepCard .catalog-education-panel',
    '#mPepCard .catalog-effect-row'
  ]) {
    assert.ok(visual.includes(selector), 'missing catalogue design rule: ' + selector);
  }
  assert.match(visual, /@media \(max-width: 520px\)/);
  assert.match(visual, /@media \(max-width: 360px\)/);
});


test('charts, inventory and statistics have dedicated responsive visual rules', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  for (const selector of [
    '#screen-chart .journal-timeline-card',
    '#screen-chart .chart-plot-card',
    '#screen-vials .syringe-visual-card',
    '#screen-vials .calc-dose-panel',
    '#screen-vials #vialList > .card',
    '#screen-stats #reportPeriodCard',
    '#screen-stats #heat',
    '#screen-stats #fxStats > .card'
  ]) {
    assert.ok(visual.includes(selector), 'missing chart/stock/stats design rule: ' + selector);
  }
  assert.match(visual, /@media \(max-width: 520px\)/);
  assert.match(visual, /@media \(max-width: 360px\)/);
});


test('settings, owner analytics and shared modal surfaces have dedicated design rules', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  for (const selector of [
    '#screen-settings #setReminders',
    '#screen-settings #backupSection',
    '#screen-settings .sync-diagnostics',
    '#screen-admin .admin-metrics',
    '#screen-admin .admin-cloudflare-metrics',
    '.modal .sheet',
    '.modal .sheet .btn-row',
    '#mWipe .sheet',
    '#lockPad button'
  ]) {
    assert.ok(visual.includes(selector), 'missing settings/admin/modal design rule: ' + selector);
  }
  assert.match(visual, /@media \(max-width: 520px\)/);
  assert.match(visual, /@media \(min-width: 760px\)/);
});


test('reminder toggle retains a minimum accessible touch target', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  assert.match(visual, /#screen-settings #setReminders\s*\{[^}]*width:\s*56px !important/s);
  assert.match(visual, /#screen-settings #setReminders\s*\{[^}]*min-height:\s*48px !important/s);
});

test('settings, admin and modal controls expose visible keyboard focus', () => {
 const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
 assert.match(visual, /#screen-settings button:focus-visible/);
 assert.match(visual, /#screen-admin button:focus-visible/);
 assert.match(visual, /\.modal \.sheet summary:focus-visible/);
});


test('catalogue research tags meet contrast and quick actions meet 44px touch targets', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  assert.match(visual, /#screen-peptides \.catalog-research-tag\s*\{[^}]*color:\s*var\(--text\)/s);
  assert.match(visual, /#screen-peptides \.catalog-card-actions button\.catalog-fav-btn[\s\S]*?min-height:\s*44px/s);
  assert.match(visual, /#screen-peptides \.catalog-card-actions button\.catalog-compare-btn[\s\S]*?min-height:\s*44px/s);
});


test('long stock dialog keeps the final expiry field clear of its action footer', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  assert.match(visual, /#mVial \.sheet \.btn-row\s*\{[^}]*position:\s*static/s);
  assert.match(visual, /#mVial \.sheet\s*\{[^}]*overflow-y:\s*auto/s);
});

test('catalogue research grade stays below its heading on narrow screens', () => {
  const visual = readFileSync(new URL('../css/design-system.css', import.meta.url), 'utf8');
  const mobileFix = visual.slice(visual.lastIndexOf('/* Keep research evidence labels below their heading'));
  assert.match(mobileFix, /@media \(max-width: 520px\)/);
  assert.match(mobileFix, /#screen-peptides \.catalog-research-summary\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(mobileFix, /#screen-peptides \.catalog-research-grade\s*\{[^}]*grid-column:\s*1 \/ -1/s);
  assert.match(mobileFix, /#screen-peptides \.catalog-research-grade\s*\{[^}]*max-width:\s*100%/s);
  assert.match(mobileFix, /#screen-peptides \.catalog-research-grade b\s*\{[^}]*overflow-wrap:\s*anywhere/s);
});


test('injection picker rows keep the name and metadata in separate responsive lines', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /pep-search-result-name/);
  assert.match(app, /pep-search-result-meta/);
  assert.match(app, /pep-search-result-context/);
  assert.doesNotMatch(app, /pep-search-result-badge/);
  assert.match(css, /\.pep-search-result-copy\s*\{[^}]*display:flex/s);
  assert.match(css, /\.pep-search-result-copy\s*\{[^}]*flex-direction:column/s);
  assert.match(css, /\.pep-search-result-copy strong,[\s\S]*?overflow-wrap:anywhere/);
  assert.match(css, /grid-template-columns:22px minmax\(0,1fr\)/);
  assert.equal((css.match(/\.pep-search-result-copy\s*\{/g) || []).length, 1, 'picker text must have one authoritative layout rule');
  assert.match(css, /@media\(max-width:350px\)/);
});


test('injection picker uses compact class chips and collapsible secondary filters', () => {
  assert.match(html, /id="f-picker-type-chips"/);
  assert.match(html, /id="f-picker-advanced-filters"/);
  assert.match(html, /id="f-picker-filter-summary"/);
  assert.match(html, /id="f-picker-count"/);
  assert.match(html, /id="f-picker-type" hidden/);
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /PICKER_TYPE_SHORT_LABELS/);
  assert.match(app, /aria-pressed/);
  assert.match(app, /Найдено:/);
  assert.match(css, /\.inj-picker-class-chips\s*\{[^}]*overflow-x:auto/s);
  assert.match(css, /\.inj-picker-filter-details\s*\{/);
  assert.match(css, /\.inj-picker-results-heading\s*\{/);
});


test('injection picker has separate all, favorites and recently-selected quick filters', () => {
  assert.match(html, /id="f-picker-quick-actions"/);
  for (const filter of ['all','favorites','recent']) {
    assert.match(html, new RegExp('data-filter="' + filter + '"'));
  }
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const ux = readFileSync(new URL('../js/catalog-enhancements.js', import.meta.url), 'utf8');
  assert.match(app, /CatalogUX\.addInjectionRecent/);
  assert.match(app, /CatalogUX\.getInjectionRecent/);
  assert.match(ux, /pt_injection_picker_recent_v1/);
  assert.match(css, /\.inj-picker-quick-actions\s*\{[^}]*overflow-x:auto/s);
  assert.match(css, /\.inj-picker-quick-action\.active/);
});


test('injection picker exposes an independent accessible favorite control on each result', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(app, /pep-search-result-favorite/);
  assert.match(app, /CatalogUX\.toggleFavorite\(p\.id/);
  assert.match(app, /event\.stopPropagation\(\)/);
  assert.match(css, /\.pep-search-result-item\s*\{[^}]*grid-template-columns:minmax\(0,1fr\) 44px/s);
  assert.match(css, /\.pep-search-result-favorite\s*\{[^}]*min-height:44px/s);
});
