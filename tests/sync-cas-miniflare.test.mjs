import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { Miniflare } from "miniflare";
import { reminderQueueSyncStatements } from "../worker/index.js";

const BOT_TOKEN = "123456:MINIFLARE_TEST_TOKEN";
const USER_ID = "987654321";
const APP_ORIGIN = "https://sobirovmehrubon57-debug.github.io";

async function signedInitData(userId = Number(USER_ID)) {
  const params = new URLSearchParams();
  params.set("auth_date", String(Math.floor(Date.now() / 1000)));
  params.set("query_id", "miniflare-cas-test");
  params.set("user", JSON.stringify({ id: userId }));
  const dataCheckString = [...params.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const tokenKey = await webcrypto.subtle.importKey(
    "raw", new TextEncoder().encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const secretKey = await webcrypto.subtle.sign(
    "HMAC", tokenKey, new TextEncoder().encode(BOT_TOKEN)
  );
  const validationKey = await webcrypto.subtle.importKey(
    "raw", secretKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const hash = await webcrypto.subtle.sign(
    "HMAC", validationKey, new TextEncoder().encode(dataCheckString)
  );
  params.set("hash", [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join(""));
  return params.toString();
}

function payload(injectionId, datetimeEpochMs = Date.now() + 60 * 60 * 1000) {
  return {
    v: 4,
    peptides: [],
    injections: [{
      id: injectionId,
      peptideId: "cas-test-peptide",
      status: "pending",
      datetimeEpochMs,
      datetimeISO: "2026-12-02T18:00:00",
      peptideName: "CAS test item",
      dose: 1,
      unit: "mg"
    }],
    settings: { remindersEnabled: true, reminderMinutesBefore: 15 },
    vials: [],
    courses: [],
    templates: [],
    diary: []
  };
}


async function dispatchFetchWithTimeout(mf, input, init, label) {
  const controller = new AbortController();
  let timeout;
  const timedOut = new Promise((_, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new Error(`${label} timed out after 5000ms`));
    }, 5000);
  });
  try {
    return await Promise.race([
      mf.dispatchFetch(input, { ...init, signal: controller.signal }),
      timedOut
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function splitSqlStatements(sql) {
  const statements = [];
  let statement = "";
  let quote = null;
  let lineComment = false;
  let blockComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const character = sql[i];
    const next = sql[i + 1];

    if (lineComment) {
      if (character === "\n") {
        lineComment = false;
        statement += character;
      }
      continue;
    }

    if (blockComment) {
      if (character === "*" && next === "/") {
        blockComment = false;
        i += 1;
      }
      continue;
    }

    if (quote) {
      statement += character;
      if (character === quote) {
        if (next === quote) {
          statement += next;
          i += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }

    if (character === "-" && next === "-") {
      lineComment = true;
      i += 1;
      continue;
    }
    if (character === "/" && next === "*") {
      blockComment = true;
      statement += " ";
      i += 1;
      continue;
    }
    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      statement += character;
      continue;
    }
    if (character === "[") {
      quote = "]";
      statement += character;
      continue;
    }
    if (character === ";") {
      if (statement.trim()) statements.push(statement.trim());
      statement = "";
      continue;
    }

    statement += character;
  }

  if (quote || blockComment) {
    throw new Error("Unterminated SQL quote or block comment in migration");
  }
  if (statement.trim()) statements.push(statement.trim());
  return statements;
}

test("SQL splitter preserves whitespace between tokens around block comments", () => {
  assert.deepEqual(
    splitSqlStatements("CREATE/* removed comment */TABLE example (id INTEGER);"),
    ["CREATE TABLE example (id INTEGER)"]
  );
});

test("SQL splitter keeps the expected statement counts for D1 migrations", async () => {
  const migrations = [
    ["migrations/0001_create_user_state.sql", 1],
    ["migrations/0002_add_user_state_deleted_at.sql", 1],
    ["migrations/0004_create_reminder_queue.sql", 2],
    ["migrations/0005_create_web_auth.sql", 4]
  ];

  for (const [migration, expectedCount] of migrations) {
    const sql = await readFile(path.resolve(migration), "utf8");
    const statements = splitSqlStatements(sql);
    assert.equal(statements.length, expectedCount, `${migration} statement count`);
    assert.ok(statements.every(statement => statement.length > 0), `${migration} has no empty statements`);
  }
});
async function applyMigration(db, migration, sql) {
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) {
    throw new Error(`Migration contains no SQL statements: ${migration}`);
  }

  for (const [index, statement] of statements.entries()) {
    try {
      await db.prepare(statement).run();
    } catch (error) {
      console.error("[MIGRATION-STATEMENT-FAILED]", JSON.stringify({
        migration,
        index: index + 1,
        statement
      }), error);
      throw error;
    }
  }
}

async function setup() {
  const testWranglerConfig = await readFile(path.resolve("wrangler.test.toml"), "utf8");
  const compatibilityDate = testWranglerConfig.match(/^\s*compatibility_date\s*=\s*"([^"]+)"\s*$/m)?.[1];
  if (!compatibilityDate) {
    throw new Error("wrangler.test.toml must define compatibility_date");
  }

  const mf = new Miniflare({
    modules: true,
    scriptPath: path.resolve("worker/index.js"),
    compatibilityDate,
    d1Databases: { DB: "sync-cas-tests" },
    bindings: {
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      APP_ORIGIN
    }
  });
  const db = await mf.getD1Database("DB");
  for (const migration of [
    "migrations/0001_create_user_state.sql",
    "migrations/0002_add_user_state_deleted_at.sql",
    "migrations/0004_create_reminder_queue.sql"
  ]) {
    const sql = await readFile(path.resolve(migration), "utf8");
    await applyMigration(db, migration, sql);
  }
  return { mf, db };
}


async function seedState(db, value, revision = 1) {
  await db.prepare(
    "INSERT INTO user_state (telegram_user_id, payload_json, revision, updated_at) VALUES (?1, ?2, ?3, ?4)"
  ).bind(USER_ID, JSON.stringify(value), revision, Math.floor(Date.now() / 1000)).run();
}

async function seedQueueRow(db, injectionId = "old-reminder") {
  const now = Date.now();
  await db.prepare(
    "INSERT INTO reminder_queue (telegram_user_id, injection_id, scheduled_at_ms, notify_at_ms, status, attempts, updated_at_ms) " +
    "VALUES (?1, ?2, ?3, ?4, 'sent', 1, ?5)"
  ).bind(USER_ID, injectionId, now - 1000, now - 2000, now).run();
}

async function readQueue(db) {
  const result = await db.prepare(
    "SELECT injection_id, status, attempts FROM reminder_queue WHERE telegram_user_id = ?1 ORDER BY injection_id"
  ).bind(USER_ID).all();
  return result.results;
}

function casUpdate(db, serialized, nextRevision, expectedRevision) {
  return db.prepare(
    "UPDATE user_state SET payload_json = ?1, revision = ?2, updated_at = ?3, deleted_at = NULL " +
    "WHERE telegram_user_id = ?4 AND revision = ?5"
  ).bind(serialized, nextRevision, Math.floor(Date.now() / 1000), USER_ID, expectedRevision);
}

test("A: losing CAS with a different payload has no reminder UPSERT or PRUNE side effects", async () => {
  console.log("[TEST-A] starting");
  const { mf, db } = await setup();
  try {
    const winner = payload("winner-reminder");
    const loser = payload("loser-reminder");
    const winnerJson = JSON.stringify(winner);
    const loserJson = JSON.stringify(loser);
    await seedState(db, winner, 2);
    await seedQueueRow(db);

    const results = await db.batch([
      casUpdate(db, loserJson, 2, 1),
      ...reminderQueueSyncStatements(db, USER_ID, Date.now(), 2, loserJson)
    ]);

    assert.equal(results[0].meta.changes, 0, "losing CAS must update zero rows");
    assert.deepEqual(await readQueue(db), [
      { injection_id: "old-reminder", status: "sent", attempts: 1 }
    ]);
    const stored = await db.prepare(
      "SELECT payload_json, revision FROM user_state WHERE telegram_user_id = ?1"
    ).bind(USER_ID).first();
    assert.equal(stored.payload_json, winnerJson);
    assert.equal(stored.revision, 2);
    console.log("[TEST-A] completed");
  } finally {
    await mf.dispose();
  }
});

test("B: winning CAS atomically syncs reminder queue to the accepted payload", async () => {
  console.log("[TEST-B] starting");
  const { mf, db } = await setup();
  try {
    const initial = payload("old-pending");
    const accepted = payload("accepted-pending");
    const acceptedJson = JSON.stringify(accepted);
    await seedState(db, initial, 1);
    await seedQueueRow(db);

    const results = await db.batch([
      casUpdate(db, acceptedJson, 2, 1),
      ...reminderQueueSyncStatements(db, USER_ID, Date.now(), 2, acceptedJson)
    ]);

    assert.equal(results[0].meta.changes, 1);
    assert.deepEqual(await readQueue(db), [
      { injection_id: "accepted-pending", status: "pending", attempts: 0 }
    ]);
    console.log("[TEST-B] completed");
  } finally {
    await mf.dispose();
  }
});

test("C: SQL error rolls back CAS and all reminder queue changes in the D1 batch", async () => {
  console.log("[TEST-C] starting");
  const { mf, db } = await setup();
  try {
    const initial = payload("initial-pending");
    const accepted = payload("accepted-pending");
    const acceptedJson = JSON.stringify(accepted);
    await seedState(db, initial, 1);
    await seedQueueRow(db);

    await assert.rejects(db.batch([
      casUpdate(db, acceptedJson, 2, 1),
      ...reminderQueueSyncStatements(db, USER_ID, Date.now(), 2, acceptedJson),
      db.prepare("INSERT INTO table_that_does_not_exist (value) VALUES (1)")
    ]));

    const stored = await db.prepare(
      "SELECT payload_json, revision FROM user_state WHERE telegram_user_id = ?1"
    ).bind(USER_ID).first();
    assert.equal(stored.payload_json, JSON.stringify(initial));
    assert.equal(stored.revision, 1);
    assert.deepEqual(await readQueue(db), [
      { injection_id: "old-reminder", status: "sent", attempts: 1 }
    ]);
    console.log("[TEST-C] completed");
  } finally {
    await mf.dispose();
  }
});

test("D: stale HTTP PUT returns 409 and leaves reminder queue unchanged", async () => {
  console.log("[TEST-D] starting");
  const { mf, db } = await setup();
  try {
    const accepted = payload("server-reminder");
    await seedState(db, accepted, 2);
    await seedQueueRow(db);
    const before = await readQueue(db);
    const initData = await signedInitData();

    const response = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      method: "PUT",
      headers: {
        Authorization: "tma " + initData,
        "Content-Type": "application/json",
        Origin: APP_ORIGIN
      },
      body: JSON.stringify({ revision: 1, payload: payload("stale-client-reminder") })
    }, "Test D dispatchFetch");

    assert.equal(response.status, 409);
    assert.deepEqual(await readQueue(db), before);
    console.log("[TEST-D] completed");
  } finally {
    await mf.dispose();
  }
});


test("E: concurrent devices with the same base revision produce one winner and one conflict", async () => {
  const { mf, db } = await setup();
  try {
    const initData = await signedInitData();
    const candidates = [payload("concurrent-device-a"), payload("concurrent-device-b")];
    const responses = await Promise.all(candidates.map(candidate =>
      dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
        method: "PUT",
        headers: {
          Authorization: "tma " + initData,
          "Content-Type": "application/json",
          Origin: APP_ORIGIN
        },
        body: JSON.stringify({ revision: 0, payload: candidate })
      }, "Concurrent device PUT")
    ));

    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const conflict = await responses.find(response => response.status === 409).json();
    assert.equal(conflict.error, "revision_conflict");
    assert.equal(conflict.revision, 1);

    const accepted = await responses.find(response => response.status === 200).json();
    assert.equal(accepted.revision, 1);
    const snapshot = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      headers: { Authorization: "tma " + initData, Origin: APP_ORIGIN }
    }, "Concurrent device GET");
    const stored = await snapshot.json();
    assert.equal(stored.revision, 1);
    const winnerId = stored.payload.injections[0].id;
    assert.ok(candidates.some(candidate => candidate.injections[0].id === winnerId));
    assert.deepEqual(await readQueue(db), [
      { injection_id: winnerId, status: "pending", attempts: 0 }
    ]);
  } finally {
    await mf.dispose();
  }
});

