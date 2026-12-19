import test from "node:test";
import assert from "node:assert/strict";
import { validateSyncPayload } from "../worker/payload-validation.mjs";

function validPayload() {
  return {
    v: 4,
    peptides: [{ id: "pep-1", name: "Example", aliases: [] }],
    injections: [{ id: "inj-1", status: "pending", dose: 1, unit: "mg" }],
    settings: {},
    vials: [{ id: "vial-1" }],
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

test("rejects invalid roots, versions, and settings", () => {
  for (const value of [null, [], "payload", { ...validPayload(), v: 3 },
    { ...validPayload(), settings: [] }, { ...validPayload(), settings: null }]) {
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
    duplicate[key] = [{ id: "same" }, { id: "same" }];
    assert.equal(validateSyncPayload(duplicate), false, key + " duplicate ID");
  }
});

test("validates the collection fields already required by backup validation", () => {
  const cases = [
    payload => { payload.peptides[0].name = " "; },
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
