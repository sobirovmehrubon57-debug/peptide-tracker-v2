import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import Worker, { verifyTelegramInitData } from "../worker/index.js";

const BOT_TOKEN = "123456:TEST_TOKEN_FOR_UNIT_TESTS_ONLY";
const NOW = 1_800_000_000;

async function signedInitData(user, authDate = NOW) {
  const params = new URLSearchParams();
  params.set("auth_date", String(authDate));
  params.set("query_id", "AAEAAExample");
  params.set("user", JSON.stringify(user));

  const dataCheckString = [...params.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");

  const tokenKey = await webcrypto.subtle.importKey(
    "raw",
    new TextEncoder().encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const secretKey = await webcrypto.subtle.sign(
    "HMAC",
    tokenKey,
    new TextEncoder().encode(BOT_TOKEN)
  );
  const validationKey = await webcrypto.subtle.importKey(
    "raw",
    secretKey,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const hash = await webcrypto.subtle.sign(
    "HMAC",
    validationKey,
    new TextEncoder().encode(dataCheckString)
  );
  params.set("hash", [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join(""));
  return params.toString();
}

function createMemoryDb(initialRow) {
  let row = initialRow ? { ...initialRow } : null;
  return {
    get row() { return row && { ...row }; },
    async batch(statements) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes("SELECT payload_json")) return row ? { ...row } : null;
          if (sql.includes("SELECT revision")) return row ? { revision: row.revision } : null;
          throw new Error("Unexpected first() query: " + sql);
        },
        async run() {
          if (sql.includes("INSERT INTO reminder_queue") || sql.includes("DELETE FROM reminder_queue")) {
            return { meta: { changes: 0 } };
          }
          if (sql.includes("UPDATE user_state SET payload_json = '{}'")) {
            const [revision, updatedAt, userId, expectedRevision] = values;
            if (!row || row.telegram_user_id !== userId || row.revision !== expectedRevision) {
              return { meta: { changes: 0 } };
            }
            row = { ...row, payload_json: "{}", revision, updated_at: updatedAt, deleted_at: updatedAt };
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO user_state") && sql.includes("deleted_at")) {
            const [userId, updatedAt] = values;
            if (row) return { meta: { changes: 0 } };
            row = { telegram_user_id: userId, payload_json: "{}", revision: 1, updated_at: updatedAt, deleted_at: updatedAt };
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE user_state SET payload_json = ?1")) {
            const [payload, revision, updatedAt, userId, expectedRevision] = values;
            if (!row || row.telegram_user_id !== userId || row.revision !== expectedRevision) {
              return { meta: { changes: 0 } };
            }
            row = { ...row, payload_json: payload, revision, updated_at: updatedAt, deleted_at: null };
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO user_state")) {
            const [userId, payload, revision, updatedAt] = values;
            if (row) return { meta: { changes: 0 } };
            row = { telegram_user_id: userId, payload_json: payload, revision, updated_at: updatedAt, deleted_at: null };
            return { meta: { changes: 1 } };
          }
          throw new Error("Unexpected run() query: " + sql);
        }
      };
    }
  };
}

test("accepts valid signed Telegram initData and returns the numeric ID as text", async () => {
  const initData = await signedInitData({ id: 987654321, first_name: "Test" });
  const result = await verifyTelegramInitData(initData, BOT_TOKEN, NOW);
  assert.deepEqual(result, { userId: "987654321" });
});

test("rejects tampered Telegram initData", async () => {
  const initData = await signedInitData({ id: 987654321, first_name: "Test" });
  const tampered = initData.replace("first_name", "last_name");
  assert.equal(await verifyTelegramInitData(tampered, BOT_TOKEN, NOW), null);
});

test("rejects expired Telegram initData", async () => {
  const initData = await signedInitData({ id: 987654321 }, NOW - 86401);
  assert.equal(await verifyTelegramInitData(initData, BOT_TOKEN, NOW), null);
});

test("rejects initData with duplicate keys or an invalid user", async () => {
  const duplicate = (await signedInitData({ id: 987654321 })) + "&auth_date=" + NOW;
  assert.equal(await verifyTelegramInitData(duplicate, BOT_TOKEN, NOW), null);
  const noUser = await signedInitData({});
  assert.equal(await verifyTelegramInitData(noUser, BOT_TOKEN, NOW), null);
});

test("health endpoint confirms the D1 binding is reachable", async () => {
  const db = {
    prepare() {
      return { first: async () => ({ ok: 1 }) };
    }
  };
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/health"),
    { DB: db, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "peptide-tracker-api",
    database: "connected"
  });
});

test("sync endpoint requires Telegram authentication", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync"),
    { APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "telegram_auth_required" });
});

test("CORS preflight allows the authenticated account deletion method", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", {
      method: "OPTIONS",
      headers: { Origin: "https://sobirovmehrubon57-debug.github.io" }
    }),
    { APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(response.status, 204);
  assert.match(response.headers.get("Access-Control-Allow-Methods"), /DELETE/);
});

test("rejects browser requests from an unapproved origin", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/health", {
      headers: { Origin: "https://not-the-app.example" }
    }),
    { APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(response.status, 403);
});

