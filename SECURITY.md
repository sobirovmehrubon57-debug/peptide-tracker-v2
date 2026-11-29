# Security and privacy notes

## Runtime data

The frontend stores personal records in browser local storage. When used as a Telegram Mini App, it can also synchronize the app-owned CloudStorage keys and a per-Telegram-user record in Cloudflare D1 through the Peptide Tracker Worker. These records may include compound names, administration dates and amounts, notes, reported effects, inventory and diary entries.

Telegram initData is verified by the Worker before access to a user's D1 record. The app PIN is an interface lock, not encryption for browser storage, Telegram CloudStorage or downloaded JSON backups. The JSON backup contains personal records and must be treated as sensitive information; the PIN hash is intentionally excluded from exports and stripped by the Worker before persistence.

## Deletion and retention

The Settings clear-data action requires the explicit confirmation word `УДАЛИТЬ`. In Telegram, the app removes its own `pt_n` and `pt_c*` CloudStorage keys and sends an authenticated DELETE to the sync Worker. D1 removes the active personal payload and keeps only a minimal tombstone (Telegram user ID, deletion timestamp and revision) to prevent updated clients from silently re-uploading stale snapshots. This does not erase provider-managed historical backups, downloaded backups or other copies outside the app. Do not promise complete physical erasure from provider backups.

## Deployment credentials

The Worker expects `TELEGRAM_BOT_TOKEN` to be configured as a Cloudflare Worker secret. The deploy workflow reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from GitHub Actions secrets. Never put these values in source files, `wrangler.toml`, issue text, commit messages or logs. The D1 database identifier and allowed frontend origin are configuration values, not authentication secrets.

Repository code review cannot verify whether GitHub or Cloudflare secrets are actually configured, nor can it inspect provider account settings. Verify those values in their dashboards; never paste secret values into an issue or chat.

## D1 recovery

Cloudflare D1 Time Travel availability and retention depend on the database storage backend and account plan. Verify the actual database `version` with `wrangler d1 info` before relying on point-in-time recovery. Restoring a timestamp or bookmark overwrites the database; test recovery in a safe environment and never use a production restore as an unapproved test. See the [official D1 Time Travel documentation](https://developers.cloudflare.com/d1/reference/time-travel/).
