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

- The branch `feat/secure-d1-backups` adds a candidate scheduled D1 export workflow. It is not active on `main` and cannot run successfully until the PR is merged and all required GitHub Actions secrets/variables are configured.
- Workflows on `main` do not yet perform a D1 export. The candidate workflow on `feat/secure-d1-backups` is scheduled daily and manually triggerable, but it has not yet been merged or run.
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

A candidate implementation is being prepared in branch `feat/secure-d1-backups` using the already-created private repository `sobirovmehrubon57-debug/peptide-tracker-backups`. It deliberately stores encrypted release assets, not SQL files in Git history or GitHub Actions artifacts. The intended policy is a daily export and a 90-day rolling retention window.

The candidate workflow:
- checks that the database reports `version: production` and that a Time Travel bookmark query succeeds before exporting;
- uses the documented Wrangler command `wrangler d1 export peptide-tracker-db --remote --output=<file>`;
- encrypts the SQL dump with `age` before upload;
- uploads only the encrypted `.sql.age` file and a non-sensitive integrity manifest as assets in the private backup repository's GitHub Release;
- deletes expired backup releases/tags after 90 days;
- never runs a restore and never uploads plaintext SQL as an Actions artifact.

Before the workflow can run, configure these values in the **application repository's** GitHub Actions settings:
- Secret `CLOUDFLARE_API_TOKEN`: a Cloudflare API token scoped to the required account D1 read/export access only. Do not use a global API key.
- Variable `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID already present in `wrangler.toml`.
- Variable `BACKUP_AGE_RECIPIENT`: an `age1...` public recipient generated for this backup. Keep the corresponding private identity offline; it must never be stored in GitHub.
- Secret `BACKUP_REPO_TOKEN`: a fine-grained GitHub token restricted to the private backup repository with Contents read/write permission, used only to create/delete releases and upload encrypted assets.

Do not paste any token or private decryption key into chat. Do not grant the Cloudflare token D1 write, Worker edit, account administration or billing permissions. The workflow fails closed if credentials are missing or the database does not report `version: production`.

This candidate workflow is not yet a verified backup. After merge and secret configuration, manually run it once, confirm a successful encrypted release in the private repository, then perform a separate test restore using an isolated test database. A successful scheduled export alone does not prove that the private key is available or that the SQL dump can be restored. Do not use production as a restore target.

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