test("DELETE sync endpoint requires Telegram authentication", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", { method: "DELETE" }),
    { APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io", DB: createMemoryDb() }
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "telegram_auth_required" });
});

test("DELETE writes an account tombstone without retaining the user's payload", async () => {
  const userId = "987654321";
  const db = createMemoryDb({
    telegram_user_id: userId,
    payload_json: JSON.stringify({ v: 4, privateNote: "private test record" }),
    revision: 7,
    updated_at: NOW,
    deleted_at: null
  });
  const initData = await signedInitData({ id: Number(userId) }, Math.floor(Date.now() / 1000));
  const headers = { Authorization: "tma " + initData, Origin: "https://sobirovmehrubon57-debug.github.io" };

  const deleted = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", { method: "DELETE", headers }),
    { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(deleted.status, 200);
  const deleteResult = await deleted.json();
  assert.equal(deleteResult.deleted, true);
  assert.equal(deleteResult.revision, 8);
  assert.equal(db.row.payload_json, "{}");
  assert.ok(db.row.deleted_at);
  assert.equal(db.row.payload_json.includes("private test record"), false);

  const readBack = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", { headers }),
    { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(readBack.status, 200);
  assert.deepEqual(await readBack.json(), {
    payload: null,
    revision: 8,
    updatedAt: db.row.updated_at,
    deleted: true
  });
});

test("DELETE creates an idempotent tombstone when the account had no D1 row", async () => {
  const db = createMemoryDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const headers = { Authorization: "tma " + initData };

  const first = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", { method: "DELETE", headers }),
    { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(first.status, 200);
  assert.equal((await first.json()).revision, 1);

  const second = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", { method: "DELETE", headers }),
    { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(second.status, 200);
  assert.equal((await second.json()).revision, 1);
});

test("a fresh PUT reactivates a tombstoned user state only at the tombstone revision", async () => {
  const db = createMemoryDb({
    telegram_user_id: "987654321",
    payload_json: "{}",
    revision: 4,
    updated_at: NOW,
    deleted_at: NOW
  });
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const headers = { Authorization: "tma " + initData, "Content-Type": "application/json" };
  const payload = {
    v: 4, peptides: [], injections: [],
    settings: { remindersEnabled: true, reminderMinutesBefore: 15 },
    vials: [], courses: [], templates: [], diary: []
  };

  const stale = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", {
      method: "PUT", headers, body: JSON.stringify({ revision: 0, payload })
    }),
    { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(stale.status, 409);

  const fresh = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync", {
      method: "PUT", headers, body: JSON.stringify({ revision: 4, payload })
    }),
    { DB: db, TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(fresh.status, 200);
  assert.equal(db.row.deleted_at, null);
  assert.equal(JSON.parse(db.row.payload_json).v, 4);
});


test("Telegram webhook rejects requests without the configured secret", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/telegram/webhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: { text: "/start", chat: { id: 123 } } })
    }),
    { TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret" }
  );
  assert.equal(response.status, 401);
});

test("Telegram webhook replies to /start with the existing Mini App URL", async () => {
  const originalFetch = globalThis.fetch;
  let telegramRequest;
  globalThis.fetch = async (url, options) => {
    telegramRequest = { url: String(url), options };
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/telegram/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": "test-webhook-secret"
        },
        body: JSON.stringify({
          update_id: 1,
          message: { text: "/start@my_peptide_tracker_bot", chat: { id: 123456, type: "private" } }
        })
      }),
      {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret",
        WEB_APP_ENTRY_ENABLED: "true"
      }
    );

    assert.equal(response.status, 200);
    assert.equal(await response.text(), "OK");
    assert.equal(telegramRequest.url, "https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage");
    const payload = JSON.parse(telegramRequest.options.body);
    assert.equal(payload.chat_id, 123456);
    assert.match(payload.text, /👋 Добро пожаловать в Peptide Tracker/);
    assert.match(payload.text, /Твой персональный помощник для учёта приёма, самочувствия и отслеживания динамики/);
    assert.match(payload.text, /https:\/\/t\.me\/\+HZvVvDs5bfs2NTky/);
    assert.match(payload.text, /не заменяет медицинскую консультацию/);
    assert.equal(
      payload.reply_markup.inline_keyboard[0][0].web_app.url,
      "https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/"
    );
    assert.deepEqual(payload.reply_markup.inline_keyboard[2][0], {
      text: "📢 Наш канал",
      url: "https://t.me/+HZvVvDs5bfs2NTky"
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Telegram webhook acknowledges unrelated updates without sending a message", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response("{}", { status: 200 });
  };

  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/telegram/webhook", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": "test-webhook-secret" },
        body: JSON.stringify({ message: { text: "hello", chat: { id: 123456 } } })
      }),
      {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret"
      }
    );
    assert.equal(response.status, 200);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("Telegram setup endpoint requires the setup secret", async () => {
  const response = await Worker.fetch(
    new Request("https://peptide-tracker-api.example.workers.dev/telegram/setup", {
      method: "POST"
    }),
    {
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret"
    }
  );
  assert.equal(response.status, 401);
});

