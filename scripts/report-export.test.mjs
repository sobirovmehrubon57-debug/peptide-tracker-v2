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
  const calls = {
    alert: [], toast: [], openModal: 0, closeModal: 0, fetch: 0,
    fetchUrl: "", fetchOptions: null, downloaded: false, downloadName: "",
    blobType: "", prepared: null, generated: 0
  };
  const button = { textContent: "Сформировать PDF-отчёт", onclick: null, disabled: false };
  const confirmButton = { textContent: "", onclick: null, disabled: false };
  const reportFrom = { value: "2026-11-01" };
  const reportTo = { value: "2026-11-30" };
  const reportError = { textContent: "", classList: { toggle() {} } };
  const previewSummary = { textContent: "" };
  const previewOther = { innerHTML: "" };
  const previewStatus = { textContent: "" };
  const reportModal = {
    classList: { add() {}, remove() {} },
    setAttribute() {}
  };
  const report = {
    period: { from: "2026-11-01", to: "2026-11-30", timezone: "Europe/Moscow" },
    days: [{ date: "2026-11-02" }],
    injections: [{ id: "i1" }],
    diary: [{ date: "2026-11-02" }],
    effects: [{ name: "Другое: тестовая формулировка", count: 1 }],
    customEffects: [{ name: "Другое: тестовая формулировка", count: 1 }]
  };
  const module = {
    prepareDoctorReportData(input, opts) {
      calls.prepared = { input, options: opts };
      return report;
    },
    async generateDoctorReportPdf(input, opts) {
      calls.generated += 1;
      return { bytes: new Uint8Array([37, 80, 68, 70, 45, 49]), report };
    }
  };
  const anchor = {
    style: {},
    click() { calls.downloaded = true; },
    remove() {}
  };
  const root = {
    Telegram: options.telegram ? {
      WebApp: Object.assign({}, options.telegram, {
        showAlert: typeof options.telegram.showAlert === "function"
          ? function (message) { calls.alert.push(message); }
          : options.telegram.showAlert
      })
    } : undefined,
    PTReportPdfPromise: Promise.resolve(module),
    PT_RUNTIME_CONFIG: { apiOrigin: Object.prototype.hasOwnProperty.call(options, "apiOrigin") ? options.apiOrigin : "https://peptide-tracker-api.sobirovmehrubon57.workers.dev" },
    URL: {
      createObjectURL(blob) { calls.blobType = blob.type; return "blob:report"; },
      revokeObjectURL() {}
    },
    fetch: async (url, fetchOptions) => {
      calls.fetch += 1;
      calls.fetchUrl = url;
      calls.fetchOptions = fetchOptions;
      return { ok: true, json: async () => ({ ok: true }) };
    },
    document: {
      getElementById(id) {
        return ({
          btnPrintReport: button,
          btnReportConfirm: confirmButton,
          reportFrom,
          reportTo,
          reportError,
          reportPreviewSummary: previewSummary,
          reportPreviewOther: previewOther,
          reportPreviewStatus: previewStatus,
          mReportPreview: reportModal,
          weightCanvas: null
        })[id] || null;
      },
      createElement(tag) {
        if (tag === "a") return anchor;
        throw new Error("unexpected element " + tag);
      },
      body: { appendChild() {} }
    },
    setTimeout(callback) { callback(); }
  };
  const context = {
    window: root,
    globalThis: root,
    Intl,
    Date,
    URL,
    Map,
    Number,
    String,
    Array,
    Promise,
    Blob,
    Uint8Array,
    renderStats() {},
    peptides: [{ id: "p1", name: "Test" }],
    injections: [],
    diary: [],
    openModal() { calls.openModal += 1; },
    closeModal() { calls.closeModal += 1; },
    toast(message) { calls.toast.push(message); }
  };
  vm.runInNewContext(source, context);
  return { button, confirmButton, calls, previewOther, previewStatus, reportError };
}

test("Telegram report preview shows exact free-text effects and requires confirmation before send", async () => {
  const { button, confirmButton, calls, previewOther } = createReportTestEnvironment({
    telegram: { platform: "ios", initData: "signed-test-initdata", showAlert() {} }
  });
  assert.equal(button.textContent, "Сформировать PDF-отчёт");
  await button.onclick();
  assert.equal(calls.fetch, 0);
  assert.equal(calls.openModal, 1);
  assert.match(previewOther.innerHTML, /Другое: тестовая формулировка/);
  assert.equal(confirmButton.textContent, "Отправить PDF как есть");
  await confirmButton.onclick();
  assert.equal(calls.generated, 1);
  assert.equal(calls.fetch, 1);
  assert.equal(calls.fetchUrl, "https://peptide-tracker-api.sobirovmehrubon57.workers.dev/api/v1/report/send");
  assert.equal(calls.fetchOptions.headers.Authorization, "tma signed-test-initdata");
  assert.equal(calls.fetchOptions.headers["Content-Type"], "application/pdf");
  assert.equal(calls.fetchOptions.body[0], 37);
  assert.equal(calls.closeModal, 1);
  assert.equal(calls.alert[0], "PDF-отчёт отправлен в чат с ботом.");
});

test("Telegram report refuses to send when initData is empty", async () => {
  const { button, calls, reportError } = createReportTestEnvironment({
    telegram: { platform: "android", initData: "", showAlert() {} }
  });
  await button.onclick();
  assert.match(reportError.textContent, /Сессия Telegram недействительна/);
  assert.equal(calls.fetch, 0);
  assert.equal(calls.generated, 0);
  assert.match(calls.alert[0], /Сессия Telegram недействительна/);
});

test("Telegram report falls back to toast when showAlert is unavailable", async () => {
  const { button, calls } = createReportTestEnvironment({
    telegram: { platform: "android", initData: "", showAlert: undefined }
  });
  await button.onclick();
  assert.match(calls.toast[0], /Сессия Telegram недействительна/);
  assert.equal(calls.fetch, 0);
});

test("Telegram PDF sending fails closed when the build has no valid API origin", async () => {
  const { button, confirmButton, calls, previewStatus } = createReportTestEnvironment({
    apiOrigin: "",
    telegram: { platform: "ios", initData: "signed-test-initdata", showAlert() {} }
  });
  await button.onclick();
  await confirmButton.onclick();
  assert.equal(calls.fetch, 0);
  assert.match(previewStatus.textContent, /Серверная отправка PDF не настроена/);
});

test("ordinary browser downloads a real PDF after the preview is confirmed", async () => {
  const { button, confirmButton, calls } = createReportTestEnvironment();
  await button.onclick();
  assert.equal(calls.openModal, 1);
  assert.equal(confirmButton.textContent, "Скачать PDF");
  await confirmButton.onclick();
  assert.equal(calls.generated, 1);
  assert.equal(calls.downloaded, true);
  assert.equal(calls.blobType, "application/pdf");
  assert.equal(calls.fetch, 0);
  assert.equal(calls.closeModal, 1);
  assert.match(calls.toast[0], /PDF-отчёт сформирован и скачан/);
});
