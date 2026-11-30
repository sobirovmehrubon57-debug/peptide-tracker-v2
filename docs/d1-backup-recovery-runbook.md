# D1 backup and recovery runbook

**Status checked:** 2026-11-30

## What exists in this repository

- `wrangler.toml` declares Worker `peptide-tracker-api` with D1 binding `DB`, database name `peptide-tracker-db`, and migrations directory `migrations/`.
- `migrations/0001_create_user_state.sql` creates `user_state` with a Telegram account key, JSON payload, optimistic revision and update timestamp.
- `migrations/0002_add_user_state_deleted_at.sql` adds a nullable `deleted_at` tombstone timestamp.
- Worker `GET /api/v1/sync` reads the authenticated user's active payload or reports a tombstone; `PUT` uses an expected revision and clears a tombstone only on a successful new write; `DELETE` writes an empty payload and increments the revision. The Worker tests cover authentication, idempotent deletion, tombstone reads and revision conflicts.
- The client removes only its own Telegram CloudStorage keys (`pt_n` and `pt_c*`) before sending the authenticated D1 DELETE request.
- Client JSON exports now use version 5, a canonical SHA-256 checksum and per-collection counts. Restore validates all collections and checks the manifest before showing the explicit confirmation; legacy version 4 files remain structurally importable without a checksum.

## What is not configured or verified

- There is no D1 export workflow, R2 bucket binding, Cloudflare Workflow, retention job or scheduled SQL export in this repository.
- The GitHub Actions workflows cover Pages, browser E2E, source-link audit and Worker deployment; none performs a D1 export.
- The inspection run did not have authorized Cloudflare account access or verified export permissions. It did not attempt a remote export, enumerate production bookmarks, inspect production row counts, or restore production D1.
- The actual D1 backend version (`production` versus legacy `alpha`) and the account's Workers Free/Paid plan are not visible in `wrangler.toml`. A binding ID does not prove either.
- No separate test D1 database was provisioned during this run. Mock Worker tests are not a physical SQLite/D1 restore drill.

Do not infer production recoverability from passing GitHub Actions. Do not add a Cloudflare token or broaden account permissions without a separate explicit authorization. A remote SQL export can contain all personal records and must not be committed to this repository or printed in logs.

## Cloudflare Time Travel facts

As of 2026-11-30, Cloudflare's official D1 documentation states:

- Time Travel is always enabled for databases using the production storage backend.
- Retention is **7 days on Workers Free** and **30 days on Workers Paid**.
- The database must report `version: production` in `wrangler d1 info <database>`; legacy `version: alpha` databases use the older snapshot backup API.
- A Time Travel restore overwrites the database in place and cancels in-flight queries. It is destructive, not a safe clone operation.
- Time Travel history does not replace a separately retained SQL export for longer retention.