test("Telegram setup registers the webhook using the configured Telegram secret", async () => {
  const originalFetch = globalThis.fetch;
  let telegramRequest;
  globalThis.fetch = async (url, options) => {
    telegramRequest = { url: String(url), options };
    return new Response(JSON.stringify({ ok: true, result: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  try {
    const response = await Worker.fetch(
      new Request("https://peptide-tracker-api.example.workers.dev/telegram/setup", {
        method: "POST",
        headers: { "X-Telegram-Setup-Secret": "test-webhook-secret" }
      }),
      {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret"
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      ok: true,
      webhook: "https://peptide-tracker-api.example.workers.dev/telegram/webhook"
    });
    assert.equal(
      telegramRequest.url,
      "https://api.telegram.org/bot" + BOT_TOKEN + "/setWebhook"
    );
    const payload = JSON.parse(telegramRequest.options.body);
    assert.equal(payload.url, "https://peptide-tracker-api.example.workers.dev/telegram/webhook");
    assert.equal(payload.secret_token, "test-webhook-secret");
    assert.deepEqual(payload.allowed_updates, ["message", "callback_query"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("admin overview denies a valid Telegram user who is not in the server allowlist", async () => {
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", {
      headers: { Authorization: "tma " + initData }
    }),
    {
      DB: createMemoryDb(),
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "111111111",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "admin_access_required" });
});

test("admin overview fails closed when more than one admin ID is configured", async () => {
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", {
      headers: { Authorization: "tma " + initData }
    }),
    {
      DB: createAnalyticsDb(),
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "987654321, 111111111",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "admin_access_required" });
});

test("admin overview rejects requests without valid Telegram initData", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview"),
    {
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "987654321",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );
  assert.equal(response.status, 401);
});


function createAnalyticsDb() {
  const users = new Map();
  const events = [];
  return {
    users,
    events,
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes("AS returning_users")) {
            const [windowStart, windowEnd] = values;
            const activeUsers = new Set(events
              .filter(event => event.event_name === "app_open" && event.created_at >= windowStart && event.created_at < windowEnd)
              .map(event => event.user_hash));
            const returningUsers = [...activeUsers].filter(userHash => events.some(current =>
              current.user_hash === userHash && current.event_name === "app_open" &&
              current.created_at >= windowStart && current.created_at < windowEnd &&
              events.some(prior => prior.user_hash === userHash && prior.event_name === "app_open" &&
                Math.floor(prior.created_at / 86400) < Math.floor(current.created_at / 86400))
            )).length;
            return { returning_users: returningUsers, active_users: activeUsers.size };
          }
          if (sql.includes("AS eligible")) {
            const [startOffset, endOffset, eligibleBefore] = values;
            const eligibleUsers = [...users.values()].filter(user => user.first_seen <= eligibleBefore);
            const retained = eligibleUsers.filter(user => events.some(event =>
              event.user_hash === user.user_hash &&
              event.event_name === "app_open" &&
              event.created_at >= user.first_seen + startOffset &&
              event.created_at < user.first_seen + endOffset
            )).length;
            return { eligible: eligibleUsers.length, retained };
          }
          if (sql.includes("AS event_count")) {
            return {
              event_count: events.length,
              latest_event: events.length ? Math.max(...events.map(event => event.created_at)) : null
            };
          }
          if (sql.includes("COUNT(*) AS count FROM analytics_users")) {
            if (sql.includes("WHERE last_seen")) {
              const cutoff = values[0];
              return { count: [...users.values()].filter(user => user.last_seen >= cutoff).length };
            }
            if (sql.includes("WHERE first_seen")) {
              const cutoff = values[0];
              return { count: [...users.values()].filter(user => user.first_seen >= cutoff).length };
            }
            return { count: users.size };
          }
          throw new Error("Unexpected analytics first() query: " + sql);
        },
        async all() {
          const cutoff = values[0];
          if (sql.includes("GROUP BY date(created_at, 'unixepoch'), event_name")) {
            const counts = new Map();
            for (const event of events) {
              if (event.created_at < cutoff || !event.event_name.startsWith("screen_")) continue;
              const day = new Date(event.created_at * 1000).toISOString().slice(0, 10);
              const key = day + "|" + event.event_name;
              const current = counts.get(key) || { day, event_name: event.event_name, count: 0, users: new Set() };
              current.count += 1;
              current.users.add(event.user_hash);
              counts.set(key, current);
            }
            return {
              results: [...counts.values()]
                .map(value => ({ day: value.day, event_name: value.event_name, count: value.count, users: value.users.size }))
                .sort((a, b) => b.day.localeCompare(a.day) || b.count - a.count)
            };
          }
          if (sql.includes("GROUP BY date(created_at")) {
            const counts = new Map();
            for (const event of events) {
              if (event.event_name !== "app_open" || event.created_at < cutoff) continue;
              const day = new Date(event.created_at * 1000).toISOString().slice(0, 10);
              counts.set(day, (counts.get(day) || new Set()).add(event.user_hash));
            }
            return { results: [...counts].map(([day, hashes]) => ({ day, active_users: hashes.size })) };
          }
          if (sql.includes("GROUP BY date(first_seen")) {
            const counts = new Map();
            for (const user of users.values()) {
              if (user.first_seen < cutoff) continue;
              const day = new Date(user.first_seen * 1000).toISOString().slice(0, 10);
              counts.set(day, (counts.get(day) || 0) + 1);
            }
            return { results: [...counts].map(([day, new_users]) => ({ day, new_users })) };
          }
          if (sql.includes("FROM analytics_events")) {
            const counts = new Map();
            const sectionOnly = sql.includes("event_name LIKE 'screen_%'");
            for (const event of events) {
              if (event.created_at < cutoff || (sectionOnly && !event.event_name.startsWith("screen_"))) continue;
              const current = counts.get(event.event_name) || { count: 0, users: new Set() };
              current.count += 1;
              current.users.add(event.user_hash);
              counts.set(event.event_name, current);
            }
            return {
              results: [...counts]
                .map(([event_name, value]) => ({ event_name, count: value.count, users: value.users.size }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 10)
            };
          }
          throw new Error("Unexpected analytics all() query: " + sql);
        },
        async run() {
          if (sql.includes("INSERT INTO analytics_users")) {
            const [user_hash, first_seen] = values;
            const existing = users.get(user_hash);
            users.set(user_hash, existing ? { ...existing, last_seen: first_seen } : { user_hash, first_seen, last_seen: first_seen });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO analytics_events")) {
            const [user_hash, event_name, created_at] = values;
            events.push({ user_hash, event_name, created_at });
            return { meta: { changes: 1 } };
          }
          throw new Error("Unexpected analytics run() query: " + sql);
        }
      };
    },
    async batch(statements) {
      for (const statement of statements) await statement.run();
      return [];
    }
  };
}

