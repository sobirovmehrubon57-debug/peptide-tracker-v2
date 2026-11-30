# PK source cross-check batch 2 — 2026-11-30

## Scope and decision

This batch cross-checks five unresolved records from the 70-record PK review register: futibatinib, oral semaglutide (RYBELSUS), infigratinib, eptifibatide and recombinant full-length thymosin beta-4 (NL005).

The review is source-to-field, not a model approval. It distinguishes label-reported parameters from derived values, preserves route/formulation/population and single-dose versus steady-state context, and does not infer a concentration model from half-life alone.

**Implementation outcome:** documentation only. No catalogue values, PK models, graph eligibility, schemas, user records, migrations or production D1 data were changed.

## Findings

### 1. Futibatinib — catalogue record d47

**Primary source:** [DailyMed LYTGOBI label, updated November 4, 2026, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0b1332a1-0581-4707-9bf6-1eccfa39bef4).

The label reports PK at steady state in patients with advanced solid tumours, unless otherwise specified. It reports median Tmax 2 h (range 1.2–23 h), apparent oral volume of distribution 66 L (CV 18%), terminal half-life 2.9 h (CV 27%) and apparent oral clearance 20 L/h (CV 23%). AUC is 790 ng·h/mL (CV 45%) and the label reports no accumulation at steady state; AUC increased dose-proportionally over 4–24 mg once daily. The label also notes that a high-fat meal reduced Cmax without a clinically significant AUC change.

**Reconciliation with the current app record:** d47 already uses the 2026 DailyMed source, t½ 2.9 h, Tmax range and apparent volume/clearance values. The previous register note described 66 L as “Vc/F”; the current label calls it *apparent (oral) volume of distribution*, not a central-compartment volume. Do not call it Vc/F. Retain the source's apparent oral terminology and do not infer a multi-compartment central volume from this scalar. No model was enabled or altered in this batch.

### 2. Oral semaglutide — RYBELSUS, catalogue record d71

**Primary source:** [DailyMed combined RYBELSUS/OZEMPIC tablets label, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=27f15fac-7d98-4114-a2ec-92494a91da98).

For RYBELSUS tablets, the label estimates absolute oral bioavailability at 0.4–1% for the 3, 7 and 14 mg tablet strengths, with Tmax around 1 h. It reports absolute volume of distribution about 8 L and absolute clearance about 0.04 L/h in patients with type 2 diabetes, and elimination half-life about one week. The label says semaglutide remains in circulation for about five weeks after the last tablet dose. Absorption predominantly occurs in the stomach and varies with the amount of water and the post-dose fasting interval.

The same label separately gives 1–2% bioavailability for the newer OZEMPIC tablet strengths. Those figures must not be mixed into the RYBELSUS record.

**Reconciliation with the current app record:** d71 already distinguishes absolute V (~8 L) and absolute CL (~0.04 L/h) from derived apparent values. Its V/F and CL/F bands are derived by dividing the absolute parameters by the RYBELSUS F range; they are not label-reported apparent parameters. This distinction is scientifically defensible as a derivation, provided the wide F range and RYBELSUS-only formulation remain visible. No catalogue or model edit was needed.

### 3. Infigratinib — catalogue record d31 / KK8398

