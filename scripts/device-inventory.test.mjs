import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(resolve(root, "js/device-inventory.js"), "utf8");
const context = createContext({ window: {} });
runInContext(source, context);
const Device = context.window.PT_DEVICE_INVENTORY;

const validPen = {
  totalUnits: 240,
  cartridgeMl: 3,
  drugMg: 40,
  maxSingleUnits: 60
};
const dosePen = {
  totalUnits: 240,
  cartridgeMl: 3,
  drugMg: 120,
  maxSingleUnits: 60
};

test("strict parseNum handles decimal comma and rejects blank or junk", () => {
  assert.equal(Device.parseNum("0,375"), 0.375);
  assert.equal(Device.parseNum(" 12.5 "), 12.5);
  assert.equal(Number.isNaN(Device.parseNum("")), true);
  assert.equal(Number.isNaN(Device.parseNum("abc")), true);
});

test("Russian number formatting uses decimal comma", () => {
  assert.equal(Device.format(0.375, 3), "0,375");
  assert.equal(Device.format(NaN), "—");
});

test("validatePen accepts complete manufacturer-labelled parameters", () => {
  assert.equal(Device.validatePen(validPen), null);
});

test("validatePen rejects cartridge volume zero", () => {
  assert.match(Device.validatePen({ ...validPen, cartridgeMl: 0 }), /больше 0/);
});

test("validatePen rejects missing / invalid settings", () => {
  assert.match(Device.validatePen({ ...validPen, drugMg: NaN }), /больше 0/);
});

test("validatePen rejects max window value above total labelled scale", () => {
  assert.match(Device.validatePen({ ...validPen, maxSingleUnits: 241 }), /не может быть больше/);
});

test("inventory summary calculates remaining stock mass from remaining liquid only", () => {
  const result = Device.summarizeInventory(validPen, "0,75", "0.5");
  assert.equal(result.ok, true);
  assert.equal(result.remainingMl, 0.75);
  assert.ok(Math.abs(result.remainingDrugMg - 10) < 1e-12);
  assert.equal(result.totalVolumeFits, false);
  // No medication amount per dial unit or injection-volume conversion is exposed.
  assert.equal(Object.hasOwn(result, "mgPerUnit"), false);
  assert.equal(Object.hasOwn(result, "mlPerUnit"), false);
  assert.equal(Object.hasOwn(result, "dosesLeft"), false);
});

test("inventory summary rejects a remaining volume above labelled cartridge volume", () => {
  const result = Device.summarizeInventory(validPen, 3.1, 0.5);
  assert.equal(result.ok, false);
  assert.match(result.error, /от 0 до исходного объёма/);
});

test("inventory summary rejects NaN and missing syringe capacity", () => {
  assert.equal(Device.summarizeInventory(validPen, "abc", 0.5).ok, false);
  assert.equal(Device.summarizeInventory(validPen, 1, "").ok, false);
});

test("inventory summary can compare a barrel capacity without a U-mark conversion", () => {
  const result = Device.summarizeInventory(validPen, 3, 1);
  assert.equal(result.ok, true);
  assert.equal(result.totalVolumeFits, false);
  assert.equal(result.syringeCapacityMl, 1);
});

test("savePen / loadPen persist validated label data when storage is available", () => {
  const data = new Map();
  const storage = {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
  assert.deepEqual(JSON.parse(JSON.stringify(Device.savePen(validPen, storage))), { ok: true });
  assert.deepEqual(JSON.parse(JSON.stringify(Device.loadPen(storage))), validPen);
  assert.equal(Device.clearPen(storage), true);
  assert.equal(Device.loadPen(storage), null);
});

test("savePen catches unavailable private-mode storage and reports a safe error", () => {
  const storage = { getItem(){ throw new Error("blocked"); }, setItem(){ throw new Error("blocked"); } };
  const result = Device.savePen(validPen, storage);
  assert.equal(result.ok, false);
  assert.match(result.error, /хранилище браузера недоступно/);
  assert.equal(Device.loadPen(storage), null);
});

test("savePen refuses invalid metadata before attempting storage", () => {
  let writes = 0;
  const storage = { setItem(){ writes++; } };
  const result = Device.savePen({ ...validPen, maxSingleUnits: 300 }, storage);
  assert.equal(result.ok, false);
  assert.equal(writes, 0);
});


test("calculatePenDose converts a confirmed same-cartridge label correctly", () => {
  const result = Device.calculatePenDose(dosePen, 15, 1, true);
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.mgPerUnit - 0.5) < 1e-12);
  assert.ok(Math.abs(result.doseUnits - 30) < 1e-12);
  assert.ok(Math.abs(result.volumeMl - 0.375) < 1e-12);
  assert.equal(result.stepAligned, true);
  assert.equal(result.exceedsMax, false);
});

test("calculatePenDose requires explicit manufacturer-label confirmation", () => {
  const result = Device.calculatePenDose(dosePen, 15, 1, false);
  assert.equal(result.ok, false);
  assert.match(result.error, /подтвердите маркировку/);
});

test("calculatePenDose flags a setting that does not match the pen increment and does not round it", () => {
  const result = Device.calculatePenDose(dosePen, 15.25, 1, true);
  assert.equal(result.ok, true);
  assert.equal(result.stepAligned, false);
  assert.equal(Object.hasOwn(result, "roundedUnits"), false);
});