test("analytics event stores only an allowlisted event and a pseudonymous user key", async () => {
  const db = createAnalyticsDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/analytics/event", {
      method: "POST",
      headers: { Authorization: "tma " + initData, "Content-Type": "application/json" },
      body: JSON.stringify({ event: "screen_history", privateNote: "must not be stored" })
    }),
    {
      DB: db,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );
  assert.equal(response.status, 202);
  assert.equal(db.users.size, 1);
  assert.equal(db.events.length, 1);
  assert.equal(db.events[0].event_name, "screen_history");
  assert.equal(db.events[0].user_hash.length, 64);
  assert.equal(JSON.stringify([...db.users.values(), ...db.events]).includes("987654321"), false);
  assert.equal(JSON.stringify([...db.users.values(), ...db.events]).includes("must not be stored"), false);
});

test("analytics event rejects arbitrary event names", async () => {
  const db = createAnalyticsDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/analytics/event", {
      method: "POST",
      headers: { Authorization: "tma " + initData, "Content-Type": "application/json" },
      body: JSON.stringify({ event: "injection_dose_recorded" })
    }),
    {
      DB: db,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );
  assert.equal(response.status, 400);
  assert.equal(db.users.size, 0);
  assert.equal(db.events.length, 0);
});

test("admin overview returns aggregate metrics only to the allowlisted Telegram ID", async () => {
  const db = createAnalyticsDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const headers = { Authorization: "tma " + initData };
  const env = {
    DB: db,
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    ADMIN_TELEGRAM_IDS: "987654321",
    ANALYTICS_HASH_SECRET: "x".repeat(48),
    APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
  };
  const eventResponse = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/analytics/event", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ event: "app_open" })
    }),
    env
  );
  assert.equal(eventResponse.status, 202);

  for (const event of ["screen_catalog", "screen_catalog", "screen_history", "screen_settings"]) {
    const sectionResponse = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/analytics/event", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ event })
      }),
      env
    );
    assert.equal(sectionResponse.status, 202);
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const cohortFirstSeen = nowSeconds - 40 * 86400;
  db.users.set("returning-user-hash", {
    user_hash: "returning-user-hash",
    first_seen: cohortFirstSeen,
    last_seen: nowSeconds - 2.5 * 86400
  });
  db.events.push(
    { user_hash: "returning-user-hash", event_name: "app_open", created_at: cohortFirstSeen },
    { user_hash: "returning-user-hash", event_name: "app_open", created_at: cohortFirstSeen + 1.5 * 86400 },
    { user_hash: "returning-user-hash", event_name: "app_open", created_at: cohortFirstSeen + 7.5 * 86400 },
    { user_hash: "returning-user-hash", event_name: "app_open", created_at: nowSeconds - 2.5 * 86400 }
  );
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", { headers }),
    env
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.users.total, 2);
  assert.equal(result.users.activeDay, 1);
  assert.equal(result.users.activeWeek, 2);
  assert.equal(result.users.activeMonth, 2);
  assert.deepEqual(result.sectionDailySeries.map(item => [item.event_name, item.count, item.users]), [
    ["screen_catalog", 2, 1],
    ["screen_history", 1, 1],
    ["screen_settings", 1, 1]
  ]);
  assert.ok(result.sectionDailySeries.every(item => /^\d{4}-\d{2}-\d{2}$/.test(item.day)));
  assert.equal(result.dailySeries.length, 30);
  assert.ok(result.dailySeries.every(point => typeof point.activeUsers === "number" && typeof point.newUsers === "number"));
  assert.deepEqual(result.retention.day1, { eligible: 1, retained: 1, rate: 100 });
  assert.deepEqual(result.retention.day7, { eligible: 1, retained: 1, rate: 100 });
  assert.deepEqual(result.returningVisits.last7Days, { returningUsers: 1, activeUsers: 2, rate: 50 });
  assert.deepEqual(result.returningVisits.last30Days, { returningUsers: 1, activeUsers: 2, rate: 50 });
  assert.equal(result.system.worker, "responding");
  assert.equal(result.system.database, "connected");
  assert.equal(result.system.analyticsEvents, 9);
  assert.equal(JSON.stringify(result).includes("987654321"), false);
  assert.equal(JSON.stringify(result).includes("user_hash"), false);
});

