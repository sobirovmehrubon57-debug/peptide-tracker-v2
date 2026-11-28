# Peptide Tracker

A static Telegram Mini App frontend for personal medication and research-compound record keeping. The repository currently contains the web interface; the Telegram bot backend and bot configuration are managed separately.

## Live application

- GitHub Pages: https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/
- Telegram bot: @my_peptide_tracker_bot

The Telegram Mini App URL must be configured separately in the bot settings. Publishing the website does not automatically change the URL configured for the bot.

## Development

The app is currently a single-file static frontend (index.html) and does not require a build step or npm dependencies.

Run it locally with Python:

    python3 -m http.server 8000

Then open http://localhost:8000.

Run the repository checks with Node.js 22 or newer:

    node scripts/validate.mjs

The validator checks the required HTML document structure, mobile viewport metadata, duplicate HTML IDs, and syntax of inline JavaScript blocks.

## Automatic publishing

The GitHub Actions workflow in .github/workflows/pages.yml:

1. Runs validation on every pull request targeting main.
2. Runs validation on every push to main.
3. Deploys the static site to GitHub Pages only after validation succeeds.
4. Supports a manual run from the Actions tab.

One-time repository setup: open Settings → Pages → Build and deployment and select GitHub Actions as the source. After that, successful pushes to main publish the new index.html automatically.

The deployment workflow currently publishes index.html and .nojekyll. Add any future local static assets to the workflow staging step before relying on them in production.

## Catalogue and clinical-data policy

Catalogue entries are reference metadata, not treatment recommendations. Approval status depends on indication and jurisdiction. Experimental or preclinical compounds must remain clearly labelled and must not receive invented doses, cycles, reconstitution instructions, or stack recommendations.

Do not automatically rewrite pharmacokinetic parameters, dosing information, routes, contraindications, or regulatory status from unreviewed sources. Changes to medicine data should be proposed in a pull request with dated, traceable primary or authoritative sources and a human review. A graph in this app is an educational residual-dose-equivalent model, not measured plasma concentration or a prediction of clinical effect.

## Contribution workflow

- Create a focused branch from main.
- Keep changes small enough to review.
- Run node scripts/validate.mjs.
- Open a pull request and wait for validation before merging.
- Update this README when the architecture, data policy, or release process changes.

Never commit Telegram bot tokens, API keys, passwords, private health records, or other secrets.
