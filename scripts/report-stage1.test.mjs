import test from "node:test";
import assert from "node:assert/strict";
import { computeStage1, RED_FLAGS, calendarDateInTimezone, normalizeInjectionStatus } from "../worker/report-stage1.mjs";

const options = { from: "2026-05-01", to: "2026-05-31", tz: "Europe/Moscow", now: "2026-06-01T00:00:00.000Z" };
const basePayload = () => ({ peptides: [], injections: [], diary: [] });

function fullMonth() {
  const payload = basePayload();
  for (let day = 1; day <= 31; day += 1) {
    const date = "2026-05-" + String(day).padStart(2, "0");
    payload.diary.push({ date, weight: 80 - day * 0.03, sleep: 7.5, mood: null, symptom: "", symptomSeverity: null });
  }
  for (const day of [2, 9, 16, 23, 30]) {
    payload.injections.push({ id: "dose-" + day, datetimeISO: "2026-05-" + String(day).padStart(2, "0") + "T10:00:00+03:00", status: "done", site: ["left_abdomen", "right_abdomen", "left_thigh", "right_thigh", "left_arm"][Math.floor(day / 7)] });
  }
  return payload;
}

function anomalyMonth() {
  const payload = fullMonth();
  payload.diary = payload.diary.map(item => {
    if (["2026-05-10", "2026-05-11", "2026-05-12"].includes(item.date)) return { ...item, sleep: 4.2 };
    if (item.date === "2026-05-09") return { ...item, weight: 80 };
    if (item.date === "2026-05-15") return { ...item, weight: 77.5 };
    if (item.date === "2026-05-18") return { ...item, symptom: "головная боль", symptomSeverity: 4 };
    if (item.date === "2026-05-19") return { ...item, symptom: "головная боль", symptomSeverity: 2 };
    return item;
  });
  payload.injections = [
    { id: "a", datetimeISO: "2026-05-08T10:00:00+03:00", status: "done", site: "left_abdomen" },
    { id: "b", datetimeISO: "2026-05-09T10:00:00+03:00", status: "done", site: "left_abdomen" },
    { id: "c", datetimeISO: "2026-05-10T10:00:00+03:00", status: "done", site: "left_abdomen" },
    { id: "d", datetimeISO: "2026-05-18T10:00:00+03:00", status: "skipped", site: "right_thigh" },
    { id: "e", datetimeISO: "2026-05-19T10:00:00+03:00", status: "skipped", site: "right_thigh" },
    { id: "f", datetimeISO: "2026-05-25T10:00:00+03:00", status: "pending", site: "left_arm" },
    { id: "g", datetimeISO: "2026-05-27T10:00:00+03:00", status: "done", site: "right_arm" }
  ];
  return payload;
}

test("computeStage1 requires explicit deterministic options", () => {
  assert.throws(() => computeStage1(basePayload(), { from: options.from, to: options.to, tz: options.tz }), /now/);
  assert.throws(() => computeStage1(basePayload(), { ...options, tz: "UTC+09:00" }), /IANA/);
});

test("empty period returns null metrics and no false red flags", () => {
  const result = computeStage1(basePayload(), options);
  assert.equal(result.dataQuality.measurementCompleteness, null);
  assert.equal(result.weight, null);
  assert.equal(result.sleep, null);
  assert.equal(result.injections, null);
  assert.deepEqual(result.redFlags, []);
});

test("full month fixture computes complete measurements, adherence and no red flags", () => {
  const result = computeStage1(fullMonth(), options);
  assert.equal(result.period.days, 31);
  assert.equal(result.dataQuality.measurementCompleteness, 1);
  assert.equal(result.dataQuality.diaryActivity, 1);
  assert.equal(result.injections.planned, 5);
  assert.equal(result.injections.done, 5);
  assert.equal(result.injections.adherence, 1);
  assert.equal(result.sleep.avgHours, 7.5);
  assert.deepEqual(result.redFlags, []);
  assert.deepEqual(result.dataQuality.invalidRecords, { injections: [], diary: [] });
});

test("anomaly fixture reports evidence, invalid done-in-future, and excludes upcoming from adherence", () => {
  const payload = anomalyMonth();
  payload.injections.push(
    { id: "h", datetimeISO: "2026-05-29T10:00:00+03:00", status: "pending", site: "right_arm" },
    { id: "i", datetimeISO: "2026-05-30T10:00:00+03:00", status: "done", site: "right_arm" },
    { id: "bad", datetimeISO: "not-a-date", status: "done" }
  );
  const result = computeStage1(payload, { ...options, now: "2026-05-20T00:00:00.000Z" });
  assert.equal(result.injections.upcoming, 2);
  assert.equal(result.injections.planned, 7);
  assert.equal(result.injections.done, 5);
  assert.equal(result.injections.skipped, 2);
  assert.equal(result.injections.adherence, 5 / 7);
  assert.ok(result.dataQuality.invalidRecords.injections.some(item => item.reason === "done_in_future"));
  assert.ok(result.dataQuality.invalidRecords.injections.some(item => item.reason === "bad_datetime"));
  const ids = result.redFlags.map(item => item.id);
  for (const id of ["skipped_injections", "site_streak", "weekly_weight_change", "low_sleep_streak", "high_symptom_severity"]) {
    assert.ok(ids.includes(id), "missing red flag " + id);
  }
  const lowSleep = result.redFlags.find(item => item.id === "low_sleep_streak");
  assert.deepEqual(lowSleep.evidence.dates, ["2026-05-10", "2026-05-11", "2026-05-12"]);
  assert.equal(result.redFlags.find(item => item.id === "date_coincidence"), undefined);
  assert.equal(result.observations.find(item => item.kind === "date_coincidence"), undefined);
  const leftStreak = result.redFlags.find(item => item.id === "site_streak" && item.evidence.site === "left_abdomen");
  const rightStreak = result.redFlags.find(item => item.id === "site_streak" && item.evidence.site === "right_arm");
  assert.deepEqual(leftStreak.evidence.dates, ["2026-05-08", "2026-05-09", "2026-05-10"]);
  assert.deepEqual(rightStreak.evidence.dates, ["2026-05-27", "2026-05-29", "2026-05-30"]);
  const weightFlag = result.redFlags.find(item => item.id === "weekly_weight_change");
  assert.deepEqual(weightFlag.evidence.dates, ["2026-05-09", "2026-05-15"]);
  assert.equal(weightFlag.evidence.elapsedDays, 6);
  assert.equal(result.weight.trendPerWeek, -0.21);
  assert.equal(ids.length, 6);
  assert.deepEqual(result.observations.map(item => item.kind), ["linear_weight_trend"]);
  assert.ok(RED_FLAGS.site_streak.threshold === 3);
});

