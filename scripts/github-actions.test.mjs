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
  ".github/workflows/deploy-worker-staging.yml",
  ".github/workflows/deploy-frontend-staging.yml"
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

test("Pages artifact build explicitly selects the production API origin", () => {
  const pages = workflows[".github/workflows/pages.yml"];
  assert.ok(pages.includes("node scripts/build-pages.mjs _site"));
  assert.ok(pages.includes("PT_DEPLOY_ENV: production"));
  assert.ok(pages.includes("PT_API_ORIGIN: https://peptide-tracker-api.sobirovmehrubon57.workers.dev"));
  const uploadStep = pages.slice(pages.indexOf("- name: Upload Pages artifact"), pages.indexOf("- name: Deploy Pages"));
  const deployStep = pages.slice(pages.indexOf("- name: Deploy Pages"));
  assert.match(uploadStep, /path: _site/);
  assert.match(uploadStep, /include-hidden-files: true/);
  assert.doesNotMatch(uploadStep, /^\\s+name:/m, "Pages upload must use the standard github-pages artifact name");
  assert.match(deployStep, /uses: actions\\/deploy-pages@v5\\b/);
  assert.doesNotMatch(deployStep, /^\\s+with:/m, "deploy-pages must use its default github-pages artifact name without an empty input block");
  assert.doesNotMatch(pages, /github-pages-\\$\\{\\{/);
});

test("production Worker deployment is manual-only and explicitly confirmed", () => {
  const production = workflows[".github/workflows/deploy-worker.yml"];
  assert.match(production, /workflow_dispatch:/);
  assert.doesNotMatch(production, /^  push:/m);
  assert.match(production, /confirm_production:[\s\S]*?type: boolean[\s\S]*?default: false/);
  assert.match(production, /github\.ref == 'refs\/heads\/main'/);
  assert.match(production, /inputs\.confirm_production == true/);
  assert.match(production, /environment: production/);
  const bookmarkIndex = production.indexOf("- name: Capture production D1 Time Travel bookmark");
  const migrationIndex = production.indexOf("- name: Apply production D1 migrations");
  assert.ok(bookmarkIndex >= 0 && migrationIndex > bookmarkIndex, "Time Travel bookmark step must precede migrations");
  const bookmarkStep = production.slice(bookmarkIndex, migrationIndex);
  assert.match(bookmarkStep, /command: d1 time-travel info peptide-tracker-db/);
  assert.doesNotMatch(production.slice(migrationIndex), /Capture production D1 Time Travel bookmark/);
});

test("staging workflow is manual-only, isolated, and supports opt-in migrations", () => {
  const staging = workflows[".github/workflows/deploy-worker-staging.yml"];
  assert.match(staging, /workflow_dispatch:/);
  assert.doesNotMatch(staging, /^  push:/m);
  assert.doesNotMatch(staging, /github\.ref == 'refs\/heads\/main'/);
  assert.match(staging, /apply_migrations:[\s\S]*?type: boolean[\s\S]*?default: false/);
  assert.match(staging, /if: inputs\.apply_migrations == true[\s\S]*?command: d1 migrations apply peptide-tracker-staging-db --remote --env staging/);
  assert.match(staging, /apiToken: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN_STAGING \}\}/);
  assert.doesNotMatch(staging, /secrets\.CLOUDFLARE_API_TOKEN\b/);
  assert.match(staging, /command: deploy --env staging/);
  assert.match(staging, /command: secret bulk .*--env staging/);
  assert.ok(staging.indexOf("command: deploy --env staging") < staging.indexOf("command: secret bulk"), "Worker deploy must precede secret upload");
  assert.match(staging, /if: always\(\)[\s\S]*?rm -f/);
  assert.match(staging, /if: inputs\.configure_webhook == true/);
});

test("staging frontend deployment is manual-only and targets only its isolated Worker", () => {
  const frontend = workflows[".github/workflows/deploy-frontend-staging.yml"];
  assert.match(frontend, /workflow_dispatch:/);
  assert.doesNotMatch(frontend, /^  push:/m);
  assert.match(frontend, /npm run build:staging-frontend/);
  assert.match(frontend, /command: deploy --config wrangler\.frontend-staging\.toml/);
  assert.match(frontend, /secrets\.CLOUDFLARE_API_TOKEN_STAGING/);
  assert.doesNotMatch(frontend, /secrets\.CLOUDFLARE_API_TOKEN\b|d1 migrations apply|secret bulk|telegram\/setup/);
  assert.match(frontend, /concurrency:\s+group: cloudflare-frontend-staging/);
});

test("staging Wrangler environment uses its own D1 and explicitly disables cron", () => {
  const config = readFileSync(resolve(root, "wrangler.toml"), "utf8");
  const start = config.indexOf("[env.staging]");
  const staging = start < 0 ? "" : config.slice(start);
  assert.match(staging, /name = "peptide-tracker-api-staging"/);
  assert.match(staging, /database_name = "peptide-tracker-staging-db"/);
  assert.match(staging, /database_id = "3c5c934a-5484-4f5f-8280-b94e30ce1308"/);
  assert.doesNotMatch(staging, /d7321b58-7f66-4fe6-9f5c-81c64766f56a/);
  assert.match(staging, /APP_ORIGIN = "https:\/\/peptide-tracker-frontend-staging\.sobirovmehrubon57\.workers\.dev"/);
  assert.match(staging, /MINI_APP_URL = "https:\/\/peptide-tracker-frontend-staging\.sobirovmehrubon57\.workers\.dev\//);
  assert.match(staging, /WEB_APP_URL = "https:\/\/peptide-tracker-frontend-staging\.sobirovmehrubon57\.workers\.dev\//);
  assert.match(staging, /\[env\.staging\.triggers\]\s*crons = \[\]/);
});


test("staging frontend Worker serves static assets and proxies API on the same origin", () => {
  const config = readFileSync(resolve(root, "wrangler.frontend-staging.toml"), "utf8");
  const builder = readFileSync(resolve(root, "scripts/build-staging-frontend.mjs"), "utf8");
  assert.match(config, /^name = "peptide-tracker-frontend-staging"$/m);
  assert.match(config, /^compatibility_date = "2026-12-03"$/m);
  assert.match(config, /^workers_dev = true$/m);
  assert.match(config, /^directory = "\.\/_site"$/m);
  assert.match(config, /^not_found_handling = "single-page-application"$/m);
  assert.match(config, /^main = "worker\/frontend-proxy\.js"$/m);
  assert.match(config, /^API_ORIGIN = "https:\/\/peptide-tracker-api-staging\.sobirovmehrubon57\.workers\.dev"$/m);
  assert.match(config, /^binding = "ASSETS"$/m);
  assert.match(config, /^run_worker_first = \["\/api\/\*", "\/health"\]$/m);
  assert.doesNotMatch(config, /peptide-tracker-api\.sobirovmehrubon57\.workers\.dev|d7321b58-7f66-4fe6-9f5c-81c64766f56a|3c5c934a-5484-4f5f-8280-b94e30ce1308/);
  assert.match(builder, /environment:\s*['\"]staging['\"]/);
  assert.match(builder, /https:\/\/peptide-tracker-frontend-staging\.sobirovmehrubon57\.workers\.dev/);
  assert.doesNotMatch(builder, /peptide-tracker-api(?:-staging)?\.sobirovmehrubon57\.workers\.dev/);
});
