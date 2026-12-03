import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { buildSite, PRODUCTION_API_ORIGIN, resolveApiOrigin } from './build-pages.mjs';
import { buildStagingFrontend, STAGING_API_ORIGIN, STAGING_FRONTEND_ORIGIN } from './build-staging-frontend.mjs';


function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}
function outputText(dir) {
  return filesUnder(dir).filter(path => /\.(?:html|js|json|css)$/.test(path))
    .map(path => readFileSync(path, 'utf8')).join('\n');
}
function temporaryOutput() { return mkdtempSync(resolve(tmpdir(), 'peptide-pages-build-')); }

test('production artifact retains the exact previous production Worker origin', () => {
  const output = temporaryOutput();
  try {
    const built = buildSite({ outputDir: output, environment: 'production', apiOrigin: PRODUCTION_API_ORIGIN, buildVersion: 'production-test-sha' });
    assert.equal(built.apiOrigin, 'https://peptide-tracker-api.sobirovmehrubon57.workers.dev');
    const config = readFileSync(resolve(output, 'js/runtime-config.js'), 'utf8');
    assert.match(config, /https:\/\/peptide-tracker-api\.sobirovmehrubon57\.workers\.dev/);
    assert.match(config, /webAuthEnabled: false/);
    assert.equal(JSON.parse(readFileSync(resolve(output, 'manifest.json'), 'utf8')).start_url, '/peptide-tracker-v2/');
  } finally { rmSync(output, { recursive: true, force: true }); }
});

test('staging artifact calls the isolated staging API Worker, with root PWA scope and staging marker', () => {
  const output = temporaryOutput();
  try {
    const built = buildStagingFrontend({ outputDir: output, buildVersion: 'staging-test-sha' });
    assert.equal(built.apiOrigin, STAGING_API_ORIGIN);
    const all = outputText(output);
    assert.match(all, /peptide-tracker-frontend-staging\.sobirovmehrubon57\.workers\.dev/);
    assert.match(all, /peptide-tracker-api-staging\.sobirovmehrubon57\.workers\.dev/);
    assert.doesNotMatch(all, /peptide-tracker-api\.sobirovmehrubon57\.workers\.dev/);
    assert.match(all, /STAGING · ТЕСТОВАЯ СРЕДА/);
    assert.match(all, /webAuthEnabled: true/);
    assert.equal(JSON.parse(readFileSync(resolve(output, 'manifest.json'), 'utf8')).start_url, '/');
    const serviceWorker = readFileSync(resolve(output, 'sw.js'), 'utf8');
    assert.match(serviceWorker, /const APP_BASE = "\/";/);
    assert.match(serviceWorker, /js\/runtime-config\.js/);
  } finally { rmSync(output, { recursive: true, force: true }); }
});

test('staging fails closed when API origin is missing, invalid, HTTP or production', () => {
  assert.equal(resolveApiOrigin('staging', ''), '');
  assert.equal(resolveApiOrigin('staging', 'not-a-url'), '');
  assert.equal(resolveApiOrigin('staging', 'http://peptide-tracker-api-staging.sobirovmehrubon57.workers.dev'), '');
  assert.equal(resolveApiOrigin('staging', PRODUCTION_API_ORIGIN), '');
  assert.throws(() => resolveApiOrigin('production', ''), /exact production API origin/);
});
