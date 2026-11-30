# Review of external PK catalog files — 2026-11-30

## Scope and result

Reviewed the two files supplied in the conversation on 2026-11-30:

- `pk_catalog.json` — 70 records, 30,181 bytes.
- `pk_catalog.csv` — 70 records, 8,443 bytes.

The files are useful as a **secondary review dataset**, but they are not safe as a direct replacement for the app's curated PK records or as an automatic switch for enabling the concentration graph.

JSON contains richer structure than CSV. In this snapshot:

| Field / feature | JSON | CSV |
|---|---:|---:|
| Records | 70 | 70 |
| Evidence levels | A_absolute_mgL: 17; A_verify: 3; B_relative_percent: 20; C_D_no_chart: 22; in_app: 3; not_found: 5 | Same level labels |
| Model identifier and route/form | Yes | No |
| Per-parameter value/min/max objects | Yes | Flattened to central values |
| Source URL arrays | Yes | No |
| Weight-based flags and per-kg volume | Yes | No |
| Verification notes | Yes | Yes, as a text column |

Across JSON records, 39 have a non-null half-life, 30 have Tmax, 17 have V/F, 13 have CL/F, 7 have bioavailability, 17 have at least one source URL, and 23 have verification notes. These counts describe the file, not the number of records eligible for the app's concentration model.

## What can be reused safely

1. **Cross-checking existing curated cards.** Several high-tier entries correspond to cards already present in the app, including exenatide IR, teriparatide, octreotide IR, icatibant, ganirelix, teduglutide, vosoritide, setmelanotide, injectable calcitonin, erdafitinib and pemigatinib. The app already stores its own source-linked clinical context and, for a number of these, population/route-specific PK notes. The external values should be compared field by field; they must not overwrite the curated records just because the external file calls them `A_absolute_mgL`.

2. **Preserving uncertainty.** The JSON ranges and `verify` notes are useful review leads. They should be retained as ranges and caveats, never collapsed to a single value without a documented reason.

3. **Finding missing research tasks.** The `A_verify` and `B_relative_percent` groups provide a queue for source review. They do not automatically qualify for an absolute concentration curve.

4. **Keeping unknowns explicit.** The `C_D_no_chart` and `not_found` groups should remain without a human concentration curve where the file itself says human PK is absent, unmeasured, preclinical-only, or not found.

## Why the JSON cannot be bulk-loaded into the graph

The app's `js/pk-model.js` does not enable a concentration curve from a half-life and a tier label alone. It requires the selected catalogue record to have compatible human evidence for t½, Tmax and apparent V/F or CL/F, with parameter-level provenance (source URL, year, population, dose, route and evidence type), plus a compatible concentration model. The external JSON mostly provides one source URL per compound and a general verification list; it does not provide that complete provenance for each parameter.

There are also material model/formulation issues in the supplied records:

- **Retatrutide:** the JSON explicitly says `ka=0.055 1/h` is an assumption selected to match Tmax. That assumption must not be presented as a measured parameter. The app already has a separately curated retatrutide model; the external values need a field-by-field reconciliation before any replacement.
- **Teriparatide and calcitonin:** the supplied rows lack apparent V/F or CL/F and flag unit conversion for calcitonin. They cannot independently supply the app's absolute concentration model.
- **Teduglutide and vosoritide:** the file marks these as weight-based / per-kg cases; a single fixed-volume model would be inappropriate. Vosoritide's note is specific to pediatric achondroplasia.
- **Oral semaglutide:** the JSON gives bioavailability as a range and distinguishes absolute V from V/F. The note estimates V/F at roughly 800–2000 L; those bases must not be interchanged. Oral exposure is highly variable and administration conditions matter.
- **Infigratinib:** the file itself reports conflicting half-life and V/F ranges and nonlinear PK. A single one-compartment curve would hide that uncertainty.
- **Lanreotide Autogel:** the model is `depot_flip_flop`; depot release must not be represented as ordinary terminal elimination.
- **Eptifibatide:** its own note says an IV infusion model is required; a simple extravascular absorption curve is not interchangeable.
- **Sermorelin:** the supplied apparent volume is calculated rather than directly reported, as the note acknowledges.

These are not merely display details: mixing formulation, route, population, parameter basis or release mechanism can create a misleading curve.

## Import decision

- Do not replace `js/catalog-data.js` or `js/catalog-education.js` from either file.
- Do not enable new graph records solely from `level=A_absolute_mgL`.
- Do not copy animal/preclinical half-lives into human PK fields.
- Use the JSON, not the CSV, as the source for any future manual reconciliation because it retains ranges, model names, routes, source URLs and weight-based flags.
- For each proposed new graph, first verify the exact molecule/formulation/route against the primary source and add field-level evidence to the app's existing human-PK structure. Only then add a regression test for that record and the model's output.

This review intentionally makes no changes to user records, dosing, schedules, the production database, or existing PK curves. It records why a bulk import would be unsafe and how to use the supplied dataset without losing its uncertainty.
