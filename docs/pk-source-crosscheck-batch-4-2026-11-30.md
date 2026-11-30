# PK source cross-check batch 4 — 2026-11-30

## Scope and decision

This source-to-field batch reviews thymosin alpha-1 (d13), tesamorelin / EGRIFTA WR (d14), orforglipron / FOUNDAYO (d72), and mazdutide (d56). It incorporates the current 2026 regulatory labels and distinct human clinical-study populations.

**Implementation outcome:** documentation and regression tests only. No app PK value, formulation, route, model, graph eligibility, schema, user record, migration or production D1 data was changed.

## Findings

### 1. Thymosin alpha-1 / thymalfasin — catalogue record d13

**Primary human study:** [Rost et al., 1999, PMID 10027483](https://pubmed.ncbi.nlm.nih.gov/10027483/).  
**Secondary corroboration of the approximate 2 h value:** [Thymosin alpha-1 review, PMID 11381492](https://pubmed.ncbi.nlm.nih.gov/11381492/).

The primary crossover study included nine healthy volunteers after SC 900 μg/m² thymosin alpha-1, comparing three formulations (Zadaxin, Timosina and Tα1-HLR), with single-dose and five-day multiple-dose PK. It reports mean Tmax 1–2 h, Cmax 30–80 μg/L, AUC0–∞ 95–267 μg·h/L, Vz/F 30–40 L, and terminal half-life **less than 3 h**. It reports no apparent accumulation over the five-day study. Cmax/AUC were higher with Timosina than with Zadaxin and Tα1-HLR, so formulation is relevant.

A later clinical review (PMID 11381492) summarizes the half-life as approximately 2 h; DrugBank's secondary record makes the same approximate statement. The exact point value 2 h is not reported as the measured mean in the primary 1999 abstract.

**Reconciliation with current app record:** d13 stores 2 h and marks the value as approximate, but its `sourceUrl` points to the primary paper, whose abstract only states **<3 h**; the secondary source for the approximate 2 h point is not attached as a separate source entry. This is a provenance precision issue, not proof that the estimate is false. The app record is eligible only for a normalized half-life profile; it has no source-backed absolute apparent V/F or CL/F and no one-compartment concentration model. Its 2 h point should not be presented as a directly measured mean or used to claim an absolute amount-in-body curve.

### 2. Tesamorelin — EGRIFTA WR (11.6 mg/vial), catalogue record d14

**Current official source:** [DailyMed EGRIFTA WR label, updated July 29, 2026, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75).  
**Related but distinct product label:** [DailyMed EGRIFTA SV label, updated July 29, 2026](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=3d783378-b02d-4f19-99dd-0fc91a042224).

For EGRIFTA WR, after a single SC 1.28 mg dose (11.6 mg/vial formulation) in healthy subjects, the label reports median Tmax 0.15 h, mean AUC0–∞ 1172 pg·h/mL (CV 48%), mean Cmax 3831 pg/mL (CV 40%), mean Vd 4.8 ± 1.9 L/kg, and mean elimination half-life 11 minutes. The label states systemic exposure was similar to 2 mg of the original EGRIFTA (1 mg/vial). Absolute bioavailability <4% was measured for the original 2 mg EGRIFTA formulation; it is not presented as a separate direct F measurement for EGRIFTA WR. EGRIFTA SV is another presentation with its own single-dose PK description (1.4 mg SC; label t½ 8 min), and should not be collapsed into EGRIFTA WR.

**Reconciliation with current app record:** d14 already identifies EGRIFTA WR, uses 11 minutes (0.183 h), records Tmax 0.15 h, and retains the weight-normalized Vd. It explicitly attributes the <4% bioavailability statement to the original EGRIFTA formulation. This is the correct formulation-specific distinction. The weight-normalized Vd is not an absolute patient-specific volume without body weight, and the original formulation's F should not be silently assigned as a measured EGRIFTA WR F. The current record does not qualify for an absolute concentration model from the fields stored.

### 3. Orforglipron — FOUNDAYO oral tablets, catalogue record d72

**Current official source:** [DailyMed FOUNDAYO label, updated July 29, 2026, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8ac446c5-feba-474f-a103-23facb9b5c62).  
**FDA review:** [NDA 220934 multidisciplinary review](https://www.accessdata.fda.gov/drugsatfda_docs/nda/2026/220934Orig1s000MultidisciplineR.pdf).  
**Earlier Phase 1a study:** [Romera et al., 2023, PMID 37344954](https://pubmed.ncbi.nlm.nih.gov/37344954/).

The 2026 label reports Tmax 4–8 h, geometric mean absolute oral bioavailability 77% after 0.8 mg, mean steady-state volume of distribution about 285 L following **IV** dosing, mean systemic clearance 7.15 L/h, terminal half-life approximately 29–49 h after an oral dose, and steady-state exposure after about one week of once-daily administration. Label PK is described as similar between healthy subjects and subjects with overweight/obesity. The label notes that, except for the food-effect study, the PK data refer to the corresponding investigational formulation.

The 2023 Phase 1a study enrolled 92 healthy participants. It reported mean t½ 24.6–35.3 h after single doses and 48.1–67.5 h on Day 28 of repeated daily doses. These are study-specific results; they should not replace or be averaged with the later label's 29–49 h range.

**Reconciliation with current app record:** d72 uses the current label's 29–49 h, Tmax 4–8 h and F 77%. Its apparent CL/F (about 9.29 L/h) is explicitly **derived** as systemic clearance 7.15 L/h divided by F 0.77; the label does not directly print that number as CL/F. The 285 L IV Vss is stored as descriptive context and is **not** used as oral V/F. The concentration model therefore relies on a derived CL/F and a one-compartment first-order absorption approximation; it does not claim that V/F was measured directly. The label's dose-proportional exposure supports the stated oral dose range, but the result remains model-derived rather than a directly fitted oral compartmental profile.

### 4. Mazdutide — catalogue record d56

**Primary studies:**
- [IBI362 Phase 1b, 2021, PMC8374649](https://pmc.ncbi.nlm.nih.gov/articles/PMC8374649/)
- [IBI362 9/10 mg-target Phase 1b, 2022, PMC9561728](https://pmc.ncbi.nlm.nih.gov/articles/PMC9561728/)
- [High-dose 16 mg Phase 1 study, 2025, PMC12515780](https://pmc.ncbi.nlm.nih.gov/articles/PMC12515780/)

The 2021 Phase 1b publication reports a first-dose SC half-life range of 150.9–403.5 h (6.3–16.8 days), with median Tmax approximately 72 h (range 11.8–120 h) across its dose-escalation cohorts. That is the source currently attached to d56.

A separate 2022 multiple-ascending-dose Phase 1b study in programmes targeting 9 and 10 mg reports a wider post-peak half-life range of 174.8–1075.7 h (7.3–44.8 days) and median Tmax about 72 h (range 12.1–170.2 h). The study's first-dose PK table identifies 2.5 mg and 3 mg initial cohorts; the long half-life range must not be interpreted as a single constant across all doses or titration states.

A further 2025 high-dose Phase 1 study reports an approximately 8-day half-life for 16 mg at Week 20 among 21 participants with evaluable PK. That is a distinct high-dose, repeated-treatment context and is not interchangeable with either earlier first-dose cohort set.

**Reconciliation with current app record:** d56 preserves the 2021 study's 150.9–403.5 h range and Tmax range 11.8–120 h. It has no apparent V/F or CL/F from the published tables, so the current app correctly keeps absolute concentration eligibility disabled. The two later publications show why a single universal t½ should not be inferred; their different study designs, target doses, titration phases and sampling contexts should remain separately attributed.

## Disposition of this batch

| Record | Source result | Current modelling boundary |
|---|---|---|
| Thymosin alpha-1 (d13) | Primary source says t½ <3 h; secondary review supports the approximate 2 h point | Keep approximation explicit; no absolute concentration model; source provenance could be made more explicit |
| Tesamorelin / EGRIFTA WR (d14) | Current label supports 11 min, Tmax 0.15 h and Vd 4.8 ± 1.9 L/kg | Preserve WR vs SV vs original EGRIFTA distinctions; no absolute model from weight-normalized Vd and formulation-specific F |
| Orforglipron / FOUNDAYO (d72) | 2026 label supports 29–49 h, Tmax 4–8 h, F 77%, IV Vss 285 L and systemic CL 7.15 L/h | Current model's CL/F is derived and Vss is not treated as oral V/F; retain the one-compartment approximation label |
| Mazdutide (d56) | Separate studies show very different half-life distributions | Keep the 2021 source range distinct; no absolute concentration model; do not merge cohorts into one universal estimate |

## Validation and boundaries

- Four records were compared with current official labelling or primary/secondary human PK literature.
- Formulation, route, study phase, single versus repeated dosing, and population differences are explicitly retained.
- Directly reported parameters are distinguished from derived values and review-level approximations.
- No animal values were used as human estimates.
- No dose instructions, self-administration recommendations or new PK estimates were introduced.
- No application data, PK model, schema, user record, database migration or production data was changed.
- This remains a targeted audit, not a complete sign-off of the 70-record catalogue.