test("calculatePenDose flags a manufacturer maximum without splitting the dose", () => {
  const result = Device.calculatePenDose({ ...dosePen, maxSingleUnits: 20 }, 15, 1, true);
  assert.equal(result.ok, true);
  assert.equal(result.exceedsMax, true);
  assert.equal(Object.hasOwn(result, "injections"), false);
});

test("calculatePenDose rejects invalid values and a target above cartridge content", () => {
  assert.equal(Device.calculatePenDose(dosePen, 0, 1, true).ok, false);
  assert.equal(Device.calculatePenDose(dosePen, 121, 1, true).ok, false);
  assert.equal(Device.calculatePenDose(dosePen, 15, 0, true).ok, false);
  assert.equal(Device.calculatePenDose({ ...dosePen, totalUnits: 0 }, 15, 1, true).ok, false);
});


const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-11-29T12:00:00Z");
const trackedPen = {
  id: "pen-a",
  pen: true,
  mg: 20,
  remainingMcg: 18000
};

test("pen forecast estimates depletion from completed records linked to the same cartridge", () => {
  const records = [
    { status: "done", stockId: "pen-a", dose: 2, unit: "мг", datetimeISO: new Date(NOW - 10 * DAY).toISOString() },
    { status: "done", vialId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW).toISOString() },
    { status: "done", stockId: "other-pen", dose: 100, unit: "мг", datetimeISO: new Date(NOW).toISOString() },
    { status: "pending", stockId: "pen-a", dose: 20, unit: "мг", datetimeISO: new Date(NOW).toISOString() },
    { status: "skipped", stockId: "pen-a", dose: 20, unit: "мг", datetimeISO: new Date(NOW).toISOString() },
    { status: "done", stockId: "pen-a", dose: 50, unit: "мг", datetimeISO: new Date(NOW + DAY).toISOString() }
  ];
  const result = Device.forecastPenStock(trackedPen, records, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.injectionCount, 2);
  assert.ok(Math.abs(result.averageDailyMg - 0.1) < 1e-12);
  assert.ok(Math.abs(result.daysRemaining - 180) < 1e-9);
  assert.equal(result.expectedEmptyAt, NOW + 180 * DAY);
});

test("pen forecast accepts mg and mcg, and reports ignored unsupported units", () => {
  const records = [
    { status: "done", stockId: "pen-a", dose: 500, unit: "мкг", datetimeISO: new Date(NOW - 2 * DAY).toISOString() },
    { status: "done", stockId: "pen-a", dose: 1, unit: "mg", datetimeISO: new Date(NOW).toISOString() },
    { status: "done", stockId: "pen-a", dose: 10, unit: "МЕ", datetimeISO: new Date(NOW).toISOString() }
  ];
  const result = Device.forecastPenStock(trackedPen, records, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.injectionCount, 2);
  assert.equal(result.ignoredUnitCount, 1);
  assert.ok(Math.abs(result.averageDailyMg - 0.5) < 1e-12);
});

test("pen forecast refuses to extrapolate from fewer than two completed linked injections", () => {
  const result = Device.forecastPenStock(trackedPen, [
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW - 2 * DAY).toISOString() }
  ], NOW);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "need-more-history");
});

test("pen forecast refuses same-day history and requires a full day of observation", () => {
  const result = Device.forecastPenStock(trackedPen, [
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW - 2 * 60 * 60 * 1000).toISOString() },
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW).toISOString() }
  ], NOW);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "need-time-span");
});

test("pen forecast excludes records older than lookback and future-dated entries", () => {
  const result = Device.forecastPenStock(trackedPen, [
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW - 31 * DAY).toISOString() },
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW + DAY).toISOString() }
  ], NOW);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "need-more-history");
});

test("pen forecast validates pen type and remaining stock boundaries", () => {
  assert.equal(Device.forecastPenStock({ ...trackedPen, pen: false }, [], NOW).reason, "not-pen");
  assert.equal(Device.forecastPenStock({ ...trackedPen, remainingMcg: 21000 }, [], NOW).reason, "invalid-stock");
  assert.equal(Device.forecastPenStock({ ...trackedPen, remainingMcg: -1 }, [], NOW).reason, "invalid-stock");
});

test("pen forecast includes stored legacy priming consumption when present", () => {
  const pen = { ...trackedPen, prime: 1, unitsPerMl: 100, waterMl: 2 };
  const result = Device.forecastPenStock(pen, [
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW - 2 * DAY).toISOString() },
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW).toISOString() }
  ], NOW);
  // The first event establishes the baseline; the second event (dose + prime) measures use.
  assert.ok(Math.abs(result.averageDailyMg - 0.55) < 1e-12);
});


test("pen forecast requires actual injection timestamps to span at least 24 hours", () => {
  const closeEventsFromEarlierDays = [
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW - 3 * DAY).toISOString() },
    { status: "done", stockId: "pen-a", dose: 1, unit: "мг", datetimeISO: new Date(NOW - 3 * DAY + 2 * 60 * 60 * 1000).toISOString() }
  ];
  const result = Device.forecastPenStock(trackedPen, closeEventsFromEarlierDays, NOW);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "need-time-span");
});
