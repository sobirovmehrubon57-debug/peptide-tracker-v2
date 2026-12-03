import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { generateDoctorReportPdf } from "../js/report-pdf.bundle.mjs";

test("PDF generator creates a valid multi-page Cyrillic report with selected-period data", async () => {
  const result = await generateDoctorReportPdf({
    peptides: [{ id: "p1", name: "Тестовый препарат" }],
    injections: [{
      id: "i1",
      peptideId: "p1",
      datetimeISO: "2026-05-01T23:30:00Z",
      status: "done",
      dose: 5,
      unit: "мг",
      effects: ["Тошнота", "Другое: лёгкое головокружение"]
    }],
    diary: [{
      date: "2026-05-02",
      mood: 4,
      weight: 84.5,
      sleep: 7.5,
      symptom: "Краткая заметка"
    }]
  }, {
    from: "2026-05-02",
    to: "2026-05-02",
    tz: "Europe/Moscow",
    now: Date.parse("2026-05-04T12:00:00Z")
  });

  assert.ok(result.bytes instanceof Uint8Array);
  assert.equal(new TextDecoder().decode(result.bytes.slice(0, 5)), "%PDF-");
  assert.equal(result.report.days[0].date, "2026-05-02");
  assert.equal(result.report.days[0].mood, 4);
  const loaded = await PDFDocument.load(result.bytes);
  assert.ok(loaded.getPageCount() >= 2);
  assert.ok(result.bytes.length > 10000);
});