test("date coincidence observation is emitted at the inclusive five-date threshold", () => {
  const payload = basePayload();
  for (let day = 1; day <= 5; day += 1) {
    const date = "2026-05-" + String(day).padStart(2, "0");
    payload.diary.push({ date, symptom: "головная боль", symptomSeverity: 1 });
    payload.injections.push({ id: "coincidence-" + day, datetimeISO: date + "T10:00:00+03:00", status: "done", site: "left_abdomen" });
  }
  const result = computeStage1(payload, options);
  assert.equal(result.redFlags.some(item => item.id === "date_coincidence"), false);
  const observation = result.observations.find(item => item.kind === "date_coincidence");
  assert.ok(observation);
  assert.equal(observation.n, 5);
  assert.equal(observation.minN, 5);
  assert.deepEqual(observation.dates, [
    "2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05"
  ]);
});

test("weight red flag selects the largest absolute seven-day window, then earliest start", () => {
  const payload = basePayload();
  payload.diary = [
    { date: "2026-05-01", weight: 80, sleep: 7 },
    { date: "2026-05-06", weight: 77.4, sleep: 7 },
    { date: "2026-05-08", weight: 77.5, sleep: 7 },
    { date: "2026-05-10", weight: 77.4, sleep: 7 }
  ];
  const result = computeStage1(payload, options);
  const flags = result.redFlags.filter(item => item.id === "weekly_weight_change");
  assert.equal(flags.length, 1);
  assert.deepEqual(flags[0].evidence.dates, ["2026-05-01", "2026-05-06"]);
  assert.equal(flags[0].evidence.delta, -2.6);
  assert.equal(flags[0].evidence.elapsedDays, 5);
});

test("IANA conversion aligns UTC instants to the diary calendar date", () => {
  const payload = basePayload();
  payload.injections.push({ id: "tz", datetimeISO: "2026-05-01T23:30:00Z", status: "done", site: "left_abdomen" });
  const result = computeStage1(payload, { ...options, from: "2026-05-02", to: "2026-05-02", tz: "Asia/Tokyo" });
  assert.equal(result.injections.done, 1);
});

test("invalid diary dates are retained in data quality with original array index", () => {
  const payload = fullMonth();
  payload.diary.push({ date: "не-дата", weight: 70, sleep: 8 });
  const result = computeStage1(payload, options);
  assert.deepEqual(result.dataQuality.invalidRecords.diary, [{ index: 31, reason: "bad_date" }]);
});

test("period outside populated payload returns zero rates, not null or NaN", () => {
  const result = computeStage1(fullMonth(), { ...options, from: "2026-06-01", to: "2026-06-30" });
  assert.equal(result.dataQuality.measurementCompleteness, 0);
  assert.equal(result.dataQuality.weightOnlyRate, 0);
  assert.equal(result.dataQuality.sleepOnlyRate, 0);
  assert.equal(result.dataQuality.diaryActivity, 0);
  assert.equal(result.weight, null);
  assert.equal(result.sleep, null);
});

test("period boundaries include first-day midnight and last-day final second in IANA timezone", () => {
  const payload = basePayload();
  payload.injections.push(
    { id: "first", datetimeISO: "2026-05-01T00:00:00+09:00", status: "done", site: "left_abdomen" },
    { id: "last", datetimeISO: "2026-05-31T23:59:59+09:00", status: "done", site: "right_abdomen" }
  );
  const result = computeStage1(payload, { ...options, tz: "Asia/Tokyo", now: "2026-06-01T00:00:00+09:00" });
  assert.equal(result.injections.planned, 2);
  assert.equal(result.injections.done, 2);
});


test("shared timezone helper maps late UTC events to the user's local calendar day", () => {
  assert.equal(calendarDateInTimezone("2026-05-01T23:30:00Z", "Europe/Moscow"), "2026-05-02");
  assert.equal(calendarDateInTimezone("2026-05-01T23:30:00Z", "Asia/Tokyo"), "2026-05-02");
});

test("shared injection status helper excludes future pending records from due counts", () => {
  const now = Date.parse("2026-05-01T12:00:00Z");
  assert.equal(normalizeInjectionStatus({ status: "pending", datetimeISO: "2026-05-02T12:00:00Z" }, "2026-05-02", now), "upcoming");
  assert.equal(normalizeInjectionStatus({ status: "pending", datetimeISO: "2026-05-01T11:00:00Z" }, "2026-05-01", now), "overdue");
});
