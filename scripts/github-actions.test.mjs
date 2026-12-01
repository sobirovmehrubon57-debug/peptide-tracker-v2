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
  ".github/workflows/deploy-worker.yml",
  ".github/workflows/d1-backup.yml"
];
const workflows = Object.fromEntries(workflowPaths.map(path => [
  path,
  readFileSync(resolve(root, path), "utf8")
]));

test("all maintained workflows use current Node 24-compatible checkout/setup-node actions", () => {
  for (const [path, content] of Object.entries(workflows)) {
    assert.match(content, /uses: actions\/checkout@v7\\b/, path + " checkout");
    assert.match(content, /uses: actions\/setup-node@v7\\b/, path + " setup-node");
    assert.doesNotMatch(content, /uses: actions\/(?:checkout|setup-node)@v[1-6]\\b/, path + " old action major");
    assert.match(content, /node-version: 22\\s+package-manager-cache: false/, path + " explicit Node version and no implicit cache");
    assert.doesNotMatch(content, /pull_request_target|workflow_run/, path + " privileged fork trigger");
  }
});

test("Pages workflow uses current official Pages actions", () => {
  const pages = workflows[".github/workflows/pages.yml"];
  assert.match(pages, /uses: actions\/configure-pages@v6\\b/);
  assert.match(pages, /uses: actions\/upload-pages-artifact@v5\\b/);
  assert.match(pages, /uses: actions\/deploy-pages@v5\\b/);
  assert.doesNotMatch(pages, /uses: actions\/(?:configure-pages|upload-pages-artifact|deploy-pages)@v[1-4]\\b/);
});

test("Pages artifact explicitly retains .nojekyll while publishing only the static site directory", () => {
  const pages = workflows[".github/workflows/pages.yml"];
  assert.match(pages, /cp index\\.html _site\\/index\\.html/);
  assert.match(pages, /cp -R css js _site\\//);
  assert.match(pages, /touch _site\\/\\.nojekyll/);
  const uploadStep = pages.match(/- name: Upload Pages artifact[\\s\\S]*?(?=\\n      - name:|$)/)?.[0] || "";
  assert.match(uploadStep, /path: _site/);
  assert.match(uploadStep, /include-hidden-files: true/);
});

test("D1 backup workflow is scheduled/manual only and keeps database dumps encrypted outside the app repo", () => {
  const backup = workflows[".github/workflows/d1-backup.yml"];
  assert.match(backup, /schedule:/);
  assert.match(backup, /workflow_dispatch:/);
  assert.doesNotMatch(backup, /pull_request|pull_request_target|push:/);
  assert.match(backup, /d1 info "\$DB_NAME"/);
  assert.match(backup, /d1 time-travel info "\$DB_NAME"/);
  assert.match(backup, /version[[:space:]]\*:[[:space:]]\*production/);
  assert.match(backup, /d1 export "\$DB_NAME" --remote/);
  assert.match(backup, /age --recipient "\$BACKUP_AGE_RECIPIENT"/);
  assert.match(backup, /gh release create/);
  assert.match(backup, /gh release delete/);
  assert.match(backup, /BACKUP_RETENTION_DAYS: "90"/);
  assert.doesNotMatch(backup, /upload-artifact|actions\\.github\\.com\\/upload-artifact/);
});
