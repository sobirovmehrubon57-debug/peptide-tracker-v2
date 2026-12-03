import test from "node:test";
import assert from "node:assert/strict";
import { Miniflare } from "miniflare";
import {
  createWebHandoffTicket,
  exchangeWebHandoffTicket,
  resolveWebSession,
  revokeWebSession
} from "../worker/web-auth.mjs";

const USER_ID = "987654321";
const MIGRATION = [
  "CREATE TABLE web_handoff_tickets (ticket_hash TEXT PRIMARY KEY NOT NULL, telegram_user_id TEXT NOT NULL, callback_query_id TEXT NOT NULL UNIQUE, created_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL, consumed_at_ms INTEGER)",
  "CREATE INDEX idx_web_handoff_user_created ON web_handoff_tickets (telegram_user_id, created_at_ms)",
  "CREATE TABLE web_sessions (session_hash TEXT PRIMARY KEY NOT NULL, telegram_user_id TEXT NOT NULL, created_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL, revoked_at_ms INTEGER)",
  "CREATE INDEX idx_web_sessions_user ON web_sessions (telegram_user_id, expires_at_ms)"
];

async function setup() {
  const mf = new Miniflare({
    modules: true,
    script: "export default { fetch() { return new Response('ok'); } };",
    d1Databases: { DB: "web-auth-tests" }
  });
  const db = await mf.getD1Database("DB");
  for (const statement of MIGRATION) await db.prepare(statement).run();
  return { mf, db };
}

test("handoff ticket creates a revocable browser session and cannot be replayed", async () => {
  const { mf, db } = await setup();
  try {
    const now = 1_800_000_000_000;
    const issued = await createWebHandoffTicket(db, USER_ID, "callback-1", now);
    assert.equal(issued.ok, true);
    assert.match(issued.token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(issued.expiresAt, now + 180_000);

    const session = await exchangeWebHandoffTicket(db, issued.token, now + 1);
    assert.ok(session);
    assert.equal(session.telegramUserId, USER_ID);
    assert.match(session.sessionToken, /^[A-Za-z0-9_-]{43}$/);

    const identity = await resolveWebSession(db, session.sessionToken, now + 2);
    assert.deepEqual(identity, { userId: USER_ID, expiresAt: session.expiresAt });

    assert.equal(await exchangeWebHandoffTicket(db, issued.token, now + 3), null, "ticket replay must fail");
    assert.equal(await revokeWebSession(db, session.sessionToken, now + 4), true);
    assert.equal(await resolveWebSession(db, session.sessionToken, now + 5), null, "revoked session must fail");
  } finally {
    await mf.dispose();
  }
});

test("expired handoff tickets cannot create sessions", async () => {
  const { mf, db } = await setup();
  try {
    const now = 1_800_000_000_000;
    const issued = await createWebHandoffTicket(db, USER_ID, "callback-expired", now);
    assert.equal(issued.ok, true);
    assert.equal(await exchangeWebHandoffTicket(db, issued.token, now + 180_000), null);
  } finally {
    await mf.dispose();
  }
});

test("duplicate Telegram callback IDs cannot mint a second handoff ticket", async () => {
  const { mf, db } = await setup();
  try {
    const now = 1_800_000_000_000;
    const first = await createWebHandoffTicket(db, USER_ID, "same-callback", now);
    const duplicate = await createWebHandoffTicket(db, USER_ID, "same-callback", now + 1);
    assert.equal(first.ok, true);
    assert.deepEqual(duplicate, { ok: false, reason: "duplicate_request" });
  } finally {
    await mf.dispose();
  }
});

test("handoff ticket issuance is rate limited per Telegram account", async () => {
  const { mf, db } = await setup();
  try {
    const now = 1_800_000_000_000;
    for (let index = 0; index < 5; index += 1) {
      const issued = await createWebHandoffTicket(db, USER_ID, "callback-" + index, now + index);
      assert.equal(issued.ok, true);
    }
    const blocked = await createWebHandoffTicket(db, USER_ID, "callback-blocked", now + 10);
    assert.deepEqual(blocked, { ok: false, reason: "rate_limited" });
  } finally {
    await mf.dispose();
  }
});
