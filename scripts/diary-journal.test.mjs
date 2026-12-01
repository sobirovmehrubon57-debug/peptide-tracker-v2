import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const source = readFileSync(new URL("../js/diary-journal.js", import.meta.url), "utf8");
const sandbox = { window: {} };
runInNewContext(source, sandbox);
const journal = sandbox.window.PT_DIARY_JOURNAL;

test("editing one dated entry preserves its identity, date and unrelated historical data", () => {
  const original = [
    { id: "old-1", date: "2026-11-29", weight: 80, symptom: "old", legacyFlag: "keep" },
    { id: "today-1", date: "2026-12-01", sleep: 7 }
  ];
  const result = journal.upsert(original, "2026-12-01", { sleep: 8, mood: 4 }, "today-1", () => "unused");
  assert.equal(result.ok, true);
  assert.equal(result.entries.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(result.entries[0])), original[0]);
  assert.equal(result.entry.id, "today-1");
  assert.equal(result.entry.date, "2026-12-01");
  assert.equal(result.entry.sleep, 8);
  assert.equal(result.entry.mood, 4);
});

test("saving a new entry for an already-used date updates it instead of duplicating it", () => {
  const original = [{ id: "same-day", date: "2026-12-01", weight: 75 }];
  const result = journal.upsert(original, "2026-12-01", { weight: 74 }, null, () => "new-id");
  assert.equal(result.entries.length, 1);
  assert.equal(result.entry.id, "same-day");
  assert.equal(result.entry.weight, 74);
  assert.equal(result.created, false);
});

test("editing a missing id fails closed and leaves all records unchanged", () => {
  const original = [{ id: "kept", date: "2026-11-30", weight: 77 }];
  const result = journal.upsert(original, "2026-12-01", { weight: 70 }, "missing", () => "new-id");
  assert.equal(result.ok, false);
  assert.equal(result.entries, original);
  assert.equal(result.entries.length, 1);
});

test("deleting an entry removes only the selected id", () => {
  const original = [{ id: "one", date: "2026-11-30" }, { id: "two", date: "2026-12-01" }];
  const result = journal.remove(original, "one");
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [original[1]]);
  assert.equal(original.length, 2);
});

test("the app clears the form only after save and protects dirty drafts", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(app, /function resetDiaryForm\(\)/);
  assert.match(app, /restoreDiaryDraft\(\);/);
  assert.match(app, /window\.addEventListener\('beforeunload'/);
  assert.match(app, /data-diary-edit/);
  assert.match(app, /data-diary-delete/);
  assert.match(html, /id="d-cancel-edit"/);
  assert.match(html, /js\/diary-journal\.js/);
});
