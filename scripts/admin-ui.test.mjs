import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const app = readFileSync(resolve(root, "js/app.js"), "utf8");
const css = readFileSync(resolve(root, "css/app.css"), "utf8");

test("admin screen is hidden in the initial document", () => {
  const section = html.match(/<section\b(?=[^>]*\bid=["']screen-admin["'])[^>]*>/i);
  assert.ok(section, "admin screen section must exist");
  assert.match(section[0], /\bhidden\b/, "admin screen must start hidden");
  assert.match(css, /\.screen\[hidden\]\s*\{[^}]*display\s*:\s*none\s*!important/i);
  assert.match(css, /\.admin-entry\[hidden\]\s*\{[^}]*display\s*:\s*none\s*!important/i, "admin entry must remain hidden even when button styles define display");
});

test("screen navigation refuses admin until the server confirms access", () => {
  assert.match(app, /let adminAccessGranted\s*=\s*false/);
  assert.match(app, /name\s*===\s*['"]admin['"]\s*&&\s*!adminAccessGranted/);
});

test("only a successful admin overview response reveals the panel", () => {
  const probe = app.match(/async function probeAdminAccess\(\)\s*\{[\s\S]*?\n\}/);
  assert.ok(probe, "admin access probe must exist");
  assert.match(probe[0], /requestAdminOverview\(\)/);
  assert.match(probe[0], /if\s*\(\s*!data\s*\)[\s\S]*?revokeAdminAccess\(\)/);
  assert.match(probe[0], /adminAccessGranted\s*=\s*true/);
  assert.match(probe[0], /screen-admin['"]\)\.hidden\s*=\s*false/);
});

test("expired or denied admin sessions revoke access and hide the panel", () => {
  assert.match(app, /function revokeAdminAccess\(\)/);
  assert.match(app, /adminAccessGranted\s*=\s*false/);
  assert.match(app, /error\.status === 401 \|\| error\.status === 403/);
});


test("admin section popularity uses a date picker and renders only the selected day", () => {
  assert.match(html, /id="adminSectionDay"[^>]*type="date"/);
  assert.match(app, /function renderAdminSectionPopularity\(source\)/);
  assert.match(app, /adminSectionDailyData\.filter\(item=>item\.day===selected\)/);
  assert.match(app, /picker\.min=earliest/);
  assert.match(app, /picker\.max=today/);
  assert.doesNotMatch(app, /sectionsByDay/);
  assert.doesNotMatch(app, /data\.topSections/);
});
