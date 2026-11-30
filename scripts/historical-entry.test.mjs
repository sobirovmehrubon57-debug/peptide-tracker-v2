import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import HistoricalEntry from "../js/historical-entry.js";

test("bulk historical dates reuse the selected local time and ignore blank lines", () => {
  const now = new Date(2026, 10, 29, 12, 0).getTime();
  const result = HistoricalEntry.parseDates("\n2026-11-25\n\n2026-11-27\n", "2026-11-29T09:30", now);
  assert.equal(result.ok, true);
  assert.deepEqual(result.entries.map(entry => entry.datetimeLocal), [
    "2026-11-25T09:30",
    "2026-11-27T09:30"
  ]);
});

test("bulk historical dates reject invalid calendar dates and duplicate lines", () => {
  const now = new Date(2026, 10, 29, 12, 0).getTime();
  assert.match(HistoricalEntry.parseDates("2026-02-30", "2026-11-29T09:00", now).error, /календарной даты/);
  assert.match(HistoricalEntry.parseDates("2026-11-20\n2026-11-20", "2026-11-29T09:00", now).error, /несколько раз/);
});

test("bulk historical dates reject future timestamps and invalid formats", () => {
  const now = new Date(2026, 10, 29, 12, 0).getTime();
  assert.match(HistoricalEntry.parseDates("2026-11-30", "2026-11-29T09:00", now).error, /в прошлом/);
  assert.match(HistoricalEntry.parseDates("29.11.2026", "2026-11-29T09:00", now).error, /ГГГГ-ММ-ДД/);
  assert.match(HistoricalEntry.parseDates("2026-11-29", "2026-11-29T13:00", now).error, /в прошлом/);
});

test("bulk historical dates enforce the per-save limit and require a selected time", () => {
  const now = new Date(2026, 10, 29, 12, 0).getTime();
  const dates = Array.from({ length: 3 }, (_, index) => "2026-11-" + String(20 + index).padStart(2, "0")).join("\n");
  assert.match(HistoricalEntry.parseDates(dates, "2026-11-29T09:00", now, 2).error, /не более 2 дат/);
  assert.match(HistoricalEntry.parseDates("2026-11-20", "", now).error, /корректное время/);
});

test("completed backfilled records feed the actual PK curve at their stored timestamps", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.ok(app.includes("const done = injections.filter(i => i.peptideId === pep.id && i.status === 'done' && new Date(i.datetimeISO).getTime() <= now);"));
  assert.ok(app.includes("const res = calculateResidualMg(pep,injections,t);"));
  assert.ok(app.includes("const t = new Date(i.datetimeISO).getTime();"));
});


test("weekday history generation follows multiple selected weekdays such as Tuesday and Saturday", () => {
  const result = HistoricalEntry.generateDates({
    pattern: "weekdays",
    startDate: "2026-08-01",
    endDate: "2026-08-15",
    weekdays: [2, 6]
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.dates, [
    "2026-08-01", "2026-08-04", "2026-08-08", "2026-08-11", "2026-08-15"
  ]);
});

test("interval history generation includes the first date and respects the inclusive end date", () => {
  const result = HistoricalEntry.generateDates({
    pattern: "interval",
    startDate: "2026-08-01",
    endDate: "2026-08-12",
    intervalDays: 3
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.dates, ["2026-08-01", "2026-08-04", "2026-08-07", "2026-08-10"]);
});

test("history date generation supports exclusions and rejects invalid weekday patterns", () => {
  const result = HistoricalEntry.generateDates({
    pattern: "weekdays",
    startDate: "2026-08-01",
    endDate: "2026-08-15",
    weekdays: [2, 6],
    excludedDates: ["2026-08-08"]
  });
  assert.equal(result.ok, true);
  assert.ok(!result.dates.includes("2026-08-08"));
  assert.match(HistoricalEntry.generateDates({
    pattern: "weekdays", startDate: "2026-08-01", endDate: "2026-08-15", weekdays: []
  }).error, /хотя бы один день недели/);
  assert.match(HistoricalEntry.generateDates({
    pattern: "interval", startDate: "2026-08-15", endDate: "2026-08-01", intervalDays: 3
  }).error, /позже даты окончания/);
});

test("history preview rows validate local date, time, dose, duplicates and sort chronologically", () => {
  const now = new Date(2026, 10, 29, 12, 0).getTime();
  const result = HistoricalEntry.parseEntries([
    { date: "2026-11-27", time: "09:30", dose: "250", unit: "мкг" },
    { date: "2026-11-25", time: "08:00", dose: "0.5", unit: "мг" }
  ], now);
  assert.equal(result.ok, true);
  assert.deepEqual(result.entries.map(entry => entry.date), ["2026-11-25", "2026-11-27"]);
  assert.match(HistoricalEntry.parseEntries([
    { date: "2026-11-27", time: "9:30", dose: "250", unit: "мкг" }
  ], now).error, /корректное время/);
  assert.match(HistoricalEntry.parseEntries([
    { date: "2026-11-27", time: "09:30", dose: "0", unit: "мкг" }
  ], now).error, /дозировку/);
  assert.match(HistoricalEntry.parseEntries([
    { date: "2026-11-27", time: "09:30", dose: "250", unit: "мкг" },
    { date: "2026-11-27", time: "09:30", dose: "250", unit: "мкг" }
  ], now).error, /несколько раз/);
  assert.match(HistoricalEntry.parseEntries([
    { date: "2026-11-30", time: "09:30", dose: "250", unit: "мкг" }
  ], now).error, /должна быть в прошлом/);
});

test("history duplicate protection checks both existing records and duplicates in the proposed batch", () => {
  const existing = [{ peptideId: "pep-1", datetimeISO: "2026-11-25T09:30:00" }];
  assert.equal(HistoricalEntry.findDuplicates([
    { datetimeLocal: "2026-11-25T09:30" }
  ], existing, "pep-1").datetimeLocal, "2026-11-25T09:30");
  assert.equal(HistoricalEntry.findDuplicates([
    { datetimeLocal: "2026-11-25T09:30" }
  ], existing, "pep-2"), null);
  assert.equal(HistoricalEntry.findDuplicates([
    { datetimeLocal: "2026-11-25T09:30" },
    { datetimeLocal: "2026-11-25T09:30" }
  ], [], "pep-1").datetimeLocal, "2026-11-25T09:30");
});
