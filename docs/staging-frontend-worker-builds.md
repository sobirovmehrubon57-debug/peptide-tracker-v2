# Staging frontend Worker deployment

This is a separate static-assets Worker for the standalone web app and Telegram Mini App frontend. It serves static assets and proxies `/api/*` and `/health` to the isolated staging API so browser sessions remain same-origin (important for iOS Safari).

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

The build writes the site to `_site`; `wrangler.frontend-staging.toml` points Static Assets at that directory and enables SPA fallback. The frontend Worker uses the runtime `API_ORIGIN` variable to proxy API requests to the staging API Worker. This keeps browser API calls on the same origin as the PWA.

## Isolation guarantees

- The frontend bundle uses the frontend Worker origin for API calls; the frontend Worker proxies those requests only to `https://peptide-tracker-api-staging.sobirovmehrubon57.workers.dev`.
- The build test checks that the staging artifact does not contain the production API origin.
- The deployment uses a separate Wrangler config and a distinct Worker name.
- The frontend config contains no D1 binding, Cron Trigger, or production resource ID; it contains only the staging API upstream origin.
- This deployment does not alter `peptide-tracker-api`, `peptide-tracker-api-staging`, either D1 database, Telegram webhooks, or the production GitHub Pages site.
- The existing API staging Worker remains manually deployed through `.github/workflows/deploy-worker-staging.yml`; Workers Builds must not be connected to `wrangler.toml` for the API Worker.

The frontend Worker is configured as the staging API's exact `APP_ORIGIN` and `MINI_APP_URL`. After merging, manually deploy the staging API with the staging-only migration enabled and register the webhook so Telegram begins delivering callback-query updates.