**Sources:**
- [TRUSELTIQ (infigratinib) DailyMed label, revised May 2021, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=af9a96cf-1cd7-8ace-e053-2a95a90a18cc)
- [FDA NDA 214622 multidisciplinary review](https://www.accessdata.fda.gov/drugsatfda_docs/nda/2021/214622Orig1s000MultidisciplineR.pdf)
- [Kyowa Kirin R&D pipeline, as of September 30, 2026](https://www.kyowakirin.com/what_we_do/pipeline/index.html)
- [Japanese trial registry jRCT2031240562 — AOBA study](https://jrct.mhlw.go.jp/en-latest-detail/jRCT2031240562)

The TRUSELTIQ label reports, in cholangiocarcinoma patients at steady state: median Tmax 6 h (range 2–7 h), apparent volume of distribution 1,600 L (CV 33%), total apparent clearance CL/F 33.1 L/h (CV 59%) and terminal half-life 33.5 h (CV 39%). The label states that exposure increased more than proportionally across 5–150 mg, steady state was reached within 15 days, and mean accumulation ratios were 8-fold for Cmax and 5-fold for AUC. It also identifies active metabolites BHS697 and CQM157, each contributing to overall pharmacological activity.

There is a material source discrepancy that must remain visible: the FDA multidisciplinary review includes a different steady-state half-life/clearance set (11.6 h and 24.2 L/h) in an applicant-position section, while its disposition and modelling tables also show population- and analysis-specific values. These numbers must not be averaged with the later label values or combined into one point estimate. Any future PK re-entry should identify which population, analysis, dose and parameter table is being represented.

**Population and indication separation:** the current Kyowa Kirin pipeline and jRCT identify KK8398 as infigratinib in a Phase 3 achondroplasia programme. This confirms the d31 name/alias connection; it is not evidence that the historical adult cholangiocarcinoma PK model is valid for children with achondroplasia. The current app record d31 has no active human PK scalar/model, and this batch leaves it that way. Keep the 2021 oncology label as historical molecule-specific evidence, not as a ready-to-use pediatric concentration model.

### 4. Eptifibatide — catalogue record d65

**Primary source:** [DailyMed eptifibatide label, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=c0781dae-3ef6-4cab-b084-01d2e45f3764).

The label reports linear, dose-proportional pharmacokinetics within the studied IV bolus and infusion ranges and a plasma elimination half-life of approximately 2.5 h. It describes an early peak after a bolus-plus-continuous-infusion regimen followed by a small decline before steady state within 4–6 h. Clearance in patients with coronary artery disease is about 55 mL/kg/h; renal clearance contributes approximately half of total clearance in healthy subjects. The label reports substantially lower clearance and higher steady-state levels in renal impairment.

**Reconciliation with the current app record:** the catalogue's 2.5 h half-life and IV route are label-supported. The label evidence is not sufficient for a generic absolute concentration curve: the record has no compatible human apparent V/F or CL/F in absolute whole-body units, no simple oral/SC Tmax, and the clinical input can be an IV infusion rather than a single bolus. The current PK engine distinguishes a half-life-based normalized residual profile from absolute concentration eligibility; d65 must not be presented as a validated IV-infusion concentration simulation. A dedicated infusion input plus body-weight and renal-context parameters would be required for that separate use case. No graph policy or model change was made.

### 5. Recombinant full-length thymosin beta-4 (NL005) — catalogue record d53

**Primary source:** [Wang et al., Phase I human PK study of recombinant thymosin β4 (NL005), 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8419156/).

The study enrolled 54 healthy volunteers in single-dose cohorts (0.25–25 μg/kg IV) and evaluated repeated daily IV administration in additional cohorts. After single doses, the reported half-life varied from 0.5 to 2.084 h, Tmax from 0.05 to 0.25 h, CLss from 155.368 to 188.161 mL/h/kg and Vz from 119.925 to 490.481 mL/kg. In the 25 μg/kg single-dose cohort specifically, t½ was 2.084 h, CLss 163.555 mL/h/kg and Vz 490.481 mL/kg. Repeated-dose cohorts had different half-life estimates (0.568–1.413 h); the paper reported no obvious accumulation during ten days of repeated administration.

**Reconciliation with the current app record:** d53 correctly keeps a dose-dependent range, marks the route as IV, identifies the recombinant full-length NL005 product, and does not enable a user-facing graph. The 2.084 h / 163.555 mL/h/kg / 490.481 mL/kg combination is the 25 μg/kg single-dose cohort, not a universal estimate. Do not collapse the cohort range to that one row, apply it to a subcutaneous route, or transfer it to TB-500/LKKTETQ, which is not the same molecule/formulation.

## Disposition of this batch

| Record | Source review result | Absolute concentration model decision |
|---|---|---|
| Futibatinib (d47) | 2026 label fields corroborated; apparent-volume wording clarified; older register's “Vc/F” description is not supported | No model change in this batch |
| Oral semaglutide / RYBELSUS (d71) | Label base values corroborated; app V/F and CL/F are explicitly derived from the product-specific F range | No model change in this batch |
| Infigratinib (d31) | Historical oncology label verified; FDA review contains a separate analysis/population value set; current KK8398 programme is a distinct pediatric indication context | Keep current d31 PK-null; no model change |
| Eptifibatide (d65) | IV t½ and weight-normalized clearance corroborated; bolus/infusion and renal context matter | No absolute concentration model from the current fields |
| Recombinant thymosin β4 / NL005 (d53) | Dose- and schedule-specific IV PK range corroborated | Keep graph/model disabled; no SC extrapolation |

## Validation and boundaries

- Five records were compared against current label, primary clinical or regulatory sources.
- No values were copied into the catalogue from secondary summaries.
- No dose or administration recommendations were added.
- No human values were inferred from animal data or pharmacodynamic response.
- No values, route, graph eligibility, concentration-model fields, database schema, user records or production data were changed.
- This is a second targeted batch, not a full systematic review or approval of every record in the 70-record inventory.
