# PK source refresh batch — 2026-11-30

## Scope

This batch updates the cited regulatory source for three existing catalogue records. It does **not** add, infer, or recalibrate PK values. Existing values remain unchanged; tests make that invariant explicit.

## 1. Dulaglutide (d24)

- Source refreshed from the 2025 FDA TRULICITY label to the FDA 2026 prescribing information: https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/125469s065lbl.pdf
- Section 12.3 reports SC steady-state Tmax 24–72 h (median 48 h), absolute bioavailability 65% after 0.75 mg and 47% after 1.5 mg, apparent population mean central volume 3.09 L, peripheral volume 5.98 L, apparent clearance 0.142 L/h, and terminal half-life about 5 days.
- Preserve central and peripheral volumes as separate population parameters. Do not relabel their sum as Vz/F. The app's existing one-compartment CL/F-derived model remains an explicit simplification and is not changed in this source-only patch.

## 2. Lixisenatide (d25)

- Source refreshed from the 2025 FDA ADLYXIN label to the FDA 2026 prescribing information: https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf
- Section 12.3 confirms after SC administration median Tmax 1–3.5 h, apparent Vz/F about 100 L, terminal half-life about 3 h after multiple doses, and apparent clearance about 35 L/h.
- The model values remain unchanged. The label also notes exposure increases in renal impairment; this population caveat remains relevant when interpreting the reference parameters.

## 3. Pramlintide (d26)

- Source refreshed from the older 2015 FDA-hosted label PDF to the current DailyMed SYMLIN prescribing information: https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=4aea30ff-eb0d-45c1-b114-3127966328ff
- Section 12.3 reports SC dose-cohort terminal half-lives 55, 49, 51 and 48 min for 30, 60, 90 and 120 mcg, respectively; Tmax 19–21 min; absolute bioavailability about 30–40%; and no bioaccumulation on repeat dosing.
- Retain the dose-cohort range 48–55 min and the existing approximate reference value 48 min. No absolute concentration model is added because the catalogue record still lacks a compatible, independently sourced human apparent V/F or CL/F for the one-compartment model.

## Validation

- Automated catalogue tests assert the new exact source URLs.
- Automated tests assert that the existing half-life and route-specific information remain unchanged.
- This batch changes citations only; it does not claim that generic PK models for these molecules are fully validated for individual prediction.