test("returning visits count repeat opens on different days inside the current window", async () => {
  const db = createAnalyticsDb();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const firstSeen = nowSeconds - 3 * 86400;
  db.users.set("recent-returner-hash", {
    user_hash: "recent-returner-hash",
    first_seen: firstSeen,
    last_seen: nowSeconds - 86400
  });
  db.events.push(
    { user_hash: "recent-returner-hash", event_name: "app_open", created_at: firstSeen },
    { user_hash: "recent-returner-hash", event_name: "app_open", created_at: nowSeconds - 86400 }
  );
  const initData = await signedInitData({ id: 987654321 }, nowSeconds);
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", {
      headers: { Authorization: "tma " + initData }
    }),
    {
      DB: db,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "987654321",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.returningVisits.last7Days, { returningUsers: 1, activeUsers: 1, rate: 100 });
  assert.deepEqual(result.returningVisits.last30Days, { returningUsers: 1, activeUsers: 1, rate: 100 });
});

test("admin overview accepts a valid Telegram session after normal app navigation delay", async () => {
  const db = createAnalyticsDb();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const initData = await signedInitData({ id: 987654321 }, nowSeconds - 10 * 60);
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", {
      headers: { Authorization: "tma " + initData }
    }),
    {
      DB: db,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "987654321",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );

  assert.equal(response.status, 200);
});

test("admin overview still rejects Telegram initData older than the 24-hour session window", async () => {
  const db = createAnalyticsDb();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const initData = await signedInitData({ id: 987654321 }, nowSeconds - 24 * 60 * 60 - 1);
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", {
      headers: { Authorization: "tma " + initData }
    }),
    {
      DB: db,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "987654321",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
    }
  );

  assert.equal(response.status, 401);
});


test("admin overview reports Cloudflare as not configured without a read-only token", async () => {
  const db = createAnalyticsDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/admin/overview", {
      headers: { Authorization: "tma " + initData }
    }),
    {
      DB: db,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: "987654321",
      ANALYTICS_HASH_SECRET: "x".repeat(48),
      CLOUDFLARE_ACCOUNT_ID: "account-test"
    }
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.cloudflareUsage.status, "not_configured");
});

