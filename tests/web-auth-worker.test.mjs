import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { Miniflare } from "miniflare";
import { createWebHandoffTicket } from "../worker/web-auth.mjs";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const APP_ORIGIN = "https://peptide-tracker-frontend-staging.example.workers.dev";
const USER_ID = "987654321";

async function applyMigration(db, file) {
  const sql = await readFile(path.resolve(file), "utf8");
  for (const statement of sql.split(";").map(value => value.trim()).filter(Boolean)) {
    await db.prepare(statement).run();
  }
}

async function setup() {
  const mf = new Miniflare({
    modules: true,
    scriptPath: path.resolve("worker/index.js"),
    compatibilityDate: "2026-08-06",
    d1Databases: { DB: "web-auth-worker-tests" },
    bindings: { APP_ORIGIN, TELEGRAM_BOT_TOKEN: "test-token" }
  });
  const db = await mf.getD1Database("DB");
  for (const migration of [
    "migrations/0001_create_user_state.sql",
    "migrations/0002_add_user_state_deleted_at.sql",
    "migrations/0004_create_reminder_queue.sql",
    "migrations/0005_create_web_auth.sql"
  ]) await applyMigration(db, migration);
  return { mf, db };
}

function validPayload() {
  return {
    v: 4,
    peptides: [],
    injections: [],
    settings: { remindersEnabled: true, reminderMinutesBefore: 15 },
    vials: [],
    courses: [],
    templates: [],
    diary: []
  };
}

test("web handoff creates a session without migrating or mutating Telegram data", async () => {
  const { mf, db } = await setup();
  try {
    const now = Date.now();
    const issued = await createWebHandoffTicket(db, USER_ID, "worker-test-callback", now);
    assert.equal(issued.ok, true);

    const rejectedOrigin = await mf.dispatchFetch("https://api.example/api/v1/web-auth/exchange", {
      method: "POST",
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: issued.token })
    });
    assert.equal(rejectedOrigin.status, 403);

    const before = await db.prepare("SELECT COUNT(*) AS count FROM user_state").first();
    assert.equal(Number(before.count), 0, "ticket issuance/exchange must not create or migrate user_state");

    const exchange = await mf.dispatchFetch("https://api.example/api/v1/web-auth/exchange", {
      method: "POST",
      headers: { Origin: APP_ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: issued.token })
    });
    assert.equal(exchange.status, 200);
    assert.equal(exchange.headers.get("Access-Control-Allow-Origin"), APP_ORIGIN);
    assert.equal(exchange.headers.get("Access-Control-Allow-Credentials"), "true");
    const cookieHeader = exchange.headers.get("Set-Cookie");
    assert.match(cookieHeader, /pt_web_session=/);
    assert.match(cookieHeader, /HttpOnly/);
    assert.match(cookieHeader, /Secure/);
    assert.match(cookieHeader, /SameSite=Lax/);
    const cookie = cookieHeader.split(";")[0];

    const session = await mf.dispatchFetch("https://api.example/api/v1/web-auth/session", {
      headers: { Origin: APP_ORIGIN, Cookie: cookie }
    });
    assert.deepEqual(await session.json(), { authenticated: true });

    const emptyState = await mf.dispatchFetch("https://api.example/api/v1/sync", {
      headers: { Origin: APP_ORIGIN, Cookie: cookie }
    });
    assert.equal(emptyState.status, 200);
    assert.deepEqual(await emptyState.json(), { payload: null, revision: 0, updatedAt: null, deleted: false });

    const csrfWrite = await mf.dispatchFetch("https://api.example/api/v1/sync", {
      method: "PUT",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ revision: 0, payload: validPayload() })
    });
    assert.equal(csrfWrite.status, 403, "cookie-authenticated writes without the exact Origin must fail");

    const payload = validPayload();
    const write = await mf.dispatchFetch("https://api.example/api/v1/sync", {
      method: "PUT",
      headers: { Origin: APP_ORIGIN, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ revision: 0, payload })
    });
    assert.equal(write.status, 200);
    assert.equal((await write.json()).revision, 1);

    const read = await mf.dispatchFetch("https://api.example/api/v1/sync", {
      headers: { Origin: APP_ORIGIN, Cookie: cookie }
    });
    const snapshot = await read.json();
    assert.equal(snapshot.revision, 1);
    assert.deepEqual(snapshot.payload, payload);

    const stored = await db.prepare(
      "SELECT telegram_user_id, revision, payload_json FROM user_state WHERE telegram_user_id = ?1"
    ).bind(USER_ID).first();
    assert.equal(stored.telegram_user_id, USER_ID);
    assert.equal(stored.revision, 1);
    assert.deepEqual(JSON.parse(stored.payload_json), payload);


    const invalidPayload = validPayload();
    const duplicateInjection = {
      id: "duplicate", peptideId: "pep-test", dose: 1, unit: "mg",
      datetimeISO: "2026-12-19T10:00:00.000Z", status: "pending"
    };
    invalidPayload.injections = [duplicateInjection, { ...duplicateInjection }];
    const invalidWrite = await mf.dispatchFetch("https://api.example/api/v1/sync", {
      method: "PUT",
      headers: { Origin: APP_ORIGIN, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ revision: 1, payload: invalidPayload })
    });
    assert.equal(invalidWrite.status, 400, "invalid nested records must be rejected before persistence");
    const afterInvalidWrite = await db.prepare(
      "SELECT revision, payload_json FROM user_state WHERE telegram_user_id = ?1"
    ).bind(USER_ID).first();
    assert.equal(afterInvalidWrite.revision, 1, "invalid payload must not advance the revision");
    assert.deepEqual(JSON.parse(afterInvalidWrite.payload_json), payload, "invalid payload must not mutate stored data");

    const logout = await mf.dispatchFetch("https://api.example/api/v1/web-auth/logout", {
      method: "POST",
      headers: { Origin: APP_ORIGIN, Cookie: cookie }
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("Set-Cookie"), /Max-Age=0/);

    const afterLogout = await mf.dispatchFetch("https://api.example/api/v1/web-auth/session", {
      headers: { Origin: APP_ORIGIN, Cookie: cookie }
    });
    assert.deepEqual(await afterLogout.json(), { authenticated: false });
    const deniedSync = await mf.dispatchFetch("https://api.example/api/v1/sync", {
      headers: { Origin: APP_ORIGIN, Cookie: cookie }
    });
    assert.equal(deniedSync.status, 401);

    const replay = await mf.dispatchFetch("https://api.example/api/v1/web-auth/exchange", {
      method: "POST",
      headers: { Origin: APP_ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: issued.token })
    });
    assert.equal(replay.status, 401, "a handoff ticket cannot be exchanged twice");

    const finalState = await db.prepare(
      "SELECT telegram_user_id, revision FROM user_state WHERE telegram_user_id = ?1"
    ).bind(USER_ID).first();
    assert.deepEqual(finalState, { telegram_user_id: USER_ID, revision: 1 });
  } finally {
    await mf.dispose();
  }
});
