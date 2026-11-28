# Peptide Tracker

Static Telegram Mini App frontend for personal medication records and a source-linked peptide / compound catalogue. The Telegram bot backend and settings are managed separately.

## Live application
- GitHub Pages: https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/
- Telegram bot: @my_peptide_tracker_bot

Publishing this repository updates the website. It does not change the Mini App URL configured in Telegram.

## Architecture
- index.html — screen structure and application shell
- css/app.css — responsive styling and Telegram/iOS safe-area layout
- js/catalog-data.js — built-in catalogue and source-linked pharmacokinetic data
- js/app.js — UI, local/cloud storage, records, inventory and chart logic
- scripts/validate.mjs — HTML, asset and JavaScript syntax validation
- scripts/catalog.test.mjs — catalogue and PK evidence tests

Run locally with:

    python3 -m http.server 8000

Then open http://localhost:8000.

## Checks
Requires Node.js 22 or newer:

    node scripts/validate.mjs
    node --test scripts/catalog.test.mjs

GitHub Actions runs checks on pull requests and publishes GitHub Pages after successful validation on pushes to main.

## Pharmacokinetic evidence policy
Each built-in item has an explicit human-PK evidence status. When available, cards show t½, Tmax, bioavailability, volume of distribution, protein binding, clearance, accumulation, metabolism and excretion as supported by sources.

- Regulatory label, published human study, partial evidence, preclinical-only and unknown are distinct.
- Animal half-lives are displayed separately and are never substituted into the human graph.
- Missing human values remain unknown; they are not guessed.
- CJC-1295 with DAC is kept separate from no-DAC / Mod GRF variants.
- PK values are specific to molecular form, salt, formulation, route and studied population.
- The graph is a simplified residual-dose-equivalent model, not measured plasma concentration or a prediction of clinical effect.

Research compounds contain no preset dose, cycle, stack or reconstitution instructions. Clinical PK and regulatory status must be reviewed from primary or authoritative sources before changes are merged. Status depends on indication, formulation and jurisdiction.

## Catalogue maintenance
The visible list is curated toward commonly searched compounds. Low-priority legacy entries are hidden from the default catalogue rather than deleted, so historic records remain linked. Additions and retirements should be source-backed and proposed through pull requests.

Never commit Telegram bot tokens, API keys, passwords, private health records or identifying medication records.
