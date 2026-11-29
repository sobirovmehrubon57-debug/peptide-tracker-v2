# Peptide Tracker

Static Telegram Mini App frontend for personal medication records and a source-linked peptide / compound reference catalogue. The Telegram bot backend and its settings are managed separately.

## Live application
- GitHub Pages: https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/
- Telegram bot: @my_peptide_tracker_bot

Publishing this repository updates the website. It does not change the Mini App URL configured in Telegram.

## Architecture
- index.html — screen structure and application shell
- css/app.css — responsive styling and Telegram/iOS safe-area layout
- js/catalog-data.js — built-in catalogue and source-linked pharmacokinetic data
- js/app.js — UI, local/cloud storage, records, inventory and chart logic
- js/device-inventory.js — strict input parsing, device-label validation, inventory summaries and safe local-storage helpers
- js/catalog-enhancements.js — fuzzy search/transliteration, favorites, recently viewed entries, deep-link resolution and accessibility preference storage
- scripts/validate.mjs — HTML, asset and JavaScript syntax validation
- scripts/catalog.test.mjs — catalogue, PK evidence and app bootstrap regression tests

Run locally with:

    python3 -m http.server 8000

Then open http://localhost:8000.

## Checks
Requires Node.js 22 or newer:

    node scripts/validate.mjs
    node --test scripts/catalog.test.mjs scripts/device-inventory.test.mjs scripts/catalog-enhancements.test.mjs

GitHub Actions runs checks on pull requests and publishes GitHub Pages after successful validation on pushes to main.

## Catalog discovery and accessibility
The compound catalogue supports fuzzy matching across names, aliases and search terms with Cyrillic-to-Latin transliteration and small spelling-error tolerance. Favorites and the five most recently opened cards are stored locally. A compound can be opened from a `?compound=<id>` link or Telegram Mini App `start_param`; cards can be shared as deep links. PK detail rows show a field-level source link when the data provide one, otherwise the profile-level source is used. A large-text preference is stored locally.

## Pharmacokinetic evidence policy
Each built-in item has an explicit human-PK evidence status. When supported by its source, cards display terminal half-life (t½), Tmax, bioavailability, volume of distribution, protein binding, clearance, accumulation, metabolism and excretion.

- Regulatory label, published human study, partial evidence, preclinical-only and unknown are distinct.
- Animal half-lives are displayed separately and are never substituted into the human graph.
- Missing human values remain unknown; they are not guessed or copied from related molecules.
- A reported range remains a range; the graph does not collapse a dose-dependent range into a single numeric half-life.
- CJC-1295 with DAC is kept separate from no-DAC / Mod GRF variants. Full-length thymosin beta-4 is kept separate from TB-500 fragments.
- PK values are specific to molecular form, salt, formulation, route and studied population.
- The graph is a simplified residual-dose-equivalent model, not measured plasma concentration or a prediction of clinical effect.

The catalogue is curated around commonly searched / clinically studied entries. Legacy popular records previously hidden from the default list are restored; testosterone remains outside the peptide catalogue. Experimental compounds contain no preset dose, cycle, stack or reconstitution instructions. Clinical PK and regulatory status must be reviewed from primary or authoritative sources before changes are merged. Status depends on indication, formulation and jurisdiction.

## Inventory and device calculations
The calculator on the catalogue screen is for inventory reconciliation only: total active ingredient on the label, product volume, remaining stock, manufacturer-labelled device scale fields and nominal barrel capacity. It uses strict number parsing, validates labelled maximum settings against total scale capacity, supports Enter submission, copies an inventory summary and catches private-mode storage failures. It does not calculate an administration dose or convert medication amounts into U-100/U-500 marks, mg per dial unit or pen clicks.

Pen records may store manufacturer-labelled cartridge contents, total dial-window capacity and the maximum value shown in one setting when the device instructions explicitly provide them. These are stored as device metadata only; the app does not infer a dose from clicks, dial increments, cartridge volume or total units. Users must follow the exact product instructions and prescribed dose.

U-100 describes a specific insulin concentration/compatible scale, not a general peptide unit. A 0.3 ml / 0.5 ml / 1 ml barrel capacity is shown separately from the scale. Do not mix U-100, U-500 or other device systems.

## Catalogue maintenance
Additions and retirements should be source-backed and proposed through pull requests. Popular entries are pinned in the default list; old records are hidden rather than deleted only where they are clearly outside the peptide catalogue, so historical references remain intact.

The built-in catalogue data model is documented by `schemas/catalog-record.schema.json` and checked in CI by `scripts/catalog-schema.test.mjs`. Required fields include the compound name, aliases, class (`catalogType`), status (`catalogStatus`), route, units and an explicit human PK status. A numeric human `halfLifeHours` requires an HTTPS source URL and a confidence tier: `high` means an official product label, while `moderate` means a published human study. This is a source-tier classification, not a formal GRADE assessment. Unknown human t½ remains `null`; animal observations belong only in `pkDetails.nonclinical`, never in the human section.

Brand aliases are search keys, not interchangeable product instructions. Current mappings include Ozempic/Wegovy/Rybelsus → semaglutide, Mounjaro/Zepbound → tirzepatide and Saxenda/Victoza → liraglutide. Product form, indication and local approval remain brand- and jurisdiction-specific.

The catalogue supports side-by-side comparison of two records. It highlights differences in class, development/regulatory status, target, mechanism, studied route, human t½ wording, evidence tier and interpretation notes. It deliberately excludes dose schedules, preparation calculations and claims that products are interchangeable.

Never commit Telegram bot tokens, API keys, passwords, private health records or identifying medication records.


## Scheduled source-link audit
The read-only workflow `.github/workflows/data-audit.yml` runs weekly and can also be started manually. It deduplicates HTTPS URLs in the built-in catalogue, checks them with HEAD requests and a small ranged GET fallback, and writes a GitHub Actions summary with healthy, broken (confirmed 404/410), blocked/rate-limited and temporary results. Only confirmed 404/410 responses are treated as broken; access restrictions and server errors are reported separately.

This is a reachability check, not a scientific literature review or a verification of regulatory status, clinical claims, source freshness or PK accuracy. It never edits catalogue data, half-life values or confidence grades. A failed link should trigger manual source review and a pull request rather than an automatic data replacement.
