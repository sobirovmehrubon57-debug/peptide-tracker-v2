import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PRODUCTION_API_ORIGIN = 'https://peptide-tracker-api.sobirovmehrubon57.workers.dev';
export function resolveApiOrigin(environment, rawOrigin) {
  if (environment === 'production') {
    if (rawOrigin !== PRODUCTION_API_ORIGIN) throw new Error('Production build requires the exact production API origin');
    return PRODUCTION_API_ORIGIN;
  }
  if (environment !== 'staging') throw new Error('PT_DEPLOY_ENV must be production or staging');
  if (typeof rawOrigin !== 'string' || !rawOrigin.trim()) return '';
  try {
    const parsed = new URL(rawOrigin.trim());
    const workerName = parsed.hostname.split('.')[0];
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.workers.dev') ||
        !workerName.endsWith('-staging') || parsed.origin !== 'https://' + parsed.hostname ||
        parsed.href.replace(/\/$/, '') !== parsed.origin) return '';
    return parsed.origin;
  } catch { return ''; }
}

function runNode(script, args) {
  const result = spawnSync(process.execPath, [resolve(ROOT, script), ...args], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || script + ' failed');
}

export function buildSite({ outputDir, environment, apiOrigin, buildVersion = 'local' }) {
  const target = resolve(outputDir);
  if (target === ROOT) throw new Error('Build output must not overwrite the repository root');
  const resolvedOrigin = resolveApiOrigin(environment, apiOrigin);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const name of ['css', 'js', 'icons']) cpSync(resolve(ROOT, name), resolve(target, name), { recursive: true });
  for (const name of ['index.html', 'manifest.json', 'sw.js']) cpSync(resolve(ROOT, name), resolve(target, name));

  const config = [
    '/* Generated at build time. Do not edit in the deployed artifact. */',
    '(function () {',
    "  'use strict';",
    '  const config = Object.freeze({ environment: ' + JSON.stringify(environment) + ', apiOrigin: ' + JSON.stringify(resolvedOrigin) + ', webAuthEnabled: ' + JSON.stringify(environment === 'staging') + ' });',
    '  window.PT_RUNTIME_CONFIG = config;',
    "  if (config.environment === 'staging') document.documentElement.dataset.environment = 'staging';",
    '})();',
    ''
  ].join('\n');
  writeFileSync(resolve(target, 'js/runtime-config.js'), config);

  const manifestPath = resolve(target, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const appBase = environment === 'staging' ? '/' : '/peptide-tracker-v2/';
  manifest.id = appBase;
  manifest.start_url = appBase;
  manifest.scope = appBase;
  manifest.icons = manifest.icons.map(icon => ({ ...icon, src: appBase + 'icons/' + icon.src.split('/').pop() }));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

  const swPath = resolve(target, 'sw.js');
  const swSource = readFileSync(swPath, 'utf8');
  const expectedBase = "const APP_BASE = '/peptide-tracker-v2/';";
  if (!swSource.includes(expectedBase)) throw new Error('Unexpected service-worker APP_BASE source');
  writeFileSync(swPath, swSource.replace(expectedBase, 'const APP_BASE = ' + JSON.stringify(appBase) + ';'));

  runNode('scripts/generate-pwa-icons.mjs', [resolve(target, 'icons')]);
  const bundle = spawnSync('npx', ['--no-install', 'esbuild', 'js/report-pdf.mjs', '--bundle', '--format=esm', '--target=es2022', '--loader:.woff=dataurl', '--outfile=' + resolve(target, 'js/report-pdf.bundle.mjs')], { cwd: ROOT, encoding: 'utf8' });
  if (bundle.status !== 0) throw new Error(bundle.stderr || bundle.stdout || 'PDF bundle build failed');
  runNode('scripts/version-pwa-sw.mjs', [swPath, buildVersion]);
  runNode('scripts/cache-bust.mjs', [resolve(target, 'index.html'), buildVersion]);
  writeFileSync(resolve(target, '.nojekyll'), '');
  return { outputDir: target, environment, apiOrigin: resolvedOrigin, appBase };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = buildSite({
    outputDir: resolve(ROOT, process.argv[2] || '_site'),
    environment: process.env.PT_DEPLOY_ENV,
    apiOrigin: process.env.PT_API_ORIGIN || '',
    buildVersion: process.env.PT_BUILD_VERSION || process.env.GITHUB_SHA || 'local'
  });
  process.stdout.write('Built ' + result.environment + ' Pages site in ' + result.outputDir + '; API ' + (result.apiOrigin || 'disabled (fail-closed)') + '; base ' + result.appBase + '\n');
}
