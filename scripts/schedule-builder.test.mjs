import test from "node:test";
import assert from "node:assert/strict";
import ScheduleBuilder from "../js/schedule-builder.js";

const now = new Date(2026, 10, 29, 8, 0).getTime();

test("daily schedules generate each selected time on every day", () => {
  const result = ScheduleBuilder.generate({
    pattern: "daily", startDate: "2026-11-29", days: 2, times: "09:00, 21:00"
  }, now);
  assert.equal(result.ok, true);
  assert.deepEqual(result.events.map(event => event.datetimeLocal), [
    "2026-11-29T09:00", "2026-11-29T21:00",
    "2026-11-30T09:00", "2026-11-30T21:00"
  ]);
});

test("weekday schedules respect the selected Monday-first weekday values", () => {
  const result = ScheduleBuilder.generate({
    pattern: "weekdays", startDate: "2026-11-29", days: 7, weekdays: [1, 3, 5], times: "09:00"
  }, now);
  assert.equal(result.ok, true);
  assert.deepEqual(result.events.map(event => event.date), ["2026-11-30", "2026-12-02", "2026-12-04"]);
});

test("interval schedules repeat from the start date by the configured number of days", () => {
  const result = ScheduleBuilder.generate({
    pattern: "interval", startDate: "2026-11-29", days: 8, intervalDays: 3, times: "09:00"
  }, now);
  assert.equal(result.ok, true);
  assert.deepEqual(result.events.map(event => event.date), ["2026-11-29", "2026-12-02", "2026-12-05"]);
});

test("specific-date schedules sort dates and skip already elapsed times today", () => {
  const result = ScheduleBuilder.generate({
    pattern: "dates", dates: "2026-12-03\n2026-11-29\n2026-12-01", times: "07:00, 10:00"
  }, now);
  assert.equal(result.ok, true);
  assert.equal(result.skippedPast, 1);
  assert.deepEqual(result.events.map(event => event.datetimeLocal), [
    "2026-11-29T10:00",
    "2026-12-01T07:00",
    "2026-12-01T10:00",
    "2026-12-03T07:00",
    "2026-12-03T10:00"
  ]);
});

test("schedule validation rejects past dates, duplicate dates and malformed times", () => {
  assert.match(ScheduleBuilder.generate({
    pattern: "daily", startDate: "2026-11-28", days: 3, times: "09:00"
  }, now).error, /сегодня или позже/);
  assert.match(ScheduleBuilder.generate({
    pattern: "dates", dates: "2026-12-01\n2026-12-01", times: "09:00"
  }, now).error, /несколько раз/);
  assert.match(ScheduleBuilder.generate({
    pattern: "daily", startDate: "2026-11-29", days: 1, times: "9:00"
  }, now).error, /ЧЧ:ММ/);
});

test("schedule validation requires weekday selection and bounds generated events", () => {
  assert.match(ScheduleBuilder.generate({
    pattern: "weekdays", startDate: "2026-11-29", days: 7, weekdays: [], times: "09:00"
  }, now).error, /Выберите хотя бы один день недели/);
  assert.match(ScheduleBuilder.generate({
    pattern: "daily", startDate: "2026-11-29", days: 365, times: "00:00, 06:00, 12:00, 18:00"
  }, now, 100).error, /Максимум 100/);
});
