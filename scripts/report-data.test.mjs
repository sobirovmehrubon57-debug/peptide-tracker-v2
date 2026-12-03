import test from "node:test";
import assert from "node:assert/strict";
import { prepareDoctorReportData } from "../js/report-data.mjs";

const now = Date.parse("2026-05-04T12:00:00.000Z");

test("doctor report joins injection effects and diary mood by the user's local calendar day", () => {
  const result = prepareDoctorReportData({
    peptides: [{ id: "p1", name: "Тестовое соединение" }],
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
      sleep: 7.5
    }]
  }, {
    from: "2026-05-02",
    to: "2026-05-02",
    tz: "Europe/Moscow",
    now
  });

  assert.equal(result.days.length, 1);
  assert.equal(result.days[0].date, "2026-05-02");
  assert.equal(result.days[0].injections.length, 1);
  assert.deepEqual(result.days[0].effects, ["Тошнота", "Другое: лёгкое головокружение"]);
  assert.equal(result.days[0].mood, 4);
  assert.equal(result.days[0].weight, 84.5);
  assert.equal(result.days[0].sleep, 7.5);
  assert.deepEqual(result.moodDistribution, [
    { mood: 1, count: 0 }, { mood: 2, count: 0 }, { mood: 3, count: 0 },
    { mood: 4, count: 1 }, { mood: 5, count: 0 }
  ]);
  assert.deepEqual(result.customEffects, [{ name: "Другое: лёгкое головокружение", count: 1 }]);
  assert.deepEqual(result.medications, [{
    name: "Тестовое соединение", dose: "5 мг", planned: 1, done: 1, missed: 0
  }]);
});

test("doctor report keeps exact effect strings separate and never normalizes synonyms", () => {
  const result = prepareDoctorReportData({
    peptides: [],
    injections: [{
      id: "i1", datetimeISO: "2026-05-02T10:00:00Z", status: "done",
      effects: ["Тошнота", "тошнота", "Тошнота "]
    }],
    diary: []
  }, { from: "2026-05-02", to: "2026-05-02", tz: "UTC", now });
  assert.equal(new Set(result.effects.map(item => item.name)).size, 3);
  assert.ok(result.effects.every(item => item.count === 1));
});

test("future pending injections remain visible but are excluded from planned adherence counts", () => {
  const result = prepareDoctorReportData({
    peptides: [{ id: "p1", name: "Соединение" }],
    injections: [
      { id: "done", peptideId: "p1", datetimeISO: "2026-05-02T10:00:00Z", status: "done", dose: 2, unit: "мг" },
      { id: "future", peptideId: "p1", datetimeISO: "2026-05-05T10:00:00Z", status: "pending", dose: 2, unit: "мг" }
    ],
    diary: []
  }, { from: "2026-05-02", to: "2026-05-05", tz: "UTC", now });
  assert.equal(result.injections.length, 2);
  assert.equal(result.injections.find(item => item.id === "future").status, "upcoming");
  assert.deepEqual(result.medications, [{
    name: "Соединение", dose: "2 мг", planned: 1, done: 1, missed: 0
  }]);
  assert.equal(result.adherence, 1);
});

test("doctor report requires an explicit valid date range and IANA timezone", () => {
  const empty = { peptides: [], injections: [], diary: [] };
  assert.throws(() => prepareDoctorReportData(empty, { tz: "UTC", now }), /корректный период/);
  assert.throws(() => prepareDoctorReportData(empty, { from: "2026-05-02", to: "2026-05-01", tz: "UTC", now }), /корректный период/);
  assert.throws(() => prepareDoctorReportData(empty, { from: "2026-05-01", to: "2026-05-02", tz: "UTC+03:00", now }), /IANA/);
});


test("invalid future-completed records are excluded from report counts", () => {
  const result = prepareDoctorReportData({
    peptides: [{ id: "p1", name: "Соединение" }],
    injections: [{
      id: "future-done",
      peptideId: "p1",
      datetimeISO: "2026-05-05T10:00:00Z",
      status: "done",
      dose: 5,
      unit: "мг",
      effects: ["Тошнота"]
    }],
    diary: []
  }, { from: "2026-05-05", to: "2026-05-05", tz: "UTC", now });
  assert.equal(result.injections.length, 0);
  assert.equal(result.medications.length, 0);
  assert.equal(result.adherence, null);
  assert.equal(result.effects.length, 0);
});


test("empty diary rows are not emitted as journal days", () => {
  const result = prepareDoctorReportData({
    peptides: [],
    injections: [],
    diary: [{ date: "2026-05-02", weight: "", sleep: "", mood: "", symptom: "" }]
  }, { from: "2026-05-02", to: "2026-05-02", tz: "UTC", now });
  assert.equal(result.days.length, 0);
  assert.equal(result.diary.length, 0);
});

test("effects from non-completed injections are not counted as side effects", () => {
  const result = prepareDoctorReportData({
    peptides: [],
    injections: [{
      id: "pending",
      datetimeISO: "2026-05-02T10:00:00Z",
      status: "pending",
      effects: ["Тошнота"]
    }],
    diary: []
  }, { from: "2026-05-02", to: "2026-05-02", tz: "UTC", now });
  assert.equal(result.effects.length, 0);
  assert.equal(result.days[0].effects.length, 0);
});
