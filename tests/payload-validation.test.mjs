import test from "node:test";
import assert from "node:assert/strict";
import { validateSyncPayload } from "../worker/payload-validation.mjs";

function validPayload() {
  return {
    v: 4,
    peptides: [{ id: "pep-1", name: "Example", unit: "mg", aliases: [] }],
    injections: [{
      id: "inj-1", peptideId: "pep-1", status: "pending",
      dose: 1, unit: "mg", datetimeISO: "2026-12-19T10:00:00.000Z"
    }],
    settings: { remindersEnabled: true, reminderMinutesBefore: 15 },
    vials: [{ id: "vial-1", peptideId: "pep-1", mg: 10 }],
    courses: [{ id: "course-1", name: "Course" }],
    templates: [{ id: "template-1", name: "Template", items: [] }],
    diary: [{ id: "diary-1", date: "2026-12-19" }]
  };
}

test("accepts a complete v4 payload and empty collections", () => {
  assert.equal(validateSyncPayload(validPayload()), true);
  const empty = validPayload();
  for (const key of ["peptides", "injections", "vials", "courses", "templates", "diary"]) empty[key] = [];
  assert.equal(validateSyncPayload(empty), true);
});

test("rejects invalid roots, versions, and required settings", () => {
  for (const value of [null, [], "payload", { ...validPayload(), v: 3 },
    { ...validPayload(), settings: [] }, { ...validPayload(), settings: null },
    { ...validPayload(), settings: { remindersEnabled: "yes", reminderMinutesBefore: 15 } },
    { ...validPayload(), settings: { remindersEnabled: true, reminderMinutesBefore: "15" } }]) {
    assert.equal(validateSyncPayload(value), false);
  }
});

test("rejects missing or non-array collections", () => {
  for (const key of ["peptides", "injections", "vials", "courses", "templates", "diary"]) {
    const payload = validPayload();
    delete payload[key];
    assert.equal(validateSyncPayload(payload), false, key + " missing");
    assert.equal(validateSyncPayload({ ...validPayload(), [key]: {} }), false, key + " wrong type");
  }
});

test("rejects non-object records, missing IDs, and duplicate IDs within each collection", () => {
  for (const key of ["peptides", "injections", "vials", "courses", "templates", "diary"]) {
    const payload = validPayload();
    payload[key] = [null];
    assert.equal(validateSyncPayload(payload), false, key + " null record");
    const missingId = validPayload();
    missingId[key] = [{ name: "legacy" }];
    assert.equal(validateSyncPayload(missingId), false, key + " missing ID");
    const duplicate = validPayload();
    const validRecord = validPayload()[key][0];
    duplicate[key] = [{ ...validRecord, id: "same" }, { ...validRecord, id: "same" }];
    assert.equal(validateSyncPayload(duplicate), false, key + " duplicate ID");
  }
});

test("validates peptide and injection field types, dates, status and consumables", () => {
  const cases = [
    payload => { payload.peptides[0].name = " "; },
    payload => { payload.peptides[0].unit = 5; },
    payload => { payload.peptides[0].halfLifeHours = "12"; },
    payload => { payload.injections[0].peptideId = null; },
    payload => { payload.injections[0].dose = "1"; },
    payload => { payload.injections[0].status = "unknown"; },
    payload => { payload.injections[0].datetimeISO = "not-a-date"; },
    payload => { payload.injections[0].consumables = [{ stockId: "s1", quantity: 1 }, { stockId: "s1", quantity: 2 }]; }
  ];
  for (const mutate of cases) {
    const payload = validPayload();
    mutate(payload);
    assert.equal(validateSyncPayload(payload), false);
  }
});

test("validates vial fields and collection-specific required fields", () => {
  const cases = [
    payload => { payload.vials[0].mg = 0; },
    payload => { payload.vials[0].remainingMcg = 20000; },
    payload => { payload.vials[0].pen = "yes"; },
    payload => { payload.vials[0].maxWindowUnits = 100; payload.vials[0].penCapacityUnits = 50; },
    payload => { payload.vials[0] = { id: "supply", kind: "supply", name: "Syringes", quantity: -1, unit: "pcs" }; },
    payload => { payload.courses[0].name = null; },
    payload => { payload.templates[0].items = {}; },
    payload => { payload.diary[0].date = "2026-02-30"; },
    payload => { payload.diary[0].date = "19.12.2026"; }
  ];
  for (const mutate of cases) {
    const payload = validPayload();
    mutate(payload);
    assert.equal(validateSyncPayload(payload), false);
  }
});

test("does not mutate accepted payload objects", () => {
  const payload = validPayload();
  const before = JSON.stringify(payload);
  assert.equal(validateSyncPayload(payload), true);
  assert.equal(JSON.stringify(payload), before);
});
