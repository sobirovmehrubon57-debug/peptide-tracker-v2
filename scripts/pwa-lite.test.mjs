import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const sw = require("../sw.js");

test("PWA manifest has the required standalone scope and existing icon assets", () => {
  const manifest = JSON.parse(readFileSync(resolve(root, "manifest.json"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/peptide-tracker-v2/");
  assert.equal(manifest.scope, "/peptide-tracker-v2/");
  assert.equal(manifest.name, "Peptide Tracker");
  assert.equal(manifest.short_name, "Peptide Tracker");
  assert.equal(manifest.theme_color, "#0f1115");
  assert.equal(manifest.background_color, "#0f1115");
  for (const icon of manifest.icons) {
    assert.ok(icon.sizes === "192x192" || icon.sizes === "512x512");
    assert.ok(existsSync(resolve(root, icon.src.replace("/peptide-tracker-v2/", ""))), icon.src);
  }
  assert.ok(existsSync(resolve(root, "icons/apple-touch-icon.svg")));
});

test("service worker caches only explicit same-origin static GET assets", () => {
  const location = { origin: "https://example.test" };
  const staticRequest = { method: "GET", url: "https://example.test/peptide-tracker-v2/js/app.js" };
  assert.equal(sw.isCacheableStaticRequest(staticRequest, location), true);
  assert.equal(sw.isNetworkOnlyRequest(staticRequest, location), false);
  for (const request of [
    { method: "GET", url: "https://example.test/peptide-tracker-v2/api/sync" },
    { method: "GET", url: "https://example.test/health" },
    { method: "GET", url: "https://worker.example.test/sync" },
    { method: "POST", url: "https://example.test/peptide-tracker-v2/js/app.js" },
    { method: "GET", url: "https://example.test/peptide-tracker-v2/user-data.json" }
  ]) {
    assert.equal(sw.isNetworkOnlyRequest(request, location), true, request.url);
    assert.equal(sw.isCacheableStaticRequest(request, location), false, request.url);
  }
});

test("service worker activation deletes only stale ptr-cache versions", async () => {
  const listeners = {};
  const deleted = [];
  const context = {
    URL,
    caches: {
      keys: async () => ["ptr-cache-v0", "ptr-cache-v1", "other-app-cache"],
      delete: async name => { deleted.push(name); return true; }
    },
    self: {
      location: { origin: "https://example.test" },
      clients: { claim: async () => {} },
      addEventListener: (name, callback) => { listeners[name] = callback; }
    },
    Promise
  };
  vm.runInNewContext(readFileSync(resolve(root, "sw.js"), "utf8"), context);
  let activation;
  listeners.activate({ waitUntil: promise => { activation = promise; } });
  await activation;
  assert.deepEqual(deleted, ["ptr-cache-v0"]);
});

test("install UI is hidden in Telegram and uses browser-native install affordances", () => {
  const source = readFileSync(resolve(root, "js/pwa-lite.js"), "utf8");
  assert.match(source, /telegram\.platform\s*!==\s*'unknown'/);
  assert.match(source, /beforeinstallprompt/);
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  assert.match(html, /Поделиться/);
  assert.match(html, /На экран Домой/);
  assert.match(source, /localStorage\.setItem\(DISMISSED_KEY/);
  assert.match(source, /telegram\.openLink\(url\)/);
});
