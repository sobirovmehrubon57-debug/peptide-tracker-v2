# Staging frontend Worker deployment

This is a separate static-assets Worker for the Telegram Mini App frontend. It is not the API Worker.

## Cloudflare Workers Builds settings

Connect the repository `sobirovmehrubon57-debug/peptide-tracker-v2` and configure:

| Setting | Value |
|---|---|
| Worker project name | `peptide-tracker-frontend-staging` |
| Git branch | `main` |
| Build command | `npm run build:staging-frontend` |
| Deploy command | `npx --yes wrangler@4 deploy --config wrangler.frontend-staging.toml` |
| Enable Preview builds | Off |
| Protect with Cloudflare Access | Off |
| Root directory | `/` (repository root) |

The Git branch is `main` because this configuration is reviewed and merged through the normal PR flow. The deployment remains staging-only: the dedicated build script hardcodes and validates the staging API origin, and the dedicated Wrangler file deploys only the static frontend Worker named `peptide-tracker-frontend-staging`.

No extra build variables or secrets are required. The build writes the site to `_site`; `wrangler.frontend-staging.toml` points Static Assets at that directory and enables SPA fallback.

## Isolation guarantees

- The frontend bundle uses only `https://peptide-tracker-api-staging.sobirovmehrubon57.workers.dev`.
- The build test checks that the staging artifact does not contain the production API origin.
- The deployment uses a separate Wrangler config and a distinct Worker name.
- The frontend config contains no D1 binding, Cron Trigger, API Worker entry point, or production resource ID.
- This deployment does not alter `peptide-tracker-api`, `peptide-tracker-api-staging`, either D1 database, Telegram webhooks, or the production GitHub Pages site.
- The existing API staging Worker remains manually deployed through `.github/workflows/deploy-worker-staging.yml`; Workers Builds must not be connected to `wrangler.toml` for the API Worker.

After Cloudflare provides the frontend `workers.dev` URL, update the staging API's `APP_ORIGIN` and `MINI_APP_URL` to that exact URL in a separate reviewed PR. Only then should the staging API Worker be manually redeployed and the test bot's Mini App URL configured.
