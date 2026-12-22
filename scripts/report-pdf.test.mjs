import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PDFDocument } from "pdf-lib";
import { generateDoctorReportPdf } from "../.build/report-pdf.bundle.mjs";

const options = {
  from: "2026-05-01",
  to: "2026-05-31",
  tz: "Europe/Moscow",
  now: Date.parse("2026-06-02T12:00:00Z")
};

function ordinaryInput() {
  return {
    peptides: [{ id: "p1", name: "Тестовый препарат" }],
    injections: [{
      id: "i1",
      peptideId: "p1",
      datetimeISO: "2026-05-02T10:30:00Z",
      status: "done",
      dose: 5,
      unit: "мг",
      site: "left_abdomen",
      note: "Переносимость после инъекции без дополнительных замечаний.",
      effects: ["Тошнота", "Другое: лёгкое головокружение"]
    }],
    diary: [
      { date: "2026-05-02", mood: 4, weight: 84.5, sleep: 7.5, symptom: "Краткая заметка о самочувствии", note: "Свободная запись пользователя." },
      { date: "2026-05-03", mood: 3, weight: 84.2, sleep: 7 }
    ]
  };
}

function largeInput() {
  const input = { peptides: [{ id: "p1", name: "Длинное название тестового препарата для проверки переноса" }], injections: [], diary: [] };
  for (let index = 0; index < 180; index += 1) {
    const day = String((index % 28) + 1).padStart(2, "0");
    input.injections.push({
      id: "inj-" + index,
      peptideId: "p1",
      datetimeISO: "2026-05-" + day + "T" + String(index % 24).padStart(2, "0") + ":15:00Z",
      status: index % 9 === 0 ? "skipped" : "done",
      dose: 2.5 + (index % 4),
      unit: "мг",
      site: index % 2 ? "left_abdomen" : "right_thigh",
      effects: index % 11 === 0 ? ["Головная боль", "Другое: исходная формулировка " + index] : []
    });
  }
  for (let index = 1; index <= 28; index += 1) {
    const day = String(index).padStart(2, "0");
    input.diary.push({
      date: "2026-05-" + day,
      weight: 84 - index * 0.08,
      sleep: 6.5 + (index % 3) * 0.5,
      mood: index % 5 + 1,
      symptom: index % 6 === 0 ? "Краткое описание симптома за день." : ""
    });
  }
  return input;
}

function longTextInput() {
  const input = ordinaryInput();
  const longText = "Пользовательская заметка с кириллицей, цифрами 123 и сохранением исходной формулировки. ".repeat(120);
  input.injections[0].note = longText;
  input.injections[0].name = undefined;
  input.diary[0].symptom = longText;
  input.diary[0].note = "Свободная заметка. " + longText;
  input.peptides[0].name = "Очень длинное название вещества с несколькими уточнениями и дополнительной информацией";
  return input;
}

async function assertValidPdf(result, minPages = 2) {
  assert.ok(result.bytes instanceof Uint8Array);
  assert.equal(new TextDecoder().decode(result.bytes.slice(0, 5)), "%PDF-");
  assert.ok(result.bytes.length > 1000);
  const loaded = await PDFDocument.load(result.bytes);
  assert.ok(loaded.getPageCount() >= minPages);
  for (const page of loaded.getPages()) {
    const size = page.getSize();
    assert.ok(Math.abs(size.width - 595.28) < 0.1);
    assert.ok(Math.abs(size.height - 841.89) < 0.1);
  }
  return loaded.getPageCount();
}

test("PDF generator creates a valid multi-page Cyrillic report with selected-period data", async () => {
  const result = await generateDoctorReportPdf(ordinaryInput(), {
    ...options,
    from: "2026-05-02",
    to: "2026-05-02",
    now: Date.parse("2026-05-04T12:00:00Z")
  });
  assert.equal(result.report.days[0].date, "2026-05-02");
  assert.equal(result.report.days[0].mood, 4);
  assert.deepEqual(result.report.days[0].effects, ["Тошнота", "Другое: лёгкое головокружение"]);
  assert.equal(result.report.weightSeries.length, 1);
  await assertValidPdf(result);
});