Sources:
- [Cloudflare D1 Time Travel and backups](https://developers.cloudflare.com/d1/reference/time-travel/) (updated 2026-11-20)
- [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/) (updated 2026-11-20)
- [Wrangler D1 commands](https://developers.cloudflare.com/d1/wrangler-commands/)

The plan-specific retention and backend version have not been verified for this actual database. Run `wrangler d1 info peptide-tracker-db` from an authorized account session and record only the non-sensitive `version` and plan confirmation in an operations record.

## Safe recovery procedure

### 1. Before touching production

1. Confirm the incident, target database name, exact UTC recovery point and person authorizing the operation.
2. Pause application writes through an approved maintenance process; do not rely on an old client snapshot being harmless.
3. From an authorized Cloudflare session, inspect `wrangler d1 info peptide-tracker-db`. Confirm the correct account/database and `version: production` before using Time Travel.
4. Obtain a fresh remote SQL export to a private, access-controlled location, if the account token has the required export permission. Do not store it in Git, an issue, a PR, Actions logs or chat.
5. Record the current bookmark with `wrangler d1 time-travel info peptide-tracker-db`. Keep the output private; bookmarks are operational recovery metadata.

### 2. Test restore outside production

1. Create a separate test D1 database or use a local D1 database. Never point a restore command at the production database for a drill.
2. Apply the repository migrations to the test database.
3. Import a private test SQL export into the test database using Wrangler's documented local/remote import procedure. If no safe test export exists, seed synthetic rows only; do not copy live personal records.
4. Verify schema presence (`user_state`, `revision`, `updated_at`, `deleted_at`), valid JSON payloads, unique account keys and expected row counts. Use synthetic data and aggregate counts; do not print Telegram IDs or payload contents.
5. Run the Worker test suite. Verify GET/PUT/DELETE, tombstone handling, idempotent deletion and revision conflicts against the test data.
6. Confirm the app's version 5 JSON export validates its checksum and that a deliberately modified payload is rejected without changing local data.
7. Record the tested Wrangler version, test database, export checksum, migration set, validation results and operator. Do not claim production recovery has been tested.

### 3. Production point-in-time recovery

This section is an operator procedure, **not an authorization to run it automatically**.

1. Obtain a separate explicit production-recovery approval.
2. Record the current bookmark and a fresh export before restore.
3. Use `wrangler d1 time-travel info peptide-tracker-db --timestamp="<UTC RFC3339 timestamp>"` to resolve the requested point to a bookmark.
4. Review the resolved time and target database with a second operator.
5. Only the authorized operator may run `wrangler d1 time-travel restore peptide-tracker-db --bookmark="<approved bookmark>"` interactively after confirming the destructive warning.
6. Preserve the previous bookmark returned by the command so an accidental restore can be undone.
7. Verify schema, migrations, aggregate row counts, JSON validity and Worker health before resuming writes. Do not log account IDs or payloads.
8. Because restoring an older point may also roll back revisions and deletion tombstones, review client sync state before reopening the app. Do not assume that a restored database plus stale local devices is automatically conflict-free.

## Independent longer-term backups

If retention beyond Time Travel is required, design a separate D1-to-R2 export using Cloudflare's documented Workflow/REST approach. It requires a deliberately scoped Cloudflare permission, a private R2 bucket, encryption/access policy, retention lifecycle, integrity manifest and a tested restore drill. None of those resources or credentials is configured by this repository today. Do not implement this by committing secrets or placing production SQL exports in GitHub Actions artifacts.

## Evidence and limits

This runbook documents the repository configuration and official Cloudflare product behavior checked on 2026-11-30. It does **not** prove the actual database uses the production storage backend, does not identify the account plan, does not prove a remote export permission, and does not claim that any production restore has been performed.


## Local synthetic migration/export/restore smoke drill

The repository validation workflow now runs `python3 scripts/d1-sqlite-restore-drill.py`. The script uses Python's standard-library SQLite engine in a temporary directory and synthetic fixture rows only. It:

1. applies both checked-in SQL migrations in order;
2. checks the resulting `user_state` columns and JSON validity constraint;
3. inserts one synthetic active row and one synthetic deletion tombstone;
4. writes a temporary SQL dump and computes its SHA-256 digest;
5. restores the dump into a second, isolated SQLite database;
6. compares the rows, payload JSON, revision and tombstone timestamp, and runs SQLite `PRAGMA integrity_check`.

This is a useful regression test for the repository's migration SQL and an ordinary SQLite dump/restore path. **It is not a Cloudflare D1 export or D1 restore drill.** It does not authenticate to Cloudflare, prove the production D1 backend version, verify the Workers plan or Time Travel retention, inspect production data, or validate Wrangler export/import permissions. The synthetic rows are discarded with the temporary directory and no SQL export is retained in CI artifacts.

The actual remote D1 backup/recovery blocker therefore remains open: an authorized operator still needs to verify the actual database and provision a separate test D1 (or approved isolated test target), then perform and record a test-only remote export/import. No production restore is part of this test.