test("admin overview reads Workers and D1 datasets independently without exposing the token", async () => {
  const db = createAnalyticsDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "https://api.cloudflare.com/client/v4/graphql");
    assert.equal(options.headers.Authorization, "Bearer read-only-test-token");
    const body = JSON.parse(options.body);
    assert.equal(body.query.includes("mutation"), false);
    assert.equal(body.query.includes("\\\\\\\\n"), false);
    calls.push(body);
    if (body.query.includes("workersInvocationsAdaptive")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          workersInvocationsAdaptive: [
            { sum: { requests: 1200, errors: 3, subrequests: 25 }, dimensions: { datetime: "2026-12-01T04:00:00Z", scriptName: "peptide-tracker-api", status: "success" } },
            { sum: { requests: 300, errors: 1, subrequests: 7 }, dimensions: { datetime: "2026-12-01T04:00:00Z", scriptName: "another-worker", status: "success" } }
          ]
        }] } },
        errors: null
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (body.query.includes("AdminD1Intraday")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          d1AnalyticsAdaptiveGroups: [
            { sum: { rowsRead: 7654, rowsWritten: 123 }, dimensions: { datetime: "2026-12-01T04:10:00Z", databaseId: "d7321b58-7f66-4fe6-9f5c-81c64766f56a" } }
          ]
        }] } },
        errors: null
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (body.query.includes("d1AnalyticsAdaptiveGroups")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          d1AnalyticsAdaptiveGroups: [
            { sum: { rowsRead: 7654, rowsWritten: 123, readQueries: 88, writeQueries: 9 }, dimensions: { date: "2026-12-01", databaseId: "d7321b58-7f66-4fe6-9f5c-81c64766f56a" } }
          ]
        }] } },
        errors: null
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    assert.ok(body.query.includes("d1StorageAdaptiveGroups"));
    return new Response(JSON.stringify({
      data: { viewer: { accounts: [{
        d1StorageAdaptiveGroups: [
          { max: { databaseSizeBytes: 2048 }, dimensions: { datetime: "2026-12-01T04:10:00Z", databaseId: "d7321b58-7f66-4fe6-9f5c-81c64766f56a" } },
          { max: { databaseSizeBytes: 1024 }, dimensions: { datetime: "2026-12-01T04:10:00Z", databaseId: "other-database" } }
        ]
      }] } },
      errors: null
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/admin/overview", {
        headers: { Authorization: "tma " + initData }
      }),
      {
        DB: db,
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        ADMIN_TELEGRAM_IDS: "987654321",
        ANALYTICS_HASH_SECRET: "x".repeat(48),
        CLOUDFLARE_READONLY_API_TOKEN: "read-only-test-token",
        CLOUDFLARE_ACCOUNT_ID: "account-test",
        CLOUDFLARE_D1_DATABASE_ID: "d7321b58-7f66-4fe6-9f5c-81c64766f56a",
        CLOUDFLARE_WORKER_SCRIPT_NAME: "peptide-tracker-api"
      }
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(calls.length, 4);
    assert.equal(result.cloudflareUsage.status, "available");
    assert.equal(result.cloudflareUsage.workers.requests, 1500);
    assert.equal(result.cloudflareUsage.workers.errors, 4);
    assert.deepEqual(result.cloudflareUsage.workers.trackedWorker, { requests: 1200, errors: 3 });
    assert.equal(result.cloudflareUsage.d1.analyticsStatus, "available");
    assert.equal(result.cloudflareUsage.d1.storageStatus, "available");
    assert.equal(result.cloudflareUsage.d1.rowsRead, 7654);
    assert.equal(result.cloudflareUsage.d1.rowsWritten, 123);
    assert.equal(result.cloudflareUsage.d1.accountStorageBytes, 3072);
    assert.equal(result.cloudflareUsage.d1.targetDatabaseStorageBytes, 2048);
    assert.equal(result.cloudflareUsage.limits.workerRequestsPerDay, 100000);
    assert.equal(result.cloudflareUsage.limits.d1RowsReadPerDay, 5000000);
    assert.equal(JSON.stringify(result).includes("read-only-test-token"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("D1 analytics remains visible when the separate D1 storage dataset fails", async () => {
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    const query = JSON.parse(options.body).query;
    if (query.includes("workersInvocationsAdaptive")) {
      return new Response(JSON.stringify({ data: { viewer: { accounts: [{ workersInvocationsAdaptive: [] }] } } }), { status: 200 });
    }
    if (query.includes("d1AnalyticsAdaptiveGroups")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [
          { sum: { rowsRead: 4321, rowsWritten: 55, readQueries: 12, writeQueries: 3 }, dimensions: { date: "2026-12-01", databaseId: "db" } }
        ] }] } }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: null, errors: [{ message: "simulated storage dataset error" }] }), { status: 200 });
  };
  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/admin/overview", { headers: { Authorization: "tma " + initData } }),
      {
        DB: createAnalyticsDb(),
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        ADMIN_TELEGRAM_IDS: "987654321",
        ANALYTICS_HASH_SECRET: "x".repeat(48),
        CLOUDFLARE_READONLY_API_TOKEN: "read-only-test-token",
        CLOUDFLARE_ACCOUNT_ID: "account-test"
      }
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.cloudflareUsage.d1.status, "partial");
    assert.equal(result.cloudflareUsage.d1.analyticsStatus, "available");
    assert.equal(result.cloudflareUsage.d1.storageStatus, "unavailable");
    assert.equal(result.cloudflareUsage.d1.rowsRead, 4321);
    assert.equal(result.cloudflareUsage.d1.accountStorageBytes, null);
    assert.equal(result.cloudflareUsage.limits.d1DatabaseStorageBytes, 500 * 1024 * 1024);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Cloudflare analytics failures expose bounded sanitized diagnostics without hiding admin metrics", async () => {
  const db = createAnalyticsDb();
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    data: null,
    errors: [{ message: "simulated\u0000 analytics\n failure" }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/admin/overview", {
        headers: { Authorization: "tma " + initData }
      }),
      {
        DB: db,
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        ADMIN_TELEGRAM_IDS: "987654321",
        ANALYTICS_HASH_SECRET: "x".repeat(48),
        CLOUDFLARE_READONLY_API_TOKEN: "read-only-test-token",
        CLOUDFLARE_ACCOUNT_ID: "account-test"
      }
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.users.total, 0);
    assert.equal(result.cloudflareUsage.status, "unavailable");
    assert.equal(result.cloudflareUsage.workers.status, "unavailable");
    assert.equal(result.cloudflareUsage.d1.status, "unavailable");
    assert.equal(result.cloudflareUsage.d1.storageReason, "cloudflare_graphql_error:simulated analytics failure");
    assert.ok(result.cloudflareUsage.d1.storageReason.length <= 360);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Cloudflare analytics are not queried when multiple admin IDs are configured", async () => {
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error("must not call Cloudflare"); };
  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/admin/overview", {
        headers: { Authorization: "tma " + initData }
      }),
      {
        DB: createAnalyticsDb(),
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        ADMIN_TELEGRAM_IDS: "987654321,111111111",
        ANALYTICS_HASH_SECRET: "x".repeat(48),
        CLOUDFLARE_READONLY_API_TOKEN: "read-only-test-token",
        CLOUDFLARE_ACCOUNT_ID: "account-test"
      }
    );
    assert.equal(response.status, 403);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("Cloudflare quota thresholds and daily forecasts identify warning and critical usage", async () => {
  const originalNow = Date.now;
  const originalFetch = globalThis.fetch;
  const fixedNowMs = Date.UTC(2026, 11, 1, 6, 0, 0);
  const fixedNowSeconds = Math.floor(fixedNowMs / 1000);
  const sampleAt = new Date(fixedNowMs - 60 * 1000).toISOString();
  Date.now = () => fixedNowMs;
  const initData = await signedInitData({ id: 987654321 }, fixedNowSeconds);
  globalThis.fetch = async (_url, options) => {
    const query = JSON.parse(options.body).query;
    if (query.includes("workersInvocationsAdaptive")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          workersInvocationsAdaptive: [
            { sum: { requests: 75000, errors: 2, subrequests: 40 }, dimensions: { datetime: sampleAt, scriptName: "peptide-tracker-api", status: "success" } }
          ]
        }] } }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (query.includes("AdminD1Intraday")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          d1AnalyticsAdaptiveGroups: [
            { sum: { rowsRead: 4500000, rowsWritten: 95000 }, dimensions: { datetime: sampleAt, databaseId: "d7321b58-7f66-4fe6-9f5c-81c64766f56a" } }
          ]
        }] } }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (query.includes("d1AnalyticsAdaptiveGroups")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          d1AnalyticsAdaptiveGroups: [
            { sum: { rowsRead: 4500000, rowsWritten: 95000, readQueries: 100, writeQueries: 20 }, dimensions: { date: "2026-12-01", databaseId: "d7321b58-7f66-4fe6-9f5c-81c64766f56a" } }
          ]
        }] } }
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    assert.ok(query.includes("d1StorageAdaptiveGroups"));
    return new Response(JSON.stringify({
      data: { viewer: { accounts: [{
        d1StorageAdaptiveGroups: [
          { max: { databaseSizeBytes: 475 * 1024 * 1024 }, dimensions: { datetime: sampleAt, databaseId: "d7321b58-7f66-4fe6-9f5c-81c64766f56a" } },
          { max: { databaseSizeBytes: 3.525 * 1024 * 1024 * 1024 }, dimensions: { datetime: sampleAt, databaseId: "other-database" } }
        ]
      }] } }
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/admin/overview", {
        headers: { Authorization: "tma " + initData }
      }),
      {
        DB: createAnalyticsDb(),
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        ADMIN_TELEGRAM_IDS: "987654321",
        ANALYTICS_HASH_SECRET: "x".repeat(48),
        CLOUDFLARE_READONLY_API_TOKEN: "read-only-test-token",
        CLOUDFLARE_ACCOUNT_ID: "account-test",
        CLOUDFLARE_D1_DATABASE_ID: "d7321b58-7f66-4fe6-9f5c-81c64766f56a",
        CLOUDFLARE_WORKER_SCRIPT_NAME: "peptide-tracker-api"
      }
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    const usage = result.cloudflareUsage;
    assert.equal(usage.workers.threshold.status, "warning");
    assert.equal(usage.workers.threshold.percent, 75);
    assert.equal(usage.workers.forecast.status, "projected_to_reach");
    assert.ok(usage.workers.forecast.estimatedLimitAt > fixedNowSeconds);
    assert.equal(usage.d1.rowsReadThreshold.status, "critical");
    assert.equal(usage.d1.rowsWrittenThreshold.status, "critical");
    assert.equal(usage.d1.rowsReadForecast.status, "projected_to_reach");
    assert.equal(usage.d1.rowsWrittenForecast.status, "projected_to_reach");
    assert.equal(usage.d1.accountStorageThreshold.status, "warning");
    assert.equal(usage.d1.accountStorageThreshold.percent, 79.8);
    assert.equal(usage.d1.databaseStorageThreshold.status, "critical");
    assert.equal(usage.d1.databaseStorageThreshold.percent, 95);
    assert.equal(usage.d1.intradayStatus, "available");
  } finally {
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
  }
});

