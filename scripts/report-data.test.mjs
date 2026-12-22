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


test("data completeness reports empty calendar days and missing categories without treating them as normal", () => {
  const result = prepareDoctorReportData({
    peptides: [{ id: "p1", name: "Тестовое соединение" }],
    injections: [{
      id: "i1", peptideId: "p1", datetimeISO: "2026-05-01T10:00:00Z",
      status: "done", dose: 5, unit: "мг"
    }],
    diary: [{
      id: "d1", date: "2026-05-01", weight: 84.2,
      symptom: "Исходная формулировка симптома", note: "Заметка пользователя"
    }]
  }, { from: "2026-05-01", to: "2026-05-07", tz: "UTC", now });

  assert.deepEqual(result.dataCompleteness, {
    periodDays: 7,
    daysWithEntries: 1,
    daysWithoutEntries: 6,
    injectionRecords: 1,
    diaryRecords: 1,
    weightMeasurements: 1,
    sleepRecords: 0,
    moodRecords: 0,
    injectionEffectRecords: 0,
    diarySymptomRecords: 1,
    adverseEventRecords: 1,
    diaryNoteRecords: 1,
    categories: [
      { key: "injections", label: "Инъекции", count: 1, source: "injections[]" },
      { key: "weight", label: "Вес", count: 1, source: "diary[].weight" },
      { key: "sleep", label: "Сон", count: 0, source: "diary[].sleep" },
      { key: "mood", label: "Настроение", count: 0, source: "diary[].mood" },
      { key: "injectionEffects", label: "Эффекты в записях инъекций", count: 0, source: "injections[].effects" },
      { key: "diarySymptoms", label: "Симптомы дневника", count: 1, source: "diary[].symptom" },
      { key: "diaryNotes", label: "Заметки дневника", count: 1, source: "diary[].note" }
    ],
    missingCategories: [
      { key: "sleep", label: "Сон", count: 0, source: "diary[].sleep" },
      { key: "mood", label: "Настроение", count: 0, source: "diary[].mood" },
      { key: "injectionEffects", label: "Эффекты в записях инъекций", count: 0, source: "injections[].effects" }
    ]
  });
});

test("clinical timeline keeps distinct same-day events, source IDs, original timestamps and DST-local times", () => {
  const result = prepareDoctorReportData({
    peptides: [{ id: "p1", name: "Соединение" }],
    injections: [
      {
        id: "i-before-dst", peptideId: "p1", datetimeISO: "2026-03-29T00:30:00Z",
        status: "done", dose: 1, unit: "мг", effects: ["Исходный эффект"]
      },
      {
        id: "i-after-dst", peptideId: "p1", datetimeISO: "2026-03-29T01:30:00Z",
        status: "done", dose: 2, unit: "мг"
      },
      {
        id: "i-next-day", peptideId: "p1", datetimeISO: "2026-03-29T22:30:00Z",
        status: "done", dose: 3, unit: "мг"
      }
    ],
    diary: [{
      id: "d1", date: "2026-03-29", weight: 82.4, sleep: 7.25,
      mood: 4, symptom: "Головная боль", symptomSeverity: 2,
      note: "Текст дневниковой заметки"
    }]
  }, {
    from: "2026-03-29", to: "2026-03-30",
    tz: "Europe/Stockholm", now: Date.parse("2026-06-02T12:00:00Z")
  });

  const injectionEvents = result.timeline.filter(item => item.eventType === "injection");
  assert.equal(injectionEvents.length, 3);
  assert.deepEqual(injectionEvents.map(item => item.sourceRecordId), [
    "i-before-dst", "i-after-dst", "i-next-day"
  ]);
  assert.deepEqual(injectionEvents.map(item => item.displayTime), ["01:30", "03:30", "00:30"]);
  assert.deepEqual(injectionEvents.map(item => item.localDate), [
    "2026-03-29", "2026-03-29", "2026-03-30"
  ]);
  assert.equal(injectionEvents[0].originalTimestamp, "2026-03-29T00:30:00Z");

  const diaryEvents = result.timeline.filter(item => item.sourceRecordId === "d1");
  assert.deepEqual(diaryEvents.map(item => item.eventType), [
    "weight", "sleep", "mood", "diary_symptom", "diary_note"
  ]);
  assert.ok(diaryEvents.every(item => item.displayTime === "Время не указано"));
  assert.ok(diaryEvents.every(item => item.originalTimestamp === null));
  assert.equal(diaryEvents.find(item => item.eventType === "diary_symptom").text, "Головная боль");
  assert.equal(diaryEvents.find(item => item.eventType === "diary_symptom").injectionId, null);
  assert.equal(result.injectionAdverseEvents[0].sourceRecordId, "i-before-dst");
  assert.equal(result.diarySymptoms[0].sourceRecordId, "d1");
});

test("activity buckets count source records separately from timeline events", () => {
  const result = prepareDoctorReportData({
    peptides: [{ id: "p1", name: "Соединение" }],
    injections: [
      { id: "i1", peptideId: "p1", datetimeISO: "2026-05-01T10:00:00Z", status: "done", effects: ["Зуд"] },
      { id: "i2", peptideId: "p1", datetimeISO: "2026-05-08T10:00:00Z", status: "skipped" }
    ],
    diary: [
      { id: "d1", date: "2026-05-01", weight: 80, sleep: 7, mood: 3 },
      { id: "d2", date: "2026-05-09", symptom: "Оригинальное описание" }
    ]
  }, { from: "2026-05-01", to: "2026-05-14", tz: "UTC", now });

  assert.equal(result.activityByWeek.length, 2);
  assert.deepEqual(result.activityByWeek.map(item => ({
    from: item.from,
    to: item.to,
    injectionRecords: item.injectionRecords,
    diaryRecords: item.diaryRecords,
    injectionEffects: item.injectionEffects,
    diarySymptoms: item.diarySymptoms,
    adverseEvents: item.adverseEvents
  })), [
    { from: "2026-05-01", to: "2026-05-07", injectionRecords: 1, diaryRecords: 1, injectionEffects: 1, diarySymptoms: 0, adverseEvents: 1 },
    { from: "2026-05-08", to: "2026-05-14", injectionRecords: 1, diaryRecords: 1, injectionEffects: 0, diarySymptoms: 1, adverseEvents: 1 }
  ]);
});
