import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../js/local-state-storage.js", import.meta.url), "utf8");
const context = { window: {} };
vm.runInNewContext(source, context);
const storageApi = context.window.PT_LOCAL_STATE_STORAGE;

const KEYS = ["peptides", "injections", "settings", "vials", "courses", "templates", "diary"];
function state(marker = "v1") {
  return {
    peptides: [{ id: marker, name: marker }],
    injections: [{ id: marker }],
    settings: { marker },
    vials: [{ id: marker }],
    courses: [{ id: marker }],
    templates: [{ id: marker, name: marker, items: [] }],
    diary: [{ id: marker, date: "2026-12-19" }]
  };
}
function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

test("writes one authoritative snapshot and keeps legacy keys readable", () => {
  const storage = memoryStorage();
  const data = state();
  assert.equal(storageApi.saveSnapshot(storage, data), true);
  assert.equal(JSON.stringify(JSON.parse(storage.getItem(storageApi.SNAPSHOT_KEY)).data, data);
  for (const field of KEYS) {
    const legacyKey = "pt_" + field;
    assert.equal(JSON.stringify(JSON.parse(storage.getItem(legacyKey)), JSON.stringify(data[field]));
    assert.equal(JSON.stringify(storageApi.load(storage, legacyKey, null), JSON.stringify(data[field]));
  }
});

test("loads an existing atomic snapshot ahead of partially updated legacy mirrors", () => {
  const data = state("committed");
  const storage = memoryStorage({
    [storageApi.SNAPSHOT_KEY]: JSON.stringify({ version: 1, data }),
    pt_peptides: JSON.stringify([{ id: "stale", name: "stale" }])
  });
  assert.equal(JSON.stringify(storageApi.load(storage, "pt_peptides", []), data.peptides);
});

test("failed snapshot write leaves the previous committed state and legacy keys intact", () => {
  const previous = state("previous");
  const storage = memoryStorage({
    [storageApi.SNAPSHOT_KEY]: JSON.stringify({ version: 1, data: previous }),
    pt_peptides: JSON.stringify(previous.peptides)
  });
  const originalSet = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (key === storageApi.SNAPSHOT_KEY) throw new Error("QuotaExceededError");
    originalSet(key, value);
  };
  assert.equal(storageApi.saveSnapshot(storage, state("next")), false);
  assert.equal(JSON.stringify(storageApi.load(storage, "pt_peptides", []), JSON.stringify(previous.peptides));
  assert.equal(JSON.stringify(JSON.parse(storage.getItem("pt_peptides")), JSON.stringify(previous.peptides));
});

test("legacy-only installations remain readable and migrate on the next save", () => {
  const legacy = state("legacy");
  const initial = {};
  for (const field of KEYS) initial["pt_" + field] = JSON.stringify(legacy[field]);
  const storage = memoryStorage(initial);
  assert.equal(JSON.stringify(storageApi.load(storage, "pt_injections", []), JSON.stringify(legacy.injections));
  assert.equal(storage.getItem(storageApi.SNAPSHOT_KEY), null);
  assert.equal(storageApi.saveSnapshot(storage, legacy), true);
  assert.equal(JSON.stringify(storageApi.load(storage, "pt_injections", []), JSON.stringify(legacy.injections));
});

test("best-effort legacy mirror failures do not invalidate a committed snapshot", () => {
  const data = state("committed");
  const storage = memoryStorage();
  const originalSet = storage.setItem.bind(storage);
  storage.setItem = (key, value) => {
    if (key === "pt_courses") throw new Error("QuotaExceededError");
    originalSet(key, value);
  };
  assert.equal(storageApi.saveSnapshot(storage, data), true);
  assert.equal(JSON.stringify(storageApi.load(storage, "pt_courses", []), data.courses);
});

test("rejects malformed snapshots and incomplete save payloads", () => {
  const storage = memoryStorage({
    [storageApi.SNAPSHOT_KEY]: JSON.stringify({ version: 9, data: state() })
  });
  assert.equal(storageApi.readSnapshot(storage), null);
  assert.equal(JSON.stringify(storageApi.load(storage, "pt_peptides", []), JSON.stringify([]));
  assert.equal(storageApi.saveSnapshot(storage, { peptides: [] }), false);
});

test("detects snapshot-only local data", () => {
  const storage = memoryStorage({
    [storageApi.SNAPSHOT_KEY]: JSON.stringify({ version: 1, data: state() })
  });
  assert.equal(storageApi.hasStoredData(storage), true);
});
