import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const sw = require("../sw.js");

test("PWA manifest has the required standalone scope and PNG icon declarations", () => {
  const manifest = JSON.parse(readFileSync(resolve(root, "manifest.json"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/peptide-tracker-v2/");
  assert.equal(manifest.scope, "/peptide-tracker-v2/");
  assert.equal(manifest.name, "Peptide Tracker");
  assert.equal(manifest.short_name, "Peptide Tracker");
  assert.equal(manifest.theme_color, "#0f1115");
  assert.equal(manifest.background_color, "#0f1115");
  assert.deepEqual(manifest.icons.map(icon => icon.sizes), ["192x192", "512x512"]);
  for (const icon of manifest.icons) {
    assert.equal(icon.type, "image/png");
    assert.ok(icon.src.startsWith("/peptide-tracker-v2/icons/"));
    assert.ok(icon.src.endsWith(".png"));
  }
});

test("build generates real 192, 512 and Apple 180 PNG icons", () => {
  const output = mkdtempSync(resolve(tmpdir(), "ptr-pwa-icons-"));
  try {
    const run = spawnSync(process.execPath, [resolve(root, "scripts/generate-pwa-icons.mjs"), output], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    for (const [name, size] of [["icon-192.png",192],["icon-512.png",512],["apple-touch-icon.png",180]]) {
      const png = readFileSync(resolve(output, name));
      assert.deepEqual([...png.subarray(0,8)], [137,80,78,71,13,10,26,10]);
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("each Pages build changes the service-worker cache version", () => {
  const output = mkdtempSync(resolve(tmpdir(), "ptr-pwa-sw-"));
  const target = resolve(output, "sw.js");
  try {
    writeFileSync(target, readFileSync(resolve(root, "sw.js"), "utf8"));
    const run = spawnSync(process.execPath, [resolve(root, "scripts/version-pwa-sw.mjs"), target, "abcdef1234567890"], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr || run.stdout);
    assert.match(readFileSync(target, "utf8"), /const CACHE_NAME = 'ptr-cache-vabcdef123456';/);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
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

test("all local HTML scripts and styles are included in the offline app-shell allowlist", () => {
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  const refs = [
    ...[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]),
    ...[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/gi)].map(match => match[1])
  ];
  for (const ref of refs) {
    if (/^(https?:)?\/\//i.test(ref)) continue;
    const path = ref.split(/[?#]/)[0].replace(/^\.\//, "");
    assert.ok(sw.STATIC_ASSETS.includes(sw.APP_BASE + path), "missing offline cache entry: " + ref);
  }
  assert.ok(sw.STATIC_ASSETS.includes(sw.APP_BASE + "js/report-pdf.bundle.mjs"));
});

test("API and health fetch events are not intercepted by the service worker", () => {
  const listeners = {};
  let workerFetchCalls = 0;
  const context = {
    URL,
    caches: {},
    fetch: async () => { workerFetchCalls++; return new Response("unexpected"); },
    self: {
      location: { origin: "https://example.test" },
      addEventListener: (name, callback) => { listeners[name] = callback; }
    },
    Promise,
    Response
  };
  vm.runInNewContext(readFileSync(resolve(root, "sw.js"), "utf8"), context);
  for (const url of [
    "https://example.test/peptide-tracker-v2/api/sync",
    "https://example.test/health",
    "https://worker.example.test/api/sync"
  ]) {
    let intercepted = false;
    listeners.fetch({
      request: { method: "GET", url },
      respondWith: () => { intercepted = true; }
    });
    assert.equal(intercepted, false, url);
  }
  assert.equal(workerFetchCalls, 0);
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

test("browser handoff is available only in the staging Telegram Mini App", () => {
  const source = readFileSync(resolve(root, "js/pwa-lite.js"), "utf8");
  assert.match(source, /runtimeConfig\\.environment === 'staging'/);
  assert.match(source, /if \\(browserEntryEnabled\\) \\{/);
  assert.match(source, /root\\.hidden = true;[\\s\\S]*openBrowserButton\\.hidden = true;/);
  const build = readFileSync(resolve(root, "scripts/build-pages.mjs"), "utf8");
  assert.match(build, /environment: ' \\+ JSON\\.stringify\\(environment\\)/);
  assert.match(build, /webAuthEnabled: ' \\+ JSON\\.stringify\\(environment === 'staging'\\)/);
});

test("install affordances are Telegram-aware, dismissible and offline-explicit", () => {
  const source = readFileSync(resolve(root, "js/pwa-lite.js"), "utf8");
  assert.match(source, /telegram\.platform\s*!==\s*'unknown'/);
  assert.match(source, /beforeinstallprompt/);
  assert.match(source, /localStorage\.setItem\(DISMISSED_KEY/);
  assert.match(source, /telegram\.openLink\(handoffUrl\)/);
  assert.match(source, /new URL\('\.\/', window\.location\.href\)/);
  assert.match(source, /new URL\('sw\.js', APP_BASE_URL\)/);
  assert.match(source, /!isTelegram && 'serviceWorker' in navigator/);
  assert.match(source, /pwaOfflineStatus/);
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  assert.match(html, /Поделиться/);
  assert.match(html, /На экран Домой/);
  assert.match(html, /apple-touch-icon\.png/);
});
