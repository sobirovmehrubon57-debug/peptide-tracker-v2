import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildReminderReplyMarkup, buildTelegramStartKeyboard, formatReminderMessage, sendDueReminders, webEntryEnabled } from "../worker/index.js";

test("reminder message contains the planned item, dose and local scheduled time", () => {
  const message = formatReminderMessage({
    peptideName: "Example compound",
    dose: 2.5,
    unit: "мг",
    datetimeISO: "2026-12-03T19:45:00"
  });
  assert.match(message, /Example compound/);
  assert.match(message, /2\.5 мг/);
  assert.match(message, /03\.12\.2026 в 19:45/);
});

test("scheduled delivery sends one Telegram message and marks the queue row sent", async () => {
  const now = 1796324400000;
  const row = {
    telegram_user_id: "123456789",
    injection_id: "inj-1",
    scheduled_at_ms: now - 1000,
    attempts: 0,
    injection_json: JSON.stringify({
        id: "inj-1",
        status: "pending",
        datetimeEpochMs: now - 1000,
        datetimeISO: "2026-12-03T19:45:00",
        peptideName: "Example compound",
        dose: 2.5,
        unit: "мг"
      })
  };
  const sqlCalls = [];
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async all() {
              sqlCalls.push({ sql, args, kind: "all" });
              return { results: [row] };
            },
            async run() {
              sqlCalls.push({ sql, args, kind: "run" });
              return { meta: { changes: 1 } };
            }
          };
        }
      };
    }
  };
  const originalFetch = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 77 } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };
  try {
    const result = await sendDueReminders({ DB: db, TELEGRAM_BOT_TOKEN: "test-token" }, now);
    assert.deepEqual(result, { sent: 1, failed: 0, skipped: 0 });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].body.chat_id, "123456789");
    assert.match(sent[0].body.text, /Example compound/);
    assert.ok(sqlCalls.some(call => call.sql.includes("SET status = 'sent'")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("scheduled delivery discards records no longer pending", async () => {
  const now = 1796324400000;
  const row = {
    telegram_user_id: "123456789",
    injection_id: "inj-2",
    scheduled_at_ms: now - 1000,
    attempts: 0,
    injection_json: JSON.stringify({
        id: "inj-2",
        status: "done",
        datetimeEpochMs: now - 1000,
        datetimeISO: "2026-12-03T19:45:00",
        peptideName: "Example compound",
        dose: 2.5,
        unit: "мг"
      })
  };
  const sqlCalls = [];
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async all() { return { results: [row] }; },
            async run() {
              sqlCalls.push(sql);
              return { meta: { changes: 1 } };
            }
          };
        }
      };
    }
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Should not send stale reminders"); };
  try {
    const result = await sendDueReminders({ DB: db, TELEGRAM_BOT_TOKEN: "test-token" }, now);
    assert.deepEqual(result, { sent: 0, failed: 0, skipped: 1 });
    assert.ok(sqlCalls.some(sql => sql.includes("DELETE FROM reminder_queue")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("production bot web entry is disabled while staging entry remains enabled", async () => {
  const config = await readFile(new URL("../wrangler.toml", import.meta.url), "utf8");
  const productionVars = config.split("[env.staging]")[0];
  const stagingVars = config.split("[env.staging.vars]")[1]?.split("[[env.staging.d1_databases]]")[0] || "";

  assert.match(productionVars, /WEB_APP_ENTRY_ENABLED = "false"/);
  assert.match(stagingVars, /WEB_APP_ENTRY_ENABLED = "true"/);
  assert.equal(webEntryEnabled({ WEB_APP_ENTRY_ENABLED: "false" }), false);
  assert.equal(webEntryEnabled({ WEB_APP_ENTRY_ENABLED: "true" }), true);
});

test("disabled production /start keyboard has no web-app or handoff entry", () => {
  const keyboard = buildTelegramStartKeyboard({ WEB_APP_ENTRY_ENABLED: "false" }, "private", "https://example.test/");
  assert.deepEqual(keyboard, [[{ text: "📢 Наш канал", url: "https://t.me/+HZvVvDs5bfs2NTky" }]]);
  assert.equal(buildReminderReplyMarkup({ WEB_APP_ENTRY_ENABLED: "false" }, "https://example.test/"), null);
});

test("enabled staging /start keyboard retains Mini App and browser handoff", () => {
  const keyboard = buildTelegramStartKeyboard({ WEB_APP_ENTRY_ENABLED: "true" }, "private", "https://staging.example.test/");
  assert.equal(keyboard.length, 3);
  assert.deepEqual(keyboard[0][0], { text: "Открыть Peptide Tracker", web_app: { url: "https://staging.example.test/" } });
  assert.deepEqual(keyboard[1][0], { text: "🌐 Подключить веб-версию", callback_data: "connect_web" });
  assert.ok(buildReminderReplyMarkup({ WEB_APP_ENTRY_ENABLED: "true" }, "https://staging.example.test/"));
});
