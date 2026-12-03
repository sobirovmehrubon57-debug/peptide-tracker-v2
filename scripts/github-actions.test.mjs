import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workflowPaths = [
  ".github/workflows/pages.yml",
  ".github/workflows/e2e.yml",
  ".github/workflows/data-audit.yml",
  ".github/workflows/deploy-worker.yml"
];
const workflows = Object.fromEntries(workflowPaths.map(path => [
  path,
  readFileSync(resolve(root, path), "utf8")
]));

test("all maintained workflows use current Node 24-compatible checkout/setup-node actions", () => {
  for (const [path, content] of Object.entries(workflows)) {
    assert.match(content, /uses: actions\/checkout@v7\b/, path + " checkout");
    assert.match(content, /uses: actions\/setup-node@v7\b/, path + " setup-node");
    assert.doesNotMatch(content, /uses: actions\/(?:checkout|setup-node)@v[1-6]\b/, path + " old action major");
    assert.match(content, /node-version: 22\s+package-manager-cache: false/, path + " explicit Node version and no implicit cache");
    assert.doesNotMatch(content, /pull_request_target|workflow_run/, path + " privileged fork trigger");
  }
});

test("Pages workflow uses current official Pages actions", () => {
  const pages = workflows[".github/workflows/pages.yml"];
  assert.match(pages, /uses: actions\/configure-pages@v6\b/);
  assert.match(pages, /uses: actions\/upload-pages-artifact@v5\b/);
  assert.match(pages, /uses: actions\/deploy-pages@v5\b/);
  assert.doesNotMatch(pages, /uses: actions\/(?:configure-pages|upload-pages-artifact|deploy-pages)@v[1-4]\b/);
});

test("Pages artifact explicitly retains .nojekyll while publishing only the static site directory", () => {
  const pages = workflows[".github/workflows/pages.yml"];
  assert.match(pages, /cp index\.html _site\/index\.html/);
  assert.match(pages, /cp -R css js icons _site\//);
  assert.match(pages, /cp manifest\.json sw\.js _site\//);
  assert.match(pages, /node scripts\/generate-pwa-icons\.mjs _site\/icons/);\n  assert.match(pages, /node scripts\/version-pwa-sw\.mjs _site\/sw\.js/);
  assert.match(pages, /node scripts\/generate-pwa-icons\.mjs icons/);
  assert.match(pages, /touch _site\/\.nojekyll/);
  const uploadStep = pages.slice(pages.indexOf("- name: Upload Pages artifact"));
  assert.match(uploadStep, /path: _site/);
  assert.match(uploadStep, /include-hidden-files: true/);
});
