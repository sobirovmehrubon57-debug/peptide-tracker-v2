# Backup and recovery capability audit — 2026-11-30

## Scope and result

This is a repository/configuration audit, not a production backup or restore drill. No personal data was read, exported, modified or deleted. No Cloudflare secret, account permission, database setting or production row was changed.

| Capability | Verified in repository | Runtime/production verification |
|---|---|---|
| Browser JSON backup | Settings exports a local JSON v5 file | Code path and SHA-256 manifest implementation inspected; no real user file exported |
| JSON restore preflight | Required collections, unique IDs, basic record shapes, manifest counts and SHA-256 are checked before confirmation | Unit tests exist; no production restore performed |
| Legacy JSON import | Version 4 is accepted only after structural validation and is marked as lacking a checksum | Unit tests exist |
| Telegram CloudStorage sync | App writes/reads chunked `pt_n` and `pt_c*` keys | No live user's CloudStorage was accessed |
| Worker/D1 sync | Worker supports authenticated GET, revision-checked PUT and DELETE tombstones | Code and local Worker tests inspected; no live production data read |
| D1 schema | Migrations create `user_state` and add `deleted_at`; Worker uses revision compare-and-swap | Migration files inspected; no remote migration executed |
| Scheduled D1 export | No scheduled export workflow or backup job is configured in this repository | Not configured/verified |
| D1 Time Travel | No repository setting can establish the actual D1 storage version or plan | Not verified for this database; requires an authorized `wrangler d1 info` call |
| Separate test D1 | No test database binding is declared in `wrangler.toml` | No isolated remote D1 restore target available |
| Production restore drill | No safe non-production copy/clone is configured | Not run; production restore is intentionally prohibited in this audit |

## What the app's JSON backup protects

The Settings export serializes the browser's current app state: catalogue records, injection/history entries, settings, stock, courses, templates and diary entries. The app PIN hash is excluded. Version 5 includes a canonicalized SHA-256 checksum and per-collection record counts.

Restore parses the file and checks the app/version, required collections, unique record IDs, collection-specific fields, manifest counts and checksum before showing a confirmation dialog. Missing collections, duplicate IDs, malformed content and checksum mismatch are rejected before the state assignment. Version 4 files can still be imported, but they have no checksum and receive structural validation only.

**Important:** this is a browser/local-state backup, not a D1 SQL dump. After the user confirms an import, the app replaces its current in-memory collections, saves them locally and invokes the normal synchronization path. In Telegram that path can update Telegram CloudStorage and queue a revision-checked Worker/D1 write. Do not test restore with a real Telegram account or a production backup. Use an isolated browser profile, a synthetic anonymized fixture and a locally served app.

The downloaded JSON contains sensitive personal records (including dates, amounts and free-text notes). It is not encrypted by the app. Do not commit exports or attach them to public issues/PRs.

## Worker and D1 observations

The current Worker exposes:
- `GET /api/v1/sync`: read the authenticated user's active payload and revision, or the deletion tombstone;
- `PUT /api/v1/sync`: validate payload and expected revision, then update the user's row using revision compare-and-swap;
- `DELETE /api/v1/sync`: clear the active payload and retain a minimal tombstone/revision.

The `/health` route performs a database `SELECT 1`. The app payload is stored as JSON in `user_state.payload_json`. The repository contains migrations `0001_create_user_state.sql` and `0002_add_user_state_deleted_at.sql`. There is no Worker endpoint that returns a SQL backup, and the sync protocol is not a historical backup system.

The repository's `wrangler.toml` names the D1 database and binding, but it does not report the live database storage `version`, Cloudflare plan, Time Travel retention state or current bookmark. A binding/database ID is not evidence that Time Travel has been verified for the live database.

## Cloudflare D1 Time Travel and SQL export

According to the Cloudflare D1 documentation reviewed on 2026-11-30:
- Time Travel is provider-managed and does not need to be enabled separately.
- Retention is up to 7 days on Workers Free and 30 days on Workers Paid.
- The database must use the production storage backend; inspect the actual `version` with `wrangler d1 info peptide-tracker-db`. The documented Time Travel path is for `version: production`; legacy alpha databases use the older snapshot-based backup path.
- `wrangler d1 time-travel info peptide-tracker-db` retrieves a bookmark. A Time Travel restore overwrites the database in place and cancels in-flight queries.
- `wrangler d1 export peptide-tracker-db --remote --output=./database.sql` exports the remote D1 schema and data. A dump contains personal data and must be kept out of git, CI logs and public artifacts.

Primary references:
- [Cloudflare D1 Time Travel and backups](https://developers.cloudflare.com/d1/reference/time-travel/) (reviewed 2026-11-30; page says last updated 2026-11-20).
- [Cloudflare D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) (reviewed 2026-11-30).
- [Wrangler D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/) (reviewed 2026-11-30).

## Safe next steps before claiming recoverability

1. An operator with the proper Cloudflare account access should run `wrangler d1 info peptide-tracker-db` and record only the non-sensitive storage `version` and plan/retention evidence. Do not print tokens or account credentials.
2. Before any remote export, confirm that the operator is authorized and has the required D1 permissions. Save the resulting SQL outside the repository in a restricted backup location. Do not upload it as a GitHub Actions artifact.
3. Create or designate a separate non-production D1 database and apply the checked-in migrations there. Do not use the production database as a restore target.
4. Restore the SQL dump into that separate test database and verify the schema, row counts, JSON validity and representative revision/deletion states without exposing user payloads.
5. For Time Travel, inspect a bookmark and document the runbook; perform any restore test only on a separate test database. Never run `wrangler d1 time-travel restore` against production as part of routine CI or an autonomous repository task.
6. Establish an independently retained periodic export before relying on Time Travel as the only recovery mechanism. Define retention, encryption, access control and restore ownership outside this repository.

## Limitations of this audit

No Cloudflare account connector/credentials or isolated remote test database were available to this run. Therefore it did not:
- run `wrangler d1 info` against the live database;
- invoke remote D1 export;
- inspect the live Time Travel bookmark or retention entitlement;
- restore a dump or Time Travel bookmark;
- verify production recoverability.

Those items remain explicitly unverified rather than simulated or inferred from the repository config.