test("daily quota forecasts are withheld when the latest Cloudflare sample is stale", async () => {
  const originalNow = Date.now;
  const originalFetch = globalThis.fetch;
  const fixedNowMs = Date.UTC(2026, 11, 1, 8, 0, 0);
  const fixedNowSeconds = Math.floor(fixedNowMs / 1000);
  const staleSample = new Date(fixedNowMs - 3 * 3600 * 1000).toISOString();
  Date.now = () => fixedNowMs;
  const initData = await signedInitData({ id: 987654321 }, fixedNowSeconds);
  globalThis.fetch = async (_url, options) => {
    const query = JSON.parse(options.body).query;
    if (query.includes("workersInvocationsAdaptive")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          workersInvocationsAdaptive: [
            { sum: { requests: 80000, errors: 0, subrequests: 0 }, dimensions: { datetime: staleSample, scriptName: "peptide-tracker-api", status: "success" } }
          ]
        }] } }
      }), { status: 200 });
    }
    if (query.includes("AdminD1Intraday")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{
          d1AnalyticsAdaptiveGroups: [
            { sum: { rowsRead: 4000000, rowsWritten: 80000 }, dimensions: { datetime: staleSample, databaseId: "db" } }
          ]
        }] } }
      }), { status: 200 });
    }
    if (query.includes("d1AnalyticsAdaptiveGroups")) {
      return new Response(JSON.stringify({
        data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [
          { sum: { rowsRead: 4000000, rowsWritten: 80000 }, dimensions: { date: "2026-12-01", databaseId: "db" } }
        ] }] } }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      data: { viewer: { accounts: [{ d1StorageAdaptiveGroups: [
        { max: { databaseSizeBytes: 1024 }, dimensions: { datetime: staleSample, databaseId: "db" } }
      ] }] } }
    }), { status: 200 });
  };
  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/admin/overview", { headers: { Authorization: "tma " + initData } }),
      {
        DB: createAnalyticsDb(),
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        ADMIN_TELEGRAM_IDS: "987654321",
        ANALYTICS_HASH_SECRET: "x".repeat(48),
        CLOUDFLARE_READONLY_API_TOKEN: "read-only-test-token",
        CLOUDFLARE_ACCOUNT_ID: "account-test"
      }
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.cloudflareUsage.workers.forecast.status, "insufficient_data");
    assert.equal(result.cloudflareUsage.d1.rowsReadForecast.status, "insufficient_data");
  } finally {
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
  }
});


