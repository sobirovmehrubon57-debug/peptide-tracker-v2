# PK source cross-check batch 3 — 2026-11-30

## Scope and decision

This batch reviews four records whose source-to-field mapping remained incomplete: glucagon (d29), subcutaneous pasireotide (d59), KIN-3248 (d34), and kisspeptin-10 (d51).

**Implementation outcome:** documentation only. No PK parameter, model, route, trackability flag, graph eligibility, schema, user record, migration or production D1 data was changed.

## Findings

### 1. Glucagon — catalogue record d29

**Primary source:** [DailyMed Glucagon for Injection label, updated August 11, 2026, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8cc40354-b5ac-45b6-a211-93b44444f2a3).

The label reports mean peak plasma concentration at about 13 minutes after IM injection and 20 minutes after SC injection. It reports mean volume of distribution 0.25 L/kg, mean clearance 13.5 mL/min/kg and a half-life range of 8–18 minutes. The absorption graph included in the label is specifically after a 1 mg SC injection in 25 normal volunteers.

**Reconciliation with the current app record:** d29 uses the midpoint (~13 minutes) of the label's 8–18 minute half-life interval and explicitly calls it a simplification. That is not an individual estimate and should not replace the source interval. The current record also combines IV, IM and SC routes, while the label's Tmax differs by IM versus SC and its displayed concentration-time graph is SC-specific. Weight-normalized V and CL cannot be converted into a person-independent absolute V/F or CL/F without body weight and a route/formulation-specific exposure basis. The current record has no complete sourced concentration model; its normalized half-life curve must not be interpreted as a validated absolute mg curve or as an infusion/route-equivalent concentration simulation.

### 2. Pasireotide — SIGNIFOR immediate-release SC, catalogue record d59

**Primary source:** [DailyMed SIGNIFOR injection label, updated February 17, 2026, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=a09a25fc-a5a3-0c82-e053-2995a90a5d74).

For the immediate-release SC product, the label reports Tmax 0.25–0.5 h, apparent Vz/F greater than 100 L, and CL/F of approximately 7.6 L/h in healthy volunteers versus 3.8 L/h in patients with Cushing's disease. No human absolute bioavailability study is reported. The label's approximately 12 h value (average 10–13 h across specified once-daily cohorts) is explicitly an **effective half-life calculated from AUC accumulation ratios**, not a terminal elimination half-life.

**Reconciliation with current code:** the catalogue's final assembly explicitly sets `pkDetails.human.halfLifeType = "effective"` for d59. The PK resolver reads this field and falls back to `terminal` only when the field is absent. Thus the current catalogue does **not** mislabel pasireotide's effective half-life as terminal; the earlier suspicion of a code defect is not supported. The generic PK tests cover depot-release semantics but did not contain a d59-specific assertion, so this batch adds a regression test that locks the effective classification.

The current record also lacks the label's Tmax and apparent Vz/F/CL/F fields as structured model inputs. It therefore remains ineligible for an absolute concentration model despite having a useful human effective half-life record. The effective t½ must not be used as a terminal elimination constant in an ordinary one-compartment concentration curve. The LAR intramuscular depot product is a separate formulation and must not be mixed with the SC immediate-release record.

**Disposition:** preserve the existing `halfLifeType: "effective"` behaviour and add the record-specific regression test. No PK parameter or concentration model is changed.

### 3. KIN-3248 — catalogue record d34

**Primary source:** [Garmezy et al., Phase I study of KIN-3248 in advanced FGFR2/3-driven solid tumours, Cancer Research Communications, 2024](https://pubmed.ncbi.nlm.nih.gov/38602417/); [full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC11060137/).

The first-in-human Phase I study enrolled 54 patients with advanced solid tumours and administered oral KIN-3248 across 5–50 mg daily cohorts. The paper reports peak plasma concentration typically at 2–4 h, monophasic decline, and a steady-state geometric mean half-life of approximately 4 h. Reported ranges were CL/F 23,300–32,100 mL/h and Vz/F 135,000–200,000 mL. Exposure was generally dose-proportional and accumulation was not observed in the first two cycles. The study was terminated early for commercial reasons; MTD/RP2D was not established.

**Reconciliation with the current app record:** d34 currently has no human PK value/model and is not trackable. The publication supplies a genuine human source and useful parameter ranges, but they are population- and study-specific early oncology data, not a recommended dose or an established therapeutic regimen. The publication's abstract-level ranges should not be turned into a single parameter set or a concentration model without checking the full supplementary tables and cohort-level parameter provenance. This batch therefore records the evidence but does not turn on tracking or graph eligibility.

### 4. Kisspeptin-10 — catalogue record d51

**Sources:**
- [Jayasena et al., primary human kisspeptin-10 pharmacokinetic study, 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3232613/)
- [FDA Pharmacy Compounding Advisory Committee briefing, October 29, 2024](https://www.fda.gov/media/183017/download)

In healthy men, the primary study measured a plasma half-life of 3.8 ± 0.3 minutes after cessation of an IV infusion; the corresponding reported values in healthy women were 4.1 ± 0.4 minutes. The paper also studied IV bolus and SC bolus administration in women. After SC administration, plasma peak levels were lower than after IV administration, but absolute SC bioavailability was not reported. The FDA briefing separately notes that nonclinical SC/IM PK data were not available in the submitted evidence.

**Reconciliation with the current app record:** the 3.8-minute value in d51 is supported for the specific IV-infused healthy-male cohort. It is not a general SC half-life. The current record is not trackable and has no graph eligibility, which is consistent with the lack of a route-compatible absolute exposure profile. Keep the IV observation separate from SC/IM; do not infer SC F from the lower observed peak.

## Disposition of this batch

| Record | Evidence result | Current modelling boundary |
|---|---|---|
| Glucagon (d29) | Label supports route-specific Tmax, weight-normalized V/CL and t½ range 8–18 min | Retain uncertainty; no absolute mg curve or route-agnostic concentration model |
| Pasireotide SC (d59) | Label supports Tmax, Vz/F, CL/F and effective t½ 10–13 h; current code explicitly preserves effective type | Regression test locks the current effective classification; no absolute mg curve; do not merge with LAR depot |
| KIN-3248 (d34) | Phase I human PK reports t½ ~4 h, Tmax 2–4 h, CL/F and Vz/F ranges | Keep tracking/model disabled pending cohort-level and supplementary-table reconciliation |
| Kisspeptin-10 (d51) | IV human half-life supported; SC peak observed but absolute SC F not reported | Keep untrackable and out of SC/IM graph |

## Validation and boundaries

- Four records were cross-checked against current regulatory labelling or primary human-study sources.
- The distinction between half-life and pharmacodynamic duration was preserved.
- Weight-normalized, apparent and absolute parameters were not conflated.
- IV observations were not assigned to SC or IM routes.
- No dose instructions, self-administration recommendations or new PK estimates were introduced.
- No application data, PK model, schema, user record, database migration or production data was changed.
- This is a targeted source review, not a complete sign-off of the remaining catalogue.
