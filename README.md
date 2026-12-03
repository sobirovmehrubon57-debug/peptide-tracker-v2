# Peptide Tracker

[![Validate and deploy GitHub Pages](https://github.com/sobirovmehrubon57-debug/peptide-tracker-v2/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/sobirovmehrubon57-debug/peptide-tracker-v2/actions/workflows/pages.yml)

Static Telegram Mini App frontend for personal medication records and a source-linked peptide / compound reference catalogue. The Telegram bot backend and its settings are managed separately.

## Live application
- GitHub Pages: https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/
- Telegram bot: @my_peptide_tracker_bot

Publishing this repository updates the website. It does not change the Mini App URL configured in Telegram.

### Telegram bot welcome message

The Cloudflare Worker also handles Telegram's `/start` webhook at:

`https://peptide-tracker-api.sobirovmehrubon57.workers.dev/telegram/webhook`

Configure these Worker secrets (never commit or share their values):

- `TELEGRAM_BOT_TOKEN` — the existing bot token, also used to validate Mini App initData.
- `TELEGRAM_WEBHOOK_SECRET` — a separate random secret (1–256 characters; use letters, digits, underscores or hyphens).

After deploying the Worker, register the webhook with Telegram's Bot API. Run this locally in a terminal after setting the two environment variables; do not paste the token into chat or commit it:

```sh
curl -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=https://peptide-tracker-api.sobirovmehrubon57.workers.dev/telegram/webhook" \
  --data-urlencode "secret_token=${TELEGRAM_WEBHOOK_SECRET}"
```

Telegram will then send updates to the Worker. A `/start` message receives a welcome message and an inline Web App button pointing to the existing GitHub Pages Mini App. The webhook validates Telegram's `X-Telegram-Bot-Api-Secret-Token` header; it does not read or modify D1 user records. To check registration, call Telegram's `getWebhookInfo` method locally using the same token. Re-register with `setWebhook` if the Worker URL or secret changes.

## Architecture
- index.html — screen structure and application shell
- css/app.css — responsive styling and Telegram/iOS safe-area layout
- js/catalog-data.js — built-in catalogue and source-linked pharmacokinetic data
- js/catalog-education.js — per-compound clinical context, evidence strength, safety notes, research duration and source links
- js/app.js — UI, local/cloud storage, records, inventory and chart logic
- js/device-inventory.js — strict input parsing, manufacturer-label validation, pen-scale dose conversion, inventory summaries and safe local-storage helpers
- js/historical-entry.js — strict validation for bulk backdated journal entries without changing stock balances
- js/catalog-enhancements.js — fuzzy search/transliteration, favorites, recently viewed entries, deep-link resolution and accessibility preference storage
- scripts/validate.mjs — HTML, asset and JavaScript syntax validation
- scripts/cache-bust.mjs — commit-based cache-busting for every local CSS/JS asset in the published site
- eslint.config.mjs — baseline static lint rules, including unused-variable warnings
- scripts/catalog.test.mjs — catalogue, PK evidence and app bootstrap regression tests

Run locally with:

    python3 -m http.server 8000

Then open http://localhost:8000.

## Checks
Requires Node.js 22 or newer:

    node scripts/validate.mjs
    node --test scripts/catalog.test.mjs scripts/catalog-schema.test.mjs scripts/device-inventory.test.mjs scripts/catalog-enhancements.test.mjs scripts/catalog-discovery.test.mjs scripts/cache-bust.test.mjs
    npm run test:math
    npx --yes eslint@10.16.0 --config eslint.config.mjs "js/**/*.js" "scripts/**/*.mjs"

GitHub Actions runs tests and ESLint on pull requests and publishes GitHub Pages after successful validation on pushes to main. At deploy time, every local CSS and JavaScript URL receives the current commit SHA as its cache key, so manually maintained version strings cannot leave users on stale assets.

## Backup, restore and personal data

The Settings screen includes a JSON backup export and restore flow. A backup contains the catalogue snapshot, administration records, settings, stock, courses, templates and diary entries. The app PIN hash is deliberately excluded; restoring a backup keeps the PIN currently configured on that device. The PIN is an app access lock, not encryption for the downloaded file or browser storage.

New exports use the `peptide-tracker` version 5 format with a manifest containing collection counts and a SHA-256 checksum over a canonicalized payload. Restore validates all required collections and unique record IDs, checks manifest counts and verifies the checksum before asking for confirmation. This preflight is a dry-run: it does not change data. A checksum mismatch, partial file or malformed collection is rejected without changing current data. Legacy version 4 backups remain importable after structural validation, but they have no checksum and are explicitly identified as such. Before confirming any restore, keep a separate copy of the current data when you may need to roll back.

The JSON backup contains personal administration dates, amounts, notes, reported effects, stock and diary information. Treat it as sensitive personal data and store it somewhere private. Telegram Cloud Storage and the Worker/D1 service are synchronization paths, not a substitute for an independently retained backup. This repository does not currently configure or verify scheduled D1 exports or a production database restore. Provider-level database backups and a restore drill must be configured and checked separately; CI success does not prove that production data can be recovered. Cloudflare D1 also documents provider-managed Time Travel for databases on its production storage backend; verify the database's actual `version` with `wrangler d1 info` before relying on it. Retention depends on the Cloudflare plan, and a Time Travel restore overwrites the database, so test the procedure outside production first ([Cloudflare D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)). The current clear-data flow sends an authenticated DELETE request to the Worker. The Worker clears the active D1 payload and retains a minimal revision tombstone; it does not delete provider Time Travel history, downloaded JSON backups or other external copies. The repository does not configure a scheduled D1 export or verify a production restore. See [the backup and recovery capability audit](./docs/backup-recovery-capability-audit-2026-11-30.md) for what is implemented, what remains unverified, and the safe test-only recovery procedure. For the operator's detailed test-only runbook and separately approved production recovery procedure, see [D1 backup and recovery runbook](./docs/d1-backup-recovery-runbook.md).

## Pen calculator

The catalogue screen includes a pen calculator that derives a device-scale setting and corresponding liquid volume from the prescribed amount and the total active-ingredient content, cartridge volume and total dose scale printed for the same pen/cartridge. The user must explicitly confirm that the figures refer to the same device and that its scale is proportional to the labelled contents. The calculator checks the stated device increment and maximum window value; it does not round an unachievable setting or automatically split a dose. Device-specific instructions and the prescription remain authoritative.

The stock screen estimates pen-cartridge depletion from completed injection records linked to that exact cartridge. It uses only supported mg/mcg records from the last 30 days, excludes pending/skipped/future entries and unrelated stock, and requires at least two recorded administrations plus seven days of observation. The calculation reuses any legacy per-injection priming allowance already stored for the same cartridge. It reports an approximate average consumption and stock runway, not a dosing recommendation or a guaranteed depletion date; it never converts pen dial units or liquid volume into medication amounts.

## Catalog discovery and accessibility
The compound catalogue supports fuzzy matching across names, aliases and search terms with Cyrillic-to-Latin transliteration and small spelling-error tolerance. Favorites and the five most recently opened cards are stored locally. A compound can be opened from a `?compound=<id>` link or Telegram Mini App `start_param`; cards can be shared as deep links. PK detail rows show a field-level source link when the data provide one, otherwise the profile-level source is used. A large-text preference is stored locally.

The personal administration picker searches all non-archived visible catalogue records and filters them by route/form, compound class and curated focus area. Every visible record can be used for personal logging, future reminders, schedules and templates regardless of whether it is approved, investigational, preclinical, mixed or user-submitted. The development/evidence status remains separate from tracking access: personal scheduling is not an approval, safety or efficacy statement. Doses, intervals and course durations are entered by the user; the app does not recommend them. Oral solid-form records store dosage form, unit count and per-unit strength; the journal keeps the computed total active amount in the source unit. Oral liquids can be recorded by active amount or volume. Volume-only entries in mL remain in the journal but are not converted into mg-equivalent values or used by the mass-based PK graph without a concentration-based conversion.

## Pharmacokinetic evidence policy
Each built-in item has an explicit human-PK evidence status. When supported by its source, cards display terminal half-life (t½), Tmax, bioavailability, volume of distribution, protein binding, clearance, accumulation, metabolism and excretion.

- Regulatory label, published human study, partial evidence, preclinical-only and unknown are distinct.
- Animal half-lives are displayed separately and are never substituted into the human graph.
- Missing human values remain unknown; they are not guessed or copied from related molecules.
- A reported range remains a range; the graph does not collapse a dose-dependent range into a single numeric half-life.
- CJC-1295 with DAC is kept separate from no-DAC / Mod GRF variants. Full-length thymosin beta-4 is kept separate from TB-500 fragments.
- PK values are specific to molecular form, salt, formulation, route and studied population.
- For compounds with source-backed human t½, Tmax and apparent V/F or CL/F for the exact formulation and route, the PK chart uses a simplified one-compartment model with first-order absorption. The chart displays an apparent-compartment dose-equivalent amount in mg, derived as estimated plasma concentration × apparent V/F, and combines only completed records for the selected compound at their recorded timestamps. This is not a measured total-body mass across all tissues, not a laboratory measurement and not a validated individual prediction; study-population and dose-range limits still apply.

The catalogue is curated around commonly searched / clinically studied entries. Legacy popular records previously hidden from the default list are restored; testosterone remains outside the peptide catalogue. The catalogue is designed to contain detailed, neutral scientific and clinical reference information: biological target and mechanism, approved or investigated contexts, evidence strength, published study design and duration, known adverse effects, contraindications, interactions, monitoring considerations and direct source links. For experimental compounds, unknowns must be stated explicitly rather than filled by analogy.

Published study duration and endpoints may be described as research facts, with the study population and phase identified; they must never be presented as a recommended personal course. The catalogue does not prescribe or generate self-use dose schedules, titration, frequency, cycles, stacks, reconstitution or storage instructions for experimental substances. Approved medicines should be described only in the context of their exact formulation, indication, jurisdiction and current official label. Clinical PK and regulatory status must be reviewed from primary or authoritative sources before changes are merged.




## Catalogue maintenance
Additions and retirements should be source-backed and proposed through pull requests. Popular entries are pinned in the default list; old records are hidden rather than deleted only where they are clearly outside the peptide catalogue, so historical references remain intact.

The built-in catalogue data model is documented by `schemas/catalog-record.schema.json` and checked in CI by `scripts/catalog-schema.test.mjs`. Required fields include the compound name, aliases, class (`catalogType`), status (`catalogStatus`), route, units and an explicit human PK status. A numeric human `halfLifeHours` requires an HTTPS source URL and a confidence tier: `high` means an official product label, while `moderate` means a published human study. The optional `catalogCuration` marker distinguishes source-reviewed enrichment from untouched user-submitted reference records; `mixture`, `componentIds` and `compositionNote` preserve product composition without assigning a synthetic half-life. This is a source-tier classification, not a formal GRADE assessment. Unknown human t½ remains `null`; animal observations belong only in `pkDetails.nonclinical`, never in the human section. The built-in catalogue may store evidence summaries, trial duration/endpoints, safety considerations and monitoring context with source links. It does not store preset self-use doses, frequency/cycle schedules, stack recommendations, reconstitution or storage instructions; personal administration records remain separate from catalogue metadata.

Brand aliases are search keys, not interchangeable product instructions. Current mappings include Ozempic/Wegovy/Rybelsus → semaglutide, Mounjaro/Zepbound → tirzepatide and Saxenda/Victoza → liraglutide. Product form, indication and local approval remain brand- and jurisdiction-specific.

The catalogue supports side-by-side comparison of two records. It highlights differences in class, development/regulatory status, target, mechanism, studied route, human t½ wording, evidence tier and interpretation notes. It excludes self-use dose schedules and preparation calculations, and never claims that different products are interchangeable. Detail cards separately show cited clinical context, study duration, safety limitations and source references. The corresponding structured records live in `js/catalog-education.js`; each built-in entry must have non-empty context, evidence, safety and study-duration fields, at least two individually evidence-labelled effects, and at least one HTTPS source, enforced by `scripts/catalog-education.test.mjs`. The registry covers 113 searchable records: 68 built-in entries plus 45 imported reference records. Imported mixtures with unknown compositions are explicitly labelled as unidentified rather than assigned invented mechanisms. The compound detail view no longer includes share/copy-link buttons. Each effect is explicitly labelled as approved clinical action, human clinical/pharmacology evidence, limited human evidence, animal/cell research or theoretical hypothesis. Preclinical findings and hypotheses must not be presented as demonstrated human efficacy.

Never commit Telegram bot tokens, API keys, passwords, private health records or identifying medication records.


## License

The application source code is licensed under **GNU Affero General Public License v3.0 only (AGPL-3.0-only)**. See [LICENSE](./LICENSE) for the complete license text. Under section 13, operators of a modified version that supports remote network interaction must offer its Corresponding Source to users interacting with that version remotely. AGPL does not prohibit commercial use, paid distribution, hosting or support.

The catalogue/reference-data licensing status is separate. This repository does not currently grant a CC BY 4.0 license or another blanket reuse license for the catalogue database. Third-party source materials remain subject to their own rights and terms. See [DATA-LICENSE.md](./DATA-LICENSE.md) before reusing catalogue contents.

This is a project licensing notice, not legal advice. Dual licensing or a separate commercial license requires control of all relevant copyright and database rights, including rights in any external contributions.

## Scheduled source-link audit
The read-only workflow `.github/workflows/data-audit.yml` runs weekly and can also be started manually. It inventories HTTPS URL fields in both the built-in catalogue and the education registry, deduplicates them, checks reachability with HEAD and a small ranged GET fallback, and writes a GitHub Actions summary. The report separates direct valid links, redirects, confirmed 404/410 links, blocked/rate-limited responses, temporary errors, records without HTTPS sources and records that still require scientific match review.

Reachability is not scientific validation: a successful response does not prove that the linked document supports the exact molecule, salt/formulation, route, population or PK parameter. Scientific mismatches are not inferred by the network probe; they remain explicitly marked for manual review. Confirmed 404/410 results are reported but do not fail the scheduled workflow, because a moved document or provider-side response must be triaged rather than treated as a flaky CI gate. The audit never edits catalogue data, half-life values or confidence grades. A source correction requires a verified authoritative replacement and a pull request.

## Historical journal entries

The administration form accepts one past date per line for bulk backfilling. The selected time is reused for every date; duplicate, invalid and future dates are rejected. Bulk backfilled records are marked completed so the journal timeline and PK chart use their actual timestamps. They do not consume current vial or consumable balances. Existing journal records can be edited or deleted from the history screen.


## Schedule editor and calendar

The schedule wizard supports daily, selected-weekday, interval and explicit-date recurrence, plus a calendar, edit, pause and resume controls. The user must enter the repeat pattern, start date, duration, interval (when relevant), days and times. New schedules do not prefill a frequency, duration, time or dose; the dose is copied only from the user's current administration form and is never recommended or generated by the app. Existing future pending events are replaced only after explicit confirmation; completed, skipped and past journal entries are preserved. Duplicate pending date/time entries are rejected. Shifting a schedule by one day is blocked when it would collide with another record.

Schedule times are interpreted in the device's current local time zone, whose IANA name is stored with the schedule. The editor warns when the device time zone differs from the saved one. A local time that does not exist during the spring daylight-saving transition is rejected; for the repeated hour during the autumn transition, the first occurrence is used. This is local-wall-time scheduling, not a fixed-time-zone travel scheduler. Telegram reminders are shown only while the Mini App is open; this project does not configure background push notifications. The app does not recommend doses, frequency or course duration.

## Deleting synchronized personal data

The Settings screen requires the explicit confirmation word `УДАЛИТЬ` before clearing account records. In Telegram, the app removes only its own CloudStorage keys (`pt_n` and `pt_c*`) and sends an authenticated DELETE request to the Worker. D1 clears the active personal payload and retains a minimal tombstone (Telegram user ID, revision and deletion time) so updated devices do not silently restore stale snapshots. This does not erase provider Time Travel backups, downloaded JSON exports or copies outside the app; retention depends on the provider and its policies.
