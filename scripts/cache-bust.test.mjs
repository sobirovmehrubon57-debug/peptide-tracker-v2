import test from "node:test";
import assert from "node:assert/strict";
import { applyCacheBust } from "./cache-bust.mjs";

test("cache busting updates every local CSS and JavaScript asset", () => {
  const html = [
    '<link rel="stylesheet" href="./css/app.css?v=old-version">',
    '<script src="./js/app.js?v=older-version"></script>',
    '<script src="./js/new-module.js"></script>',
    '<script src="https://telegram.org/js/telegram-web-app.js"></script>'
  ].join("\\n");
  const result = applyCacheBust(html, "abc123def4567890");
  assert.equal(result.split("?v=abc123def456").length - 1, 3);
  assert.ok(result.includes('https://telegram.org/js/telegram-web-app.js'));
  assert.ok(!result.includes("old-version"));
});

test("cache busting rejects an empty version and sanitizes unsafe characters", () => {
  assert.throws(() => applyCacheBust("<script></script>", ""), /URL-safe asset version/);
  assert.ok(applyCacheBust('<script src="./js/app.js"></script>', "sha:123").includes("?v=sha123"));
});
