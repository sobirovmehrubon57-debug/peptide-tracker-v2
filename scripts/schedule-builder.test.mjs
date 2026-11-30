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


test("schedule requires an explicitly selected repeat pattern", () => {
  const result = ScheduleBuilder.generate({
    startDate: "2026-11-29", days: 14, intervalDays: 2, times: "09:00"
  }, now);
  assert.equal(result.ok, false);
  assert.match(result.error, /тип повторения/);
});

test("spring-forward nonexistent local time is rejected and fall-back repeated time uses first occurrence", () => {
  const originalTimezone = process.env.TZ;
  try {
    process.env.TZ = "Europe/Stockholm";
    const beforeSpringForward = new Date(2026, 2, 28, 12, 0).getTime();
    const springGap = ScheduleBuilder.generate({
      pattern: "dates", dates: ["2026-03-29"], times: "02:30"
    }, beforeSpringForward);
    assert.equal(springGap.ok, false);
    assert.match(springGap.error, /не существует.*летнее время/);

    const beforeFallBack = new Date(2026, 9, 24, 12, 0).getTime();
    const fallBack = ScheduleBuilder.generate({
      pattern: "dates", dates: ["2026-10-25"], times: "02:30"
    }, beforeFallBack);
    assert.equal(fallBack.ok, true);
    const firstOccurrence = new Date(fallBack.events[0].timestamp);
    const secondOccurrence = new Date(fallBack.events[0].timestamp + 60 * 60 * 1000);
    assert.equal(firstOccurrence.getHours(), 2);
    assert.equal(firstOccurrence.getMinutes(), 30);
    assert.equal(firstOccurrence.getTimezoneOffset(), -120);
    assert.equal(secondOccurrence.getHours(), 2);
    assert.notEqual(firstOccurrence.getTimezoneOffset(), secondOccurrence.getTimezoneOffset());
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }
});
