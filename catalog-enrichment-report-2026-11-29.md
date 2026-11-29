# Peptide Tracker catalogue enrichment — 2026-11-29

## Policy and data model

This batch adds a separate `catalogCuration` marker to records whose target, mechanism, route, regulatory status or PK fields were reviewed against the supplied master list and available primary sources. Original user-submitted time estimates remain in `js/user-reported-time-data.js` as `verified: false`; they are not promoted by this patch.

No dose, dose schedule, titration, frequency, cycle, time-of-day, food instruction, reconstitution or storage guidance is added. This PR also removes the legacy preset-dose, frequency/cycle, stack, reconstitution and storage properties from the static built-in catalogue; the schema does not declare those fields. Personal administration records are kept separate from catalogue reference data. Numeric human PK requires an HTTPS source and a tier. Weak estimates remain in `halfLifeText` only. Complex products and mixtures have `halfLifeHours: null`, no range and `graphEligible: false`.

## Numeric human PK added or corrected

| Record | Curated value | Tier / route | Source |
|---|---:|---|---|
| Ipamorelin | ~2 h | moderate; IV only | [Gobburu et al. 1999, PMID 10496658](https://pubmed.ncbi.nlm.nih.gov/10496658/) |
| GHRP-6 | distribution 7.6 ± 1.9 min; elimination 2.5 ± 1.1 h | moderate; IV bolus, n=9 | [Cabrales et al. 2013, PMID 23099431](https://pubmed.ncbi.nlm.nih.gov/23099431/) |
| Bremelanotide / PT-141 | 2.7 h (range 1.9–4.0 h) | high; SC label | [DailyMed Vyleesi](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=f1d0c1b5-2f39-4bad-a6a4-0066e3ad5dcf) |
| Tesamorelin / Egrifta WR | 11 min | high; SC, Egrifta WR formulation | [DailyMed Egrifta WR](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=839334d3-8c1d-4c26-9036-2ab524a6ea75) |
| Hexarelin | ~120 min | moderate; IV bolus | [Human PK study, PMID 8545255](https://pubmed.ncbi.nlm.nih.gov/8545255/) |
| Cagrilintide | 159–195 h | moderate; SC | [Enebo et al. 2021, PMID 33894838](https://pubmed.ncbi.nlm.nih.gov/33894838/) |
| Glutathione | 14.1 ± 9.2 min | moderate; IV 2 g/m² | [Aebi et al. 1991, PMID 1907548](https://pubmed.ncbi.nlm.nih.gov/1907548/) |
| VIP | ~1 min after infusion end | moderate; IV, n=4 | [Domschke et al. 1978](https://pmc.ncbi.nlm.nih.gov/articles/PMC1412244/) |
| Levocarnitine | distribution 0.585 h; terminal 17.4 h | high; IV label | [FDA levocarnitine injection label](https://www.accessdata.fda.gov/drugsatfda_docs/anda/2001/75-567_Levocarnitine_prntlbl.pdf) |
| Afamelanotide (Scenesse) | ~15 h implant profile | high; SC implant | [DailyMed Scenesse](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=94f53286-11dd-7fbb-e053-2a95a90a7c48) |
| Elamipretide / SS-31 (Forzinity) | 2.8 ± 0.3 h steady state, n=5 | moderate; SC Forzinity | [FDA Integrated Review NDA 215244, Table 7](https://www.accessdata.fda.gov/drugsatfda_docs/nda/2025/215244Orig1s000IntegratedR.pdf) |
| Mazdutide | ~192 h in a Phase 1 SC cohort | moderate; SC clinical study | [Phase 1 human study, PMC12515780](https://pmc.ncbi.nlm.nih.gov/articles/PMC12515780/) |
| CJC-1295 with DAC | 5.8–8.1 days (139.2–194.4 h) | moderate; SC | [Teichman et al. 2006, PMID 16352683](https://pubmed.ncbi.nlm.nih.gov/16352683/) |
| ACE-031 | 10–15 days (240–360 h) | moderate; SC, Phase 1, n=48 | [Attie et al. 2013, PMID 23169607](https://pubmed.ncbi.nlm.nih.gov/23169607/) |
| Retatrutide | ~6 days; existing cohort range retained | moderate; SC | existing primary Phase 1/1b source in catalogue |

## Text-only / null decisions

- CJC-1295 without DAC, GHRP-2, thymalfasin, Melanotan I and DSIP retain weak or unquantified estimates only as descriptive text; they are not numeric graph inputs.
- Melanotan II, BPC-157, TB-500, KPV, LL-37, GHK-Cu, AHK-Cu, NAD+, Survodutide, and all preclinical-only compounds have no invented scalar human t½.
- Survodutide's 23 Nov 2026 Phase 1 paper reports PK exposure endpoints (AUC/Cmax) in its PubMed abstract but does not state terminal t½ there. The previous 125 h scalar is therefore removed from graph eligibility until the full primary PK table establishes it.
- Oxytocin IV and intranasal records are separated. The 2025 human LC-MS study models both routes separately, reports ~0.66% intranasal bioavailability and high IN variability; no IN scalar t½ is inferred from IV or from CNS detection time.
- Cortexin, Cerebrolysin, Thymalin, Cartalax, Cortagen, Vesugen, Pinealon and Deltaran remain complex/product entries with PK null.
- Matrixyl, Snap-8, AHK-Cu and GHK-Cu are topical/cosmetic contexts without an applicable validated systemic human plasma t½.
- GLOW, KLOW, GK, HHB, LC526, Lemon Bottle, SHB, HEP-1, Adamax, BPC-157 + TB-500, CJC-1295 + Ipamorelin and unspecified GLP/GIP are product/blend records. Component IDs are listed only where exact composition was supplied; mixture PK remains null permanently.

## Conflicts with the supplied master list resolved transparently

1. **Hexarelin:** the master list stated that direct human plasma PK was absent. The primary human PK paper PMID 8545255 reports terminal t½ ~120 min after IV bolus. This differs from the separate ~55 min decline in GH response (not peptide elimination). The primary PK value is retained with this distinction.
2. **SS-31 / elamipretide:** the master list correctly noted that the product label does not state terminal t½. The FDA Integrated Review (NDA 215244, Table 7) separately reports steady-state T1/2 2.8 ± 0.3 h after 40 mg SC once daily for 7 days (n=5). It is classified moderate, not label-high, and tied to the Forzinity SC formulation.
3. **Survodutide:** a Phase 1 paper first published 23 Nov 2026 is now indexed (PMID 43074490), but its PubMed abstract does not report terminal t½. The previous 125 h scalar is removed; the study is cited for human PK exposure, while secondary 5–7 day estimates remain text-only.
4. **Oxytocin:** a human 2025 LC-MS study supports distinct IV and IN PK profiles. Intranasal exposure has low bioavailability (~0.66%) and greater variability; an IV half-life is not assigned to the intranasal record.
5. **Mazdutide:** the catalogue status changes from clinical to approved only for China and the approved 2025 indications. Its ~192 h value is labelled as a Phase 1 human PK result, not a claim that the value comes from a label.

## What remains unknown

- Exact numerical human t½ for CJC-1295 without DAC, GHRP-2, thymalfasin, Melanotan I, DSIP, Survodutide, Melanotan II, BPC-157, TB-500, KPV, LL-37, NAD+ and topical copper peptides.
- Route/formulation-specific PK for unregistered research products and for product blends.
- Full primary clinical PK tables not visible in indexed abstracts (notably the 2026 Survodutide Phase 1 paper) require direct article access before any scalar t½ can be promoted.

## Legacy catalogue cleanup

The original `js/catalog-data.js` contained template `typicalDose`, `frequency`, `cycle`, `stackWith`, `reconstitution` and `storage` properties on built-in records, despite the app already setting `doseDefault: false` and stripping these fields from persisted non-custom records at startup. They have now been removed from the source dataset itself. The application still stores actual user-entered administration records separately; those are not catalogue recommendations.

## Validation

- `node scripts/validate.mjs`: run by CI on pull request.
- Catalogue schema/regression suite: `node --test scripts/catalog-schema.test.mjs` plus the full test list in `README.md`.
- ESLint: `npx --yes eslint@10.16.0 --config eslint.config.mjs "js/**/*.js" "scripts/**/*.mjs"`.
