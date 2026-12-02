import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createHash, webcrypto } from "node:crypto";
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
      if (character === "\\n") {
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
      } else if (character === "\\\\" && quote !== "]" && next) {
        statement += next;
        i += 1;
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

async function applyMigration(db, migration, sql) {
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) {
    throw new Error(`Migration contains no SQL statements: ${migration}`);
  }

  for (const [index, statement] of statements.entries()) {
    console.log("[MIGRATION-STATEMENT]", JSON.stringify({
      migration,
      index: index + 1,
      count: statements.length,
      head: statement.slice(0, 60)
    }));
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
    console.log("[MIGRATION-INPUT]", JSON.stringify({
      migration,
      length: sql.length,
      bytes: Buffer.byteLength(sql, "utf8"),
      head: sql.slice(0, 80),
      tail: sql.slice(-80),
      codes60to90: [...sql.slice(60, 90)].map(character => character.charCodeAt(0)),
      sha256: createHash("sha256").update(sql).digest("hex")
    }));
    await applyMigration(db, migration, sql);
  }
  return { mf, db };
}


test("diagnostic: compare literal D1 exec with migration-file SQL", async () => {
  console.log("[EXEC-DIAG] starting");
  const testWranglerConfig = await readFile(path.resolve("wrangler.test.toml"), "utf8");
  const compatibilityDate = testWranglerConfig.match(/^\s*compatibility_date\s*=\s*"([^"]+)"\s*$/m)?.[1];
  if (!compatibilityDate) throw new Error("wrangler.test.toml must define compatibility_date");

  const makeMiniflare = () => new Miniflare({
    modules: true,
    scriptPath: path.resolve("worker/index.js"),
    compatibilityDate,
    d1Databases: { DB: "sync-cas-diagnostic" },
    bindings: { TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN }
  });
  const mf = makeMiniflare();
  try {
    const db = await mf.getD1Database("DB");
    const literalExec = "CREATE TABLE IF NOT EXISTS exec_literal_probe (id TEXT PRIMARY KEY);";
    try {
      await db.exec(literalExec);
      console.log("[EXEC-DIAG] literal exec: PASS");
    } catch (error) {
      console.log("[EXEC-DIAG] literal exec: FAIL", String(error));
    }

    const literalPrepare = "CREATE TABLE IF NOT EXISTS prepare_literal_probe (id TEXT PRIMARY KEY);";
    try {
      await db.prepare(literalPrepare).run();
      console.log("[EXEC-DIAG] literal prepare/run: PASS");
    } catch (error) {
      console.log("[EXEC-DIAG] literal prepare/run: FAIL", String(error));
    }

    const migrations = [
      "migrations/0001_create_user_state.sql",
      "migrations/0002_add_user_state_deleted_at.sql",
      "migrations/0004_create_reminder_queue.sql"
    ];
    for (const migration of migrations) {
      const sql = await readFile(path.resolve(migration), "utf8");
      const details = {
        migration,
        length: sql.length,
        bytes: Buffer.byteLength(sql, "utf8"),
        head: sql.slice(0, 80),
        tail: sql.slice(-80),
        codes60to90: [...sql.slice(60, 90)].map(character => character.charCodeAt(0)),
        sha256: createHash("sha256").update(sql).digest("hex")
      };
      console.log("[EXEC-DIAG] migration input", JSON.stringify(details));

      const isolatedMf = makeMiniflare();
      try {
        const isolatedDb = await isolatedMf.getD1Database("DB");
        if (migration.endsWith("0002_add_user_state_deleted_at.sql")) {
          await isolatedDb.exec("CREATE TABLE user_state (telegram_user_id TEXT PRIMARY KEY NOT NULL);");
        }
        try {
          await isolatedDb.exec(sql);
          console.log("[EXEC-DIAG] migration exec: PASS", migration);
        } catch (error) {
          console.log("[EXEC-DIAG] migration exec: FAIL", migration, String(error));
        }
      } finally {
        await isolatedMf.dispose();
      }
    }
  } finally {
    await mf.dispose();
  }
  console.log("[EXEC-DIAG] completed");
});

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
