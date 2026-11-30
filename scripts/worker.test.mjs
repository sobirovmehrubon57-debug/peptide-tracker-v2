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
          message: { text: "/start@my_peptide_tracker_bot", chat: { id: 123456 } }
        })
      }),
      {
        TELEGRAM_BOT_TOKEN: BOT_TOKEN,
        TELEGRAM_WEBHOOK_SECRET: "test-webhook-secret"
      }
    );

    assert.equal(response.status, 200);
    assert.equal(await response.text(), "OK");
    assert.equal(telegramRequest.url, "https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage");
    const payload = JSON.parse(telegramRequest.options.body);
    assert.equal(payload.chat_id, 123456);
    assert.match(payload.text, /Добро пожаловать в Peptide Tracker/);
    assert.equal(
      payload.reply_markup.inline_keyboard[0][0].web_app.url,
      "https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/"
    );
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
    assert.deepEqual(payload.allowed_updates, ["message"]);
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
