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

test("usage endpoint requires Telegram authentication", async () => {
  const response = await Worker.fetch(new Request("https://example.workers.dev/api/v1/usage"), { APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "telegram_auth_required" });
});

test("usage endpoint reports when analytics credentials are not configured", async () => {
  const initData = await signedInitData({ id: 987654321 }, Math.floor(Date.now() / 1000));
  const response = await Worker.fetch(new Request("https://example.workers.dev/api/v1/usage", { headers: { Authorization: "tma " + initData } }), {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN, APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io"
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "analytics_not_configured" });
});

test("sync endpoint requires Telegram authentication", async () => {
  const response = await Worker.fetch(
    new Request("https://example.workers.dev/api/v1/sync"),
    { APP_ORIGIN: "https://sobirovmehrubon57-debug.github.io" }
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "telegram_auth_required" });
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
