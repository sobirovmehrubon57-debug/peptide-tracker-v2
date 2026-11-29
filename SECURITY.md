# Security policy

## Reporting a vulnerability

Please use the Report a vulnerability option in this repository's GitHub Security tab to report security issues privately. Do not publish exploitable details in public issues.

## Sensitive information

Do not commit Telegram bot tokens, API keys, passwords, private health records, or identifying medication records. If a secret is exposed, revoke or rotate it immediately; deleting it in a later commit does not make the exposed value safe.

## Scope

This repository contains a static frontend. The Telegram bot backend, hosting credentials, and bot configuration may live in separate systems and need their own security review.


## Runtime data handling

The app stores user records in browser storage and, when opened through Telegram with valid Mini App data, can synchronize them through Telegram Cloud Storage and the Peptide Tracker Worker into D1, partitioned by Telegram user ID. Records may include compound names, administration dates and amounts, notes, reported effects, stock information and diary entries.

The app PIN controls access to the interface; it does not encrypt browser storage or JSON backup files. Backups therefore need the same care as other personal health-related records. The JSON export intentionally omits the PIN hash, and the Worker also removes `settings.pinHash` before persisting a sync payload.

## Deployment credentials

The Worker expects `TELEGRAM_BOT_TOKEN` to be configured as a Cloudflare Worker secret. The deployment workflow reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from GitHub Actions secrets. Do not put these values in `wrangler.toml`, source files, workflow text, issues or logs. The D1 database identifier and allowed frontend origin in `wrangler.toml` are configuration identifiers, not authentication secrets.

Repository code review cannot verify whether GitHub or Cloudflare secrets are actually configured, nor can it inspect provider backup settings. Confirm those settings in the respective dashboards and perform a restore test in a non-production environment before relying on them.


## Deletion and retention limitation

The current sync API exposes GET and PUT for the per-user state; it does not expose a dedicated user-data deletion endpoint. The app's clear-data action writes an empty active payload rather than proving physical erasure from provider-side backups or retained copies. Do not promise complete server-side erasure until a deletion flow, retention policy and provider-level verification have been implemented and tested.