test("report send endpoint validates PDF and sends it only to the signed Telegram user", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedOptions = null;
  globalThis.fetch = async (url, options) => {
    capturedUrl = String(url);
    capturedOptions = options;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 123 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\n% test report");
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/api/v1/report/send", {
        method: "POST",
        headers: { Authorization: "tma " + initData, "Content-Type": "application/pdf" },
        body: pdfBytes
      }),
      {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.match(capturedUrl, /\/sendDocument$/);
    assert.equal(capturedOptions.method, "POST");
    assert.ok(capturedOptions.body instanceof FormData);
    assert.equal(capturedOptions.body.get("chat_id"), "987654321");
    const file = capturedOptions.body.get("document");
    assert.equal(file.type, "application/pdf");
    assert.equal(file.name, "peptide-tracker-report.pdf");
    assert.equal(new TextDecoder().decode(await file.arrayBuffer()), "%PDF-1.7\n% test report");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("report send endpoint rejects unauthenticated, non-PDF and oversized uploads", async () => {
  const unauthenticated = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/report/send", {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: "%PDF-1.7"
    }),
    { TELEGRAM_BOT_TOKEN: BOT_TOKEN }
  );
  assert.equal(unauthenticated.status, 401);

  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const env = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
  };
  const invalidType = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/report/send", {
      method: "POST",
      headers: { Authorization: "tma " + initData, "Content-Type": "text/plain" },
      body: "not a pdf"
    }),
    env
  );
  assert.equal(invalidType.status, 415);

  const invalidFile = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/report/send", {
      method: "POST",
      headers: { Authorization: "tma " + initData, "Content-Type": "application/pdf" },
      body: "not a pdf"
    }),
    env
  );
  assert.equal(invalidFile.status, 415);

  const tooLarge = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/report/send", {
      method: "POST",
      headers: { Authorization: "tma " + initData, "Content-Type": "application/pdf" },
      body: new Uint8Array(10 * 1024 * 1024 + 1)
    }),
    env
  );
  assert.equal(tooLarge.status, 413);
});


test("Telegram private-chat callback creates a one-time web link in the URL fragment", async () => {
  const originalFetch = globalThis.fetch;
  const telegramRequests = [];
  globalThis.fetch = async (url, options) => {
    telegramRequests.push({ url: String(url), body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ ok: true, result: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  const db = {
    prepare(sql) {
      return {
        bind() {
          return {
            async run() {
              return { meta: { changes: sql.includes("INSERT INTO web_handoff_tickets") ? 1 : 0 } };
            }
          };
        }
      };
    }
  };

  try {
    const response = await Worker.fetch(
      new Request("https://example.workers.dev/telegram/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": "test-webhook-secret"
        },
        body: JSON.stringify({
          update_id: 2,
          callback_query: {
            id: "callback-web-link-1",
            data: "connect_web",
            from: { id: 987654321 },
            message: { chat: { id: 987654321, type: "private" } }
          }
        })
      }),
      {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret",
        WEB_APP_ENTRY_ENABLED: "true",
        WEB_APP_URL: "https://peptide-tracker-frontend-staging.example.workers.dev/",
        DB: db
      }
    );

    assert.equal(response.status, 200);
    assert.equal(telegramRequests.length, 2, "answer callback and send the link");
    assert.match(telegramRequests[0].url, /answerCallbackQuery$/);
    assert.match(telegramRequests[1].url, /sendMessage$/);
    assert.equal(telegramRequests[1].body.chat_id, 987654321);
    const link = telegramRequests[1].body.reply_markup.inline_keyboard[0][0].web_app.url;
    const parsed = new URL(link);
    assert.equal(parsed.origin, "https://peptide-tracker-frontend-staging.example.workers.dev");
    assert.equal(parsed.searchParams.has("pt_ticket"), false, "ticket must not be sent in the HTTP query string");
    assert.match(parsed.hash, /^#pt_ticket=[A-Za-z0-9_-]{43}$/);
    assert.match(telegramRequests[1].body.text, /3 минуты/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