test("F: a committed PUT with a lost response is not applied twice on retry", async () => {
  const { mf, db } = await setup();
  try {
    const initData = await signedInitData();
    const candidate = payload("lost-response-reminder");
    const request = {
      method: "PUT",
      headers: {
        Authorization: "tma " + initData,
        "Content-Type": "application/json",
        Origin: APP_ORIGIN
      },
      body: JSON.stringify({ revision: 0, payload: candidate })
    };

    // The server commits, but the client discards the response as if the network dropped it.
    await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", request, "Lost response initial PUT");
    const retry = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", request, "Lost response retry");
    assert.equal(retry.status, 409);
    assert.deepEqual(await retry.json(), { error: "revision_conflict", revision: 1 });

    const read = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      headers: { Authorization: "tma " + initData, Origin: APP_ORIGIN }
    }, "Lost response reconciliation GET");
    const stored = await read.json();
    assert.equal(stored.revision, 1);
    assert.equal(stored.payload.injections[0].id, "lost-response-reminder");
    assert.deepEqual(await readQueue(db), [
      { injection_id: "lost-response-reminder", status: "pending", attempts: 0 }
    ]);
  } finally {
    await mf.dispose();
  }
});

test("G: tombstones reject stale client writes and keep deleted data deleted", async () => {
  const { mf, db } = await setup();
  try {
    const initData = await signedInitData();
    await seedState(db, payload("before-delete"), 1);
    await seedQueueRow(db, "before-delete");

    const deletion = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      method: "DELETE",
      headers: { Authorization: "tma " + initData, Origin: APP_ORIGIN }
    }, "Tombstone DELETE");
    assert.equal(deletion.status, 200);
    assert.equal((await deletion.json()).revision, 2);
    assert.deepEqual(await readQueue(db), []);

    const staleWrite = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      method: "PUT",
      headers: {
        Authorization: "tma " + initData,
        "Content-Type": "application/json",
        Origin: APP_ORIGIN
      },
      body: JSON.stringify({ revision: 1, payload: payload("stale-resurrection") })
    }, "Stale post-delete PUT");
    assert.equal(staleWrite.status, 409);
    assert.equal((await staleWrite.json()).revision, 2);

    const repeatedDelete = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      method: "DELETE",
      headers: { Authorization: "tma " + initData, Origin: APP_ORIGIN }
    }, "Idempotent tombstone DELETE");
    assert.equal(repeatedDelete.status, 200);
    assert.equal((await repeatedDelete.json()).revision, 2);

    const read = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
      headers: { Authorization: "tma " + initData, Origin: APP_ORIGIN }
    }, "Tombstone verification GET");
    const tombstone = await read.json();
    assert.equal(tombstone.payload, null);
    assert.equal(tombstone.revision, 2);
    assert.equal(tombstone.deleted, true);
    assert.deepEqual(await readQueue(db), []);
  } finally {
    await mf.dispose();
  }
});