test("minimal report remains valid and reports missing measurements without synthetic zero values", async () => {
  const result = await generateDoctorReportPdf(
    { peptides: [], injections: [], diary: [] },
    options
  );
  assert.equal(result.report.weightSeries.length, 0);
  assert.equal(result.report.sleepSeries.length, 0);
  assert.equal(result.report.adherence, null);
  await assertValidPdf(result);
});

test("multiple measurements on one calendar day remain separate chart points", async () => {
  const result = await generateDoctorReportPdf({
    peptides: [],
    injections: [],
    diary: [
      { date: "2026-05-04", weight: 83.2, sleep: 7 },
      { date: "2026-05-04", weight: 83.0, sleep: 7.5 },
      { date: "2026-05-05", weight: 82.9, sleep: 8 }
    ]
  }, options);
  assert.equal(result.report.weightSeries.length, 3);
  assert.deepEqual(result.report.weightSeries.map(item => item.date), [
    "2026-05-04", "2026-05-04", "2026-05-05"
  ]);
  await assertValidPdf(result);
});

test("large injection and diary history paginates without dropping source records", async () => {
  const input = largeInput();
  const result = await generateDoctorReportPdf(input, options);
  assert.equal(result.report.injections.length, 180);
  assert.equal(result.report.diary.length, 28);
  const pages = await assertValidPdf(result);
  assert.ok(pages >= 5);
  assert.ok(pages < 100);
});

test("long Cyrillic notes and long substance names remain valid across page breaks", async () => {
  const result = await generateDoctorReportPdf(longTextInput(), options);
  assert.equal(result.report.injections[0].note.length > 10000, true);
  assert.equal(result.report.diary[0].symptom.length > 10000, true);
  const pages = await assertValidPdf(result);
  assert.ok(pages >= 3);
});

test("four review PDFs can be emitted for visual inspection in CI", async () => {
  if (process.env.REPORT_PDF_FIXTURES !== "1") return;
  const output = resolve(".build/report-pdf-fixtures");
  mkdirSync(output, { recursive: true });
  const fixtures = [
    ["minimal", { peptides: [], injections: [], diary: [] }],
    ["ordinary", ordinaryInput()],
    ["large", largeInput()],
    ["long-text", longTextInput()]
  ];
  for (const [name, input] of fixtures) {
    const result = await generateDoctorReportPdf(input, options);
    await assertValidPdf(result);
    writeFileSync(resolve(output, name + ".pdf"), result.bytes);
  }
});


test("2.1 report exposes completeness, separately sourced timeline and injection metadata", async () => {
  const result = await generateDoctorReportPdf(ordinaryInput(), options);
  assert.equal(result.report.dataCompleteness.injectionRecords, 1);
  assert.equal(result.report.dataCompleteness.diaryRecords, 2);
  assert.ok(result.report.timeline.some(item => item.source === "injections"));
  assert.ok(result.report.timeline.some(item => item.source === "diary.weight"));
  assert.ok(result.report.timeline.some(item => item.source === "diary.sleep"));
  assert.ok(result.report.timeline.some(item => item.source === "diary.mood"));
  assert.equal(result.report.injectionAdverseEvents[0].source, "injections[].effects");
  assert.equal(result.report.diarySymptoms[0].source, "diary.symptom");
  assert.notEqual(result.report.injectionAdverseEvents[0].sourceRecordId, result.report.diarySymptoms[0].sourceRecordId);
  await assertValidPdf(result, 5);
});

test("timeline event count and IDs remain complete for long histories", async () => {
  const input = largeInput();
  const result = await generateDoctorReportPdf(input, options);
  assert.equal(
    result.report.timeline.filter(item => item.eventType === "injection").length,
    result.report.injections.length
  );
  assert.equal(
    new Set(result.report.timeline.map(item => item.eventId)).size,
    result.report.timeline.length
  );
  assert.equal(result.report.dataCompleteness.injectionRecords, input.injections.length);
  assert.equal(result.report.dataCompleteness.diaryRecords, input.diary.length);
  await assertValidPdf(result, 5);
});
