# PK source cross-check batch 5 — 2026-11-30

## Scope and decision

This batch reviews five unresolved records: sermorelin (d15), lanreotide Autogel / Somatuline Depot (d58), lixisenatide / ADLYXIN (d25), elamipretide / FORZINITY (d48), and CJC-1295 DAC (d49).

**Implementation outcome:** source-audit documentation, register corrections and regression tests only. No half-life, PK parameter, dose, route, concentration model, graph eligibility, schema, user record, migration or production D1 data was changed.

## Findings

### 1. Sermorelin — catalogue record d15

**Sources:**
- [Growth hormone secretagogues: history, mechanism of action, and clinical development](https://doi.org/10.1002/rco2.9) — review summarizing historical human PK data.
- [Historical GEREF product-information copy](https://palmbeachpharmaceuticals.com/sem/) — reproduces older package-insert PK text; the historical FDA Drugs@FDA record notes that old GEREF labels are not available electronically ([FDA history record](https://downloads.regulations.gov/FDA-2012-P-1071-0001/attachment_2.pdf)).
- [HPRA GEREF product licence](https://assets.hpra.ie/products/Human/16600/LicenseSPC_PA0285-006-001_13072006155719.pdf), section 5.2 — separately reports 6–7 min after IV administration.

The historical product-information text reports, after SC administration of 2 mg in 12 healthy volunteers, a Tmax of 5–20 min and absolute bioavailability of about 6%. It reports an IV Vd of 23.7–25.8 L and adult clearance of 2.4–2.8 L/min. It describes a half-life of 11–12 min after IV or SC administration. The HPRA licence separately gives a 6–7 min plasma half-life after IV administration. The 2019 review repeats the 11–12 min SC figure. These historical figures are not a modern, unified, route-matched population PK dataset; the IV and SC summaries must not be forced into one model.

**Reconciliation with current app record:** the final assembled d15 record does not use the legacy base value of 0.25 h. Its PK update stores 11.5 min (the midpoint of the 11–12 min SC summary) and cites the 2019 review; it remains eligible for a normalized human half-life profile. This is a review-level approximation, not the primary 1999 abstract's measured mean. The historical product-information source reports an IV Vd, while the SC data report F and Tmax. An IV Vd is not an SC Vz/F, and a derived volume must not combine parameters from unlike routes or sources. The separate HPRA 6–7 min value is explicitly IV and must not be used to replace the SC estimate.

**Disposition:** preserve the current 11.5 min review-backed normalized profile with the primary-study <3 h bound visible; do not infer SC V/F or an absolute concentration model.

### 2. Lanreotide Autogel / Somatuline Depot — catalogue record d58

**Regulatory sources:**
- [FDA SOMATULINE DEPOT label (2024), section 12.3](https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/215395s008lbl.pdf)
- [FDA NDA 22-074 clinical review](https://www.accessdata.fda.gov/drugsatfda_docs/nda/2007/022074s000_MedR_P1.pdf)
- [FDA clinical pharmacology review, lanreotide Autogel](https://www.accessdata.fda.gov/drugsatfda_docs/nda/2007/022074s000_ClinPharmR_P2.pdf)

The FDA clinical review explicitly states that the apparent terminal half-life of 23–30 days is caused by slow release of lanreotide from the injection-site depot, **not** by the disposition half-life of the peptide itself. It describes an approximately 8% initial burst followed by sustained release. In healthy subjects, absolute bioavailability after deep SC administration was reported as 73.4%, 69.0% and 78.4% after 60, 90 and 120 mg, respectively. Release was observed for at least 112 days in the in-vivo input profiles. A separate FDA clinical-pharmacology summary reports approximately 60–70% absolute bioavailability and about 4 weeks apparent terminal half-life for the tested Autogel formulations.

The short-acting IV lanreotide disposition parameters in the FDA dossier (including an approximately 1.14 h half-life and non-depot clearance) describe a different immediate-release input and are not interchangeable with Autogel release kinetics.

**Reconciliation with current app record:** d58 correctly keeps halfLifeHours null, explains the 23–30 day value as depot-release-limited, and explicitly sets halfLifeType = depot_release. The PK resolver blocks it from the ordinary terminal-elimination model. This batch adds a catalogue-specific regression assertion for that existing safe behaviour. A future graph would need an explicit depot-release/input model, not an ordinary one-compartment first-order absorption curve.

### 3. Lixisenatide / ADLYXIN — catalogue record d25

**Current source:** [FDA ADLYXIN label, revised March 2026, section 12.3](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/208471s012lbl.pdf).

The label reports, in patients with type 2 diabetes after multiple-dose administration:
- median SC Tmax 1–3.5 h;
- apparent SC volume of distribution Vz/F approximately 100 L;
- mean terminal half-life approximately 3 h;
- apparent clearance CL/F approximately 35 L/h.

It also reports increased exposure with renal impairment: AUC was approximately 34%, 69% and 124% higher in mild, moderate and severe renal impairment, respectively, compared with healthy subjects. This is a relevant population covariate and should not be hidden by a single unqualified point estimate.

**Antibody-related exposure:** the current 2026 label reports 70% anti-lixisenatide antibody positivity in pooled placebo-controlled studies; 2.4% of patients had the highest antibody concentrations (>100 nmol/L), where attenuated glycemic response was observed. Older FDA review and clinical-study data report higher measured total lixisenatide concentrations in some antibody-positive groups, including approximately 6–9-fold higher Cmax/AUC in a small pediatric study and 4.4–5.6-fold higher AUC in selected adult study comparisons. Those are assay-, population- and timepoint-specific immunogenicity effects, not a universal exposure multiplier or an individual PK correction. The current 2026 label also cautions that antibody assay methods limit cross-study comparisons.

**Reconciliation with current app record:** d25 stores the label-supported 3 h half-life and a textual Tmax string ("Median 1–3.5 h"), but Vz/F and CL/F remain descriptive text rather than parameter-level source objects and there is no structured concentrationModel. Consequently the record is eligible for a normalized half-life profile but not an absolute concentration model. The 2026 label now provides a candidate parameter set for a carefully bounded SC model in the studied adult T2D population, but those values have not been wired into structured app model fields in this batch.

### 4. Elamipretide / FORZINITY — catalogue record d48

**Sources:**
- [Current DailyMed FORZINITY label](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=146bf34c-76f2-48db-ac07-fb29cce2cd75), section 12.3.
- [FDA Integrated Review, NDA 215244](https://www.accessdata.fda.gov/drugsatfda_docs/nda/2025/215244Orig1s000IntegratedR.pdf), pages 25–27, Study SPISC-102 / Table 7.

The current label supports daily SC dose-proportional exposure over 2–80 mg, Tmax 0.5–1 h, absolute bioavailability about 92%, Vd about 0.5 L/kg, low protein binding (~39%), and urinary recovery of parent and metabolites. It reports minimal accumulation and materially increased AUC with renal impairment; it does not print a numeric half-life in its current section 12.3.

The FDA Integrated Review separately reports a steady-state half-life of 2.8 ± 0.3 h after 40 mg SC once daily for 7 days, in only five healthy volunteers (n=5). Its summary table gives clearance around 100–110 mL/h/kg and a broader half-life summary of approximately 3–4 h. The review also reports body-weight covariation: AUC was 26% higher at 55 kg and 22% lower at 105 kg compared with 75 kg. Renal impairment increased exposure by 39%, 75% and 125% for mild, moderate and severe groups, respectively.

**Reconciliation with current app record:** d48 stores the 2.8 ± 0.3 h value with the specific 40 mg × 7-day, n=5 context and keeps the current label as the main product source while linking the FDA Integrated Review for the numeric half-life. The half-life is not a value printed in the current label itself. The volume and clearance are weight-normalized; without a user-weight-specific parameter conversion and a structured apparent V/F or CL/F model, the current record remains suitable only for its limited normalized half-life profile, not an absolute amount-in-body curve. The FORZINITY indication is restricted to the approved Barth-syndrome population and should not imply approval of unrelated SS-31 products or uses.

### 5. CJC-1295 DAC — catalogue record d49

**Sources:**
- [Teichman et al. 2006, primary human study, PMID 16352683](https://pubmed.ncbi.nlm.nih.gov/16352683/)
- [FDA Pharmacy Compounding Advisory Committee briefing, December 4, 2024](https://www.fda.gov/media/183819/download), pages 32–34.

The single-dose SC dose-escalation study in healthy adults evaluated 30, 60, 125 and 250 μg/kg groups. FDA's summary reports Tmax 1–1.5 h and a mean half-life range of 5.8–8.1 days. Systemic clearance and volume of distribution increased with dose: CL 0.04, 0.04, 0.05 and 0.05 L/h/kg; Vd 8.1, 9.7, 11.6 and 13.8 L/kg. The values are dose- and body-weight-normalized; the paper did not provide standard deviations for the tabled means.

A separate multiple-dose study is described separately by FDA: estimated half-life 5.4–9.2 days and clearance 1.1–3.3 L/h in subjects sampled up to 14 days. Do not mix the single-dose and repeated-dose estimates into a single universal range.

FDA notes that the clinical literature does not specify the salt/form used. The article's chemistry suggests CJC-1295 DAC free base as the active moiety, but the salt is not identified; FDA therefore refers to the study material as “CJC-1295 DAC (unspecified form)”. GH concentrations remained elevated through day 6 and IGF-1 for 9–11 days after a single dose in the study. Those are pharmacodynamic response durations, not the PK half-life of the molecule.

**Reconciliation with current app record:** d49 stores 166.8 h (the midpoint of 5.8–8.1 days) as a representative value and displays the human range in its note. It does not store dose-specific apparent V/F or CL/F, and the reported Vd/CL are per kg and dose-dependent. The current half-life profile is not an absolute concentration model and must not be transferred to CJC-1295 without DAC / Mod GRF 1-29 or to an unspecified salt as though those were interchangeable products.

## Disposition of this batch

| Record | Source review result | Current modelling boundary |
|---|---|---|
| Sermorelin (d15) | Historical sources vary by route (6–7 min IV vs 11–12 min SC/IV); current 15 min scalar and V derivation are not reconciled | Keep outside validated human PK graph; do not infer SC V/F |
| Lanreotide Autogel (d58) | FDA confirms 23–30 days is depot-release-limited, not peptide disposition | Preserve depot_release; ordinary terminal elimination model stays blocked |
| Lixisenatide (d25) | 2026 label supports Tmax, Vz/F, t½ and CL/F; renal and antibody effects are population-specific | Candidate for structured SC model; current app stores only t½ |
| Elamipretide (d48) | Current label supports Tmax/F/Vd; FDA Integrated Review gives 2.8 ± 0.3 h at steady state in n=5 | Keep normalized profile only; no absolute model from weight-normalized fields |
| CJC-1295 DAC (d49) | FDA corroborates the primary human PK range and dose-dependent weight-normalized CL/Vd; salt unspecified | Keep half-life-only profile; no absolute model or transfer to no-DAC |

## Validation and boundaries

- Five records were checked against current regulatory labelling, FDA reviews, historical product information and human clinical studies.
- Route, depot formulation, single versus multiple dosing, dose, population, immunogenicity and weight-normalization context were preserved.
- Directly labelled values were separated from FDA-review-only estimates and historical secondary-source values.
- Pharmacodynamic GH/IGF-1 response duration was not treated as peptide half-life.
- Antibody-associated total lixisenatide concentration changes were not applied as a universal correction.
- No PK value, route, concentration model, graph eligibility, schema, user record, database migration or production D1 data was changed.
