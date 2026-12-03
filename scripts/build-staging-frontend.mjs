import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSite } from './build-pages.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const STAGING_FRONTEND_ORIGIN = 'https://peptide-tracker-frontend-staging.sobirovmehrubon57.workers.dev';
export const STAGING_API_ORIGIN = 'https://peptide-tracker-api-staging.sobirovmehrubon57.workers.dev';

export function buildStagingFrontend({
  outputDir = resolve(ROOT, '_site'),
  buildVersion = process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA || 'staging'
} = {}) {
  return buildSite({
    outputDir,
    environment: 'staging',
    apiOrigin: STAGING_API_ORIGIN,
    buildVersion
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = buildStagingFrontend({ outputDir: resolve(ROOT, process.argv[2] || '_site') });
  process.stdout.write(
    'Built staging frontend in ' + result.outputDir +
    '; API ' + result.apiOrigin +
    '; base ' + result.appBase + '\n'
  );
}
