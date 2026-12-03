import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../js/web-auth.js", import.meta.url), "utf8");

async function boot({ hash = "", telegramInitData = "", fetchImpl }) {
  const calls = [];
  const location = { hash, pathname: "/index.html", search: "?source=bot" };
  const window = {
    PT_RUNTIME_CONFIG: { apiOrigin: "https://frontend.example", webAuthEnabled: true },
    location,
    Telegram: { WebApp: { initData: telegramInitData } },
    history: {
      replaceState(_state, _title, url) {
        calls.push({ type: "replace", url });
        location.hash = "";
      }
    }
  };
  const document = { title: "Peptide Tracker" };
  const context = {
    window,
    document,
    URL,
    URLSearchParams,
    fetch: async (...args) => {
      calls.push({ type: "fetch", url: args[0], options: args[1] });
      return fetchImpl(...args);
    }
  };
  vm.runInNewContext(source, context);
  const authenticated = await window.PT_WEB_AUTH_READY;
  return { window, location, calls, authenticated };
}

test("Telegram Mini App keeps the handoff ticket until the user opens the same URL externally", async () => {
  const result = await boot({
    hash: "#pt_ticket=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG",
    telegramInitData: "signed-telegram-init-data",
    fetchImpl: async () => { throw new Error("must not exchange inside Telegram"); }
  });
  assert.equal(result.authenticated, false);
  assert.equal(result.window.PT_WEB_AUTH_PENDING_EXTERNAL, true);
  assert.match(result.location.hash, /^#pt_ticket=/);
  assert.equal(result.calls.length, 0);
});

test("standalone browser removes the fragment before exchanging the ticket and checks the session", async () => {
  const ticket = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
  const result = await boot({
    hash: "#pt_ticket=" + ticket,
    fetchImpl: async (_url, options) => {
      if (options.method === "POST") return { ok: true, json: async () => ({ ok: true }) };
      return { ok: true, json: async () => ({ authenticated: true }) };
    }
  });
  assert.equal(result.authenticated, true);
  assert.equal(result.window.PT_WEB_SESSION, true);
  assert.equal(result.location.hash, "");
  assert.equal(result.calls[0].type, "replace");
  assert.equal(result.calls[0].url, "/index.html?source=bot");
  assert.equal(result.calls[1].url, "https://frontend.example/api/v1/web-auth/exchange");
  assert.deepEqual(JSON.parse(result.calls[1].options.body), { ticket });
  assert.equal(result.calls[1].options.credentials, "include");
  assert.equal(result.calls[2].url, "https://frontend.example/api/v1/web-auth/session");
});

test("standalone browser restores an existing session without requiring another ticket", async () => {
  const result = await boot({
    fetchImpl: async () => ({ ok: true, json: async () => ({ authenticated: true }) })
  });
  assert.equal(result.authenticated, true);
  assert.equal(result.calls.length, 1);
  assert.equal(result.calls[0].url, "https://frontend.example/api/v1/web-auth/session");
});

test("production build with web handoff disabled makes no auth network requests", async () => {
  const result = await boot({
    hash: "#pt_ticket=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG",
    fetchImpl: async () => { throw new Error("disabled handoff must not call API"); }
  });
  result.window.PT_RUNTIME_CONFIG.webAuthEnabled = false;
  assert.equal(result.authenticated, false);
  assert.equal(result.calls.length, 0);
});
