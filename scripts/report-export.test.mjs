import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/report-export.js', import.meta.url), 'utf8');
const sandbox = { globalThis: {}, Intl, Date, Map, Number, String, Array };
vm.runInNewContext(source, sandbox);
const report = sandbox.globalThis.PTReport;

test('report summary counts completed, overdue, skipped and future records', () => {
  const now = new Date('2026-11-29T12:00:00Z').getTime();
  const result = report.summarize({
    peptides: [{ id: 'a', name: 'Compound A' }],
    injections: [
      { peptideId: 'a', status: 'done', datetimeISO: '2026-11-28T10:00:00Z', effects: ['headache'], site: 'arm' },
      { peptideId: 'a', status: 'pending', datetimeISO: '2026-11-27T10:00:00Z' },
      { peptideId: 'a', status: 'skipped', datetimeISO: '2026-11-26T10:00:00Z' },
      { peptideId: 'a', status: 'pending', datetimeISO: '2026-11-30T10:00:00Z' }
    ],
    diary: [{ date: '2026-11-28', weight: 70, sleep: 8 }]
  }, now);
  assert.equal(result.done, 1);
  assert.equal(result.missed, 2);
  assert.equal(result.pending, 1);
  assert.equal(result.adherence, 33);
  assert.equal(JSON.stringify(Array.from(result.byCompound)), JSON.stringify([['Compound A', 1]]));
  assert.equal(JSON.stringify(Array.from(result.effects)), JSON.stringify([['headache', 1]]));
  assert.equal(result.averageWeight, 70);
  assert.equal(result.averageSleep, 8);
});

test('PDF print document contains real journal rows and escapes user content', () => {
  const html = report.buildReportHtml({
    peptides: [{ id: 'a', name: '<script>compound</script>' }],
    injections: [{ peptideId: 'a', status: 'done', datetimeISO: '2026-11-28T10:00:00Z', dose: 5, unit: 'mg', note: '<img src=x>' }],
    diary: []
  }, new Date('2026-11-29T12:00:00Z').getTime());
  assert.match(html, /Peptide Tracker — персональный отчёт/);
  assert.match(html, /&lt;script&gt;compound&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /Журнал инъекций — все записи/);
  assert.match(html, /5 mg/);
});


function createReportTestEnvironment(options = {}) {
  const calls = { open: 0, createElement: 0, alert: [], toast: [], print: 0, writtenHtml: '' };
  const button = { textContent: '🖨 Печать / сохранить отчёт в PDF', onclick: null };
  const printDocument = {
    open() {},
    write(html) { calls.writtenHtml = html; },
    close() {}
  };
  const printWindow = {
    document: printDocument,
    focus() {},
    print() { calls.print += 1; }
  };
  const root = {
    Telegram: options.telegram ? {
      WebApp: Object.assign({}, options.telegram, {
        showAlert: typeof options.telegram.showAlert === 'function'
          ? function (message) { calls.alert.push(message); }
          : options.telegram.showAlert
      })
    } : undefined,
    document: {
      getElementById(id) {
        if (id === 'btnPrintReport') return button;
        if (id === 'weightCanvas') return null;
        return null;
      },
      createElement() {
        calls.createElement += 1;
        throw new Error('iframe must not be created in this test');
      },
      body: { appendChild() {} }
    },
    open() {
      calls.open += 1;
      return printWindow;
    },
    setTimeout(callback) { callback(); }
  };
  const context = {
    window: root,
    globalThis: root,
    Intl,
    Date,
    Map,
    Number,
    String,
    Array,
    renderStats() {},
    peptides: [],
    injections: [],
    diary: [],
    toast(message) { calls.toast.push(message); }
  };
  vm.runInNewContext(source, context);
  return { button, calls };
}

test('Telegram Mini App shows a notice instead of opening a blank print window even when initData is empty', () => {
  const { button, calls } = createReportTestEnvironment({
    telegram: { platform: 'ios', initData: '', showAlert() {} }
  });
  assert.equal(button.textContent, 'PDF-отчёт (скоро)');
  button.onclick();
  assert.equal(calls.alert.length, 1);
  assert.match(calls.alert[0], /Отправка PDF-отчёта временно недоступна/);
  assert.equal(calls.open, 0);
  assert.equal(calls.createElement, 0);
});

test('Telegram Mini App falls back to toast when showAlert is unavailable', () => {
  const { button, calls } = createReportTestEnvironment({
    telegram: { platform: 'android', initData: '', showAlert: undefined }
  });
  button.onclick();
  assert.equal(calls.toast.length, 1);
  assert.match(calls.toast[0], /Функция находится в разработке/);
  assert.equal(calls.open, 0);
  assert.equal(calls.createElement, 0);
});

test('ordinary browser keeps the existing print flow and original button label', () => {
  const { button, calls } = createReportTestEnvironment({
    telegram: { platform: 'unknown', initData: '' }
  });
  assert.equal(button.textContent, '🖨 Печать / сохранить отчёт в PDF');
  button.onclick();
  assert.equal(calls.open, 1);
  assert.equal(calls.createElement, 0);
  assert.equal(calls.print, 1);
  assert.match(calls.writtenHtml, /Peptide Tracker — персональный отчёт/);
});