test("H: deterministic fault sequence preserves revision, payload, and reminder invariants", async () => {
  const { mf, db } = await setup();
  try {
    const initData = await signedInitData();
    let revision = 0;
    let acceptedId = null;
    let seed = 0x5eed1234;

    for (let step = 0; step < 32; step += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const stale = revision > 0 && seed % 4 === 0;
      const expectedRevision = stale ? revision - 1 : revision;
      const candidate = payload("fault-sequence-" + step);
      const response = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
        method: "PUT",
        headers: {
          Authorization: "tma " + initData,
          "Content-Type": "application/json",
          Origin: APP_ORIGIN
        },
        body: JSON.stringify({ revision: expectedRevision, payload: candidate })
      }, "Deterministic fault sequence PUT " + step);

      if (stale) {
        assert.equal(response.status, 409, "stale write at step " + step);
        assert.equal((await response.json()).revision, revision);
      } else {
        assert.equal(response.status, 200, "current write at step " + step);
        revision += 1;
        acceptedId = candidate.injections[0].id;
        assert.equal((await response.json()).revision, revision);
      }

      const read = await dispatchFetchWithTimeout(mf, "https://example.workers.dev/api/v1/sync", {
        headers: { Authorization: "tma " + initData, Origin: APP_ORIGIN }
      }, "Deterministic fault sequence GET " + step);
      const stored = await read.json();
      assert.equal(stored.revision, revision);
      assert.equal(stored.payload.injections[0].id, acceptedId);
      assert.deepEqual(await readQueue(db), [
        { injection_id: acceptedId, status: "pending", attempts: 0 }
      ]);
    }
  } finally {
    await mf.dispose();
  }
});
