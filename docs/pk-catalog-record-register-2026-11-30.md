# PK catalog 70-record reconciliation register — 2026-11-30

## Scope and decision

Reviewed the supplied `pk_catalog.json` as the primary review file and `pk_catalog.csv` as a flattened companion export. Both contain 70 records. Compared the 70 record IDs/names to the current app catalogue in `js/catalog-data.js`; all 70 map to an existing app catalogue card (name/alias equivalence), so **no new molecule cards are needed**. This does **not** mean all 70 have validated human PK or are eligible for a concentration graph.

| Disposition | Records | Meaning |
|---|---:|---|
| Already present in app human-PK model/graph | 20 | The 15 original entries plus five additional, test-covered app models: dulaglutide (d24), cagrilintide (d54), survodutide (d55), oral semaglutide/RYBELSUS (d71), and orforglipron/FOUNDAYO (d72). Several are dose- or population-limited; do not overwrite existing models. |
| Requires source/parameter verification | 22 | After reconciling the five test-covered app models above: 4 `A_absolute_mgL` candidates not matched to an existing graph, 2 `A_verify`, and 16 `B_relative_percent`; field-level review remains incomplete. |
| Not eligible for human absolute-PK chart | 28 | 23 `C_D_no_chart` and 5 `not_found`; no supported human absolute concentration model in this source bundle. |
| Added | 0 | No molecule card or PK values added. |
| Updated | 4 | Three official source citations refreshed without changing PK values; one human/animal evidence classification corrected (Hexarelin). |

The count of 15 already present means a current app PK implementation, not merely a catalogue card. The 70/70 catalogue-card matches are recorded separately above. A record is not promoted just because its input label says `A_absolute_mgL`: the app model still requires compatible route/formulation/population, dose context, human t½/Tmax, apparent V/F or CL/F (unless an explicitly supported alternative), and parameter-level provenance.

## Per-record register

| JSON record | Current app card | Input tier | Route/form | Fields supplied | Structured source URLs | Decision | Explicit verification note | Notes / caveats |
|---|---|---|---|---|---:|---|---|---|
| `retatrutide` — Retatrutide | `d19` | `A_absolute_mgL` | SC weekly | t½, Tmax, V/F, CL/F | 1 | Already present in app PK model | ka — допущение | ka=0.055 1/h расчётный (подобран под Tmax≈48 ч); тест: 6 мг -> Cmax≈0.635 мг/л, AUC≈150000 нг·ч/мл |
| `exenatide_ir` — Exenatide IR | `d22` | `A_absolute_mgL` | SC | t½, Tmax, V/F, CL/F | 1 | Already present in app PK model | — |  |
| `teriparatide` — Teriparatide | `d27` | `A_absolute_mgL` | SC | t½, Tmax, V/F, F | 1 | Already present in app PK model | — | V/F CV 107%: показывать диапазон |
| `octreotide_ir` — Octreotide IR | `d57` | `A_absolute_mgL` | SC | t½, Tmax, V/F | 1 | Already present in app PK model | — | V 13.6 л (здоровые), 21.6 л (акромегалия); быстрая и полная абсорбция |
| `icatibant` — Icatibant | `d64` | `A_absolute_mgL` | SC 30 mg | t½, Tmax, V/F, CL/F, F | 1 | Already present in app PK model | — | CL 245 мл/мин |
| `ganirelix` — Ganirelix | `d66` | `A_absolute_mgL` | SC | t½, Tmax, V/F, CL/F | 1 | Already present in app PK model | — | при многократном введении Vd/F выше (76.5 л) |
| `teduglutide` — Teduglutide | `d60` | `A_absolute_mgL` | SC | t½, Tmax, F | 1 | Already present in app PK model | — | Доза в мг/кг: нужен вес. V=0.103 л/кг (здоровые), 26 л (SBS) |
| `vosoritide` — Vosoritide | `d63` | `A_absolute_mgL` | SC, дети | t½, Tmax | 1 | Already present in app PK model | — | Vz/F 2.91 л/кг, CL/F 79.4 мл/мин/кг; только дети с ахондроплазией, нужен вес |
| `setmelanotide` — Setmelanotide | `d61` | `A_absolute_mgL` | SC daily | t½, Tmax, V/F, CL/F | 1 | Already present in app PK model | V/F: 48.7 л в версии 2020 vs 75.2 л сейчас | CL для мужчины 120 кг; тест: 3 мг/сут -> Cmax,ss≈31 нг/мл |
| `calcitonin_salmon` — Calcitonin salmon | `d28` | `A_absolute_mgL` | SC injection | t½, Tmax, F | 1 | Already present in app PK model | пересчёт МЕ -> мг | Доза в МЕ: нужен пересчёт; V=0.15–0.3 л/кг |
| `erdafitinib` — Erdafitinib | `d30` | `A_absolute_mgL` | oral | t½, Tmax, V/F, CL/F | 1 | Already present in app PK model | — | жирная пища замедляет всасывание, AUC не меняет |
| `pemigatinib` — Pemigatinib | `d46` | `A_absolute_mgL` | oral 13.5 mg | t½, Tmax, V/F, CL/F | 1 | Already present in app PK model | — | тест: AUC0-24 2620 нМ·ч, Cmax 236 нМ (нужна молярная масса) |
| `futibatinib` — Futibatinib | `d47` | `A_absolute_mgL` | oral 20 mg | t½, Tmax, V/F, CL/F | 1 | Requires source/parameter verification | — | 66 л — Vc/F; тест: Cmax,ss 144 нг/мл, AUCss 790 нг·ч/мл |
| `semaglutide_oral` — Semaglutide oral (Rybelsus) | `d71` | `A_absolute_mgL` | oral | t½, Tmax, V/F, F | 1 | Already present in app PK model | Текущая app-модель RYBELSUS использует label t½/Tmax и абсолютные V/CL; V/F и CL/F рассчитаны из F=0.4–1%. Не смешивать с инъекционным семаглутидом или OZEMPIC tablets. | V — абсолютный объём; V/F=V/F ≈ 800–2000 л; всасывание очень вариабельно |
| `infigratinib` — Infigratinib | `d31` | `A_absolute_mgL` | oral | t½, Tmax, V/F, CL/F | 1 | Requires source/parameter verification | сверить t½ и CL/F | Данные расходятся (t½ 5–34 ч, V/F 1180–1600 л); нелинейная PK; показывать диапазон |
| `sermorelin` — Sermorelin (GRF 1-29) | `d15` | `A_absolute_mgL` | SC 2 mg | t½, Tmax, V/F, CL/F, F | 1 | Requires source/parameter verification | Review source supports SC 11–12 min (app uses 11.5 min midpoint); separate HPRA IV 6–7 min. Legacy 15 min is not the final assembled value. |Primary 1999 study abstract says t½ <3 h; historical SC 2 mg study n=12 reports Tmax 5–20 min, F≈6%. IV Vd is not SC Vz/F; normalized-only, no absolute concentration model. |
| `lanreotide_autogel` — Lanreotide Autogel | `d58` | `A_absolute_mgL` | deep SC depot | t½, Tmax, V/F, CL/F, F | 1 | Requires source/parameter verification | FDA review подтверждает: apparent t½ 23–30 дней обусловлен медленным выходом из Autogel depot, не терминальным выведением пептида; app уже помечает depot_release. | F≈69–78% в отдельных SC когортах; IV disposition t½≈1.14 ч относится к другой форме и не заменяет депо-модель. |
| `tirzepatide` — Tirzepatide | `d18` | `in_app` | SC weekly | — | 0 | Already present in app PK model | — | Уже реализовано в приложении |
| `semaglutide_inj` — Semaglutide injectable | `d20` | `in_app` | SC weekly | — | 0 | Already present in app PK model | — | Уже реализовано в приложении |
| `liraglutide` — Liraglutide | `d23` | `in_app` | SC daily | — | 0 | Already present in app PK model | — | Уже реализовано в приложении |
| `dulaglutide` — Dulaglutide | `d24` | `A_verify` | SC weekly | t½, Tmax, V/F, CL/F | 0 | Already present in app PK model | Текущая app-модель прошла тесты; V/F выводится из CL и t½. В исходной записи не было URL, поэтому не считать источник входного файла подтверждением. | V/F расчётный из CL и t½ |
| `lixisenatide` — Lixisenatide | `d25` | `A_verify` | SC | t½, Tmax, V/F, CL/F | 0 | Requires source/parameter verification |FDA ADLYXIN label 2026 reports SC Tmax 1–3.5 h, Vz/F≈100 L, t½≈3 h and CL/F≈35 L/h; in app Tmax is text only and Vz/F/CL/F are not structured parameter evidence. |AUC increases with renal impairment; antibody effects are population-/assay-specific and not a universal correction. No absolute model currently. |
| `thymosin_alpha1` — Thymosin alpha-1 | `d13` | `A_verify` | SC | t½, Tmax, V/F | 0 | Requires source/parameter verification | V/F сверить с первоисточником | Rost 1999, PMID 10027483, n=9, 900 мкг/м² |
| `ipamorelin` — Ipamorelin | `d4` | `B_relative_percent` | SC | t½ | 0 | Requires source/parameter verification | — | Vss 0.22 л/кг, CL 0.078 л/ч/кг (в/в) |
| `ghrp6` — GHRP-6 | `d6` | `B_relative_percent` | SC | t½ | 0 | Requires source/parameter verification | — | в/в, n=9 |
| `hexarelin` — Hexarelin | `d16` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Human: only GH-response PD (~55 мин), not peptide PK; dog t½ 120 мин IV and rat t½ 75.9 ± 9.3 мин IV are nonclinical only |
| `pramlintide` — Pramlintide | `d26` | `B_relative_percent` | SC | t½, Tmax | 0 | Requires source/parameter verification | — | F 30–40%, V не найден |
| `cagrilintide` — Cagrilintide | `d54` | `B_relative_percent` | SC weekly | t½, Tmax | 0 | Already present in app PK model | Текущая app-модель ограничена разовой SC дозой 0.6 мг и исследованной популяцией; использует опубликованные human PK Vz/F, CL/F и t½, не переносить на другие дозы. | Входной набор указывал неофициальный источник; модель приложения опирается на отдельные опубликованные human PK данные и ограничена разовой SC дозой 0.6 мг. |
| `abaloparatide` — Abaloparatide | `d62` | `B_relative_percent` | SC | t½, Tmax, F, Vd, protein binding | 0 | Current label values verified; absolute curve remains ineligible | DailyMed TYMLOS 2026 label; no CL/F supplied | Do not infer mg/L curve from t½ and Vd alone |
| `eptifibatide` — Eptifibatide | `d65` | `B_relative_percent` | IV | t½ | 0 | Requires source/parameter verification | — | в/в: нужна модель инфузии |
| `bremelanotide` — Bremelanotide (PT-141) | `d10` | `B_relative_percent` | SC | t½, Tmax, F, Vd, CL/F | 0 | Source values verified for VYLEESI label only | FDA VYLEESI 2026 label; not transferable to unapproved PT-141 forms | Keep as relative profile; no cross-product extrapolation |
| `tesamorelin` — Tesamorelin | `d14` | `B_relative_percent` | SC | t½ | 0 | Requires source/parameter verification | сверить с label | неофициально |
| `glucagon` — Glucagon | `d29` | `B_relative_percent` | SC/IM/IV | t½ | 0 | Requires source/parameter verification | сверить с label | неофициально |
| `pasireotide` — Pasireotide | `d59` | `B_relative_percent` | SC | t½, Tmax | 0 | Requires source/parameter verification | V/F | трёхфазная: α 2–3 ч, β 12–17 ч, γ 54–97 ч; нужна многокамерная модель |
| `orforglipron` — Orforglipron | `d72` | `B_relative_percent` | oral | t½, Tmax | 0 | Already present in app PK model | Текущая FOUNDAYO-модель использует label t½ 29–49 ч и Tmax 4–8 ч; CL/F≈9.29 л/ч — производное 7.15/0.77, а 285 л — IV Vss, не oral V/F. | Входной набор указывал F 30–35% и отсутствие V/F; актуальная FDA label 2026 сообщает F=77% после 0.8 мг и CL 7.15 л/ч. App CL/F производное; IV Vss 285 л не является oral V/F. |
| `elamipretide` — Elamipretide | `d48` | `B_relative_percent` | SC | t½, Tmax | 0 | Requires source/parameter verification | DailyMed label подтверждает Tmax/F/Vd; FDA Integrated Review сообщает t½ 2.8±0.3 ч при 40 мг SC ежедневно 7 дней, n=5 (не в label §12.3). | CL/Vd даны на кг; отмечены зависимость экспозиции от веса и роста AUC при почечной недостаточности. Нормированный профиль, не абсолютная mg-кривая. |
| `testosterone_enanthate` — Testosterone enanthate | `d21` | `B_relative_percent` | IM/SC | t½, Tmax | 0 | Requires source/parameter verification | нужны базовый уровень и модель депо | эндогенный фон; кажущийся t½ определяется депо |
| `cjc1295_dac` — CJC-1295 with DAC | `d49` | `B_relative_percent` | SC | t½ | 0 | Requires source/parameter verification | FDA PCAC summary: single SC dose t½ 5.8–8.1 дней, Tmax 1–1.5 ч; CL/Vd на кг и растут с дозой; salt form не указан. | GH/IGF‑1 response duration — PD, не PK t½. Отдельные multiple-dose estimates не объединять с single-dose диапазоном; не переносить на no-DAC. |
| `thymosin_beta4` — Thymosin beta-4 (рекомб.) | `d53` | `B_relative_percent` | IV only | t½, Tmax | 0 | Requires source/parameter verification | — | в/в: Vz 490 мл/кг, CL 163.6 мл/ч/кг. Не равен TB-500; п/к данных нет |
| `survodutide` — Survodutide | `d55` | `B_relative_percent` | SC weekly | t½, Tmax | 0 | Already present in app PK model | Текущая app-модель ограничена первой SC дозой 0.3 мг и хранит два BMI-профиля отдельно; не переносить на титрование или 6 мг. | Модель приложения описывает только первую SC дозу 0.3 мг в двух отдельных BMI-группах; это не модель полного титрования или 6 мг. |
| `mazdutide` — Mazdutide | `d56` | `B_relative_percent` | SC weekly | t½, Tmax | 0 | Requires source/parameter verification | V/F | t½ 6–45 сут в разных исследованиях |
| `kin3248` — KIN-3248 | `d34` | `B_relative_percent` | oral | — | 0 | Requires source/parameter verification | t½, Tmax, V/F | Фаза I опубликована, числа из полного текста |
| `kisspeptin10` — Kisspeptin-10 | `d51` | `B_relative_percent` | IV/SC | t½ | 0 | Requires source/parameter verification | первоисточник | неофициально |
| `bpc157` — BPC-157 | `d1` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Нет данных на людях; животные: t½ 5.3 мин (собаки), 15.2 мин (крысы), в/в |
| `tb500` — TB-500 | `d2` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Нет данных на людях; лошади: пик 1–2 ч |
| `semax` — Semax | `d7` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Опубликованной PK у человека нет |
| `selank` — Selank | `d8` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Опубликованного t½ нет |
| `melanotan2` — Melanotan II | `d9` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Определённого t½ нет; источники расходятся (1–2 ч vs ~33 ч) |
| `cjc1295_nodac` — CJC-1295 no DAC | `d3` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Нет подтверждённых данных на людях |
| `mod_grf_1_29` — Mod GRF 1-29 | `d17` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Только животные (крысы) |
| `mots_c` — MOTS-c | `d39` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK не публиковалась ни у людей, ни у животных |
| `epitalon` — Epitalon | `d12` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Только неофициальные противоречивые цифры |
| `ara290` — ARA-290 (cibinetide) | `d52` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | t½ не установлен |
| `ll37` — LL-37 | `d42` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK у человека не опубликована |
| `follistatin344` — Follistatin-344 | `d43` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK белка у человека не опубликована |
| `ghk_cu` — GHK-Cu | `d11` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Публичной PK у человека нет |
| `aod9604` — AOD-9604 | `d41` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | Только неофициальные оценки |
| `igf1_lr3` — IGF-1 LR3 | `d44` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK у человека нет |
| `peg_mgf` — PEG-MGF | `d45` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK у человека нет |
| `kpv` — KPV | `d40` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK не измерена |
| `humanin` — Humanin | `d50` | `C_D_no_chart` | — | — | 0 | Not eligible for human absolute-PK chart | — | PK у человека не проводилась |
| `dabogratinib` — Dabogratinib (TYRA-300) | `d32` | `C_D_no_chart` | oral | — | 0 | Not eligible for human absolute-PK chart | — | Фаза I идёт, чисел нет |
| `vepugratinib` — Vepugratinib (LY3866288) | `d33` | `C_D_no_chart` | oral | — | 0 | Not eligible for human absolute-PK chart | — | FORAGER-1 идёт, чисел нет |
| `tyra430` — TYRA-430 | `d68` | `C_D_no_chart` | oral | — | 0 | Not eligible for human absolute-PK chart | — | Фаза I идёт, чисел нет |
| `knt0919` — KNT-0919 | `d35` | `C_D_no_chart` | oral | — | 0 | Not eligible for human absolute-PK chart | — | Только доклиника |
| `ghrp2` — GHRP-2 | `d5` | `not_found` | — | — | 0 | Not eligible for human absolute-PK chart | — | Исследование у детей существует, чисел нет |
| `lavengratinib` — Lavengratinib | `d36` | `not_found` | — | — | 0 | Not eligible for human absolute-PK chart | — | Ничего не найдено |
| `bgp31172` — BGP-31172 | `d38` | `not_found` | — | — | 0 | Not eligible for human absolute-PK chart | — | Ничего не найдено |
| `g012` — G-012 | `d67` | `not_found` | — | — | 0 | Not eligible for human absolute-PK chart | — | Ничего не найдено |
| `cgt4859` — CGT4859 | `d70` | `not_found` | — | — | 0 | Not eligible for human absolute-PK chart | — | Ничего не найдено |

## High-impact scientific blockers

- **Retatrutide:** already has a separately curated app model. The supplied record cites a different source and sets `ka=0.055 h⁻¹` as an assumption fitted to Tmax; this is not a measured absorption parameter. Do not overwrite the app model without source reconciliation and a parameter-specific comparison.
- **Teriparatide / calcitonin:** no compatible V/F or CL/F is supplied for the simple absolute model. Calcitonin is recorded in IU, so IU-to-mass conversion cannot be assumed from a generic conversion.
- **Teduglutide / vosoritide:** weight-based PK. Vosoritide evidence is pediatric achondroplasia-specific. Weight and matching study population are required; do not treat per-kg volume/clearance as a universal adult value.
- **Oral semaglutide:** distinguish absolute V from V/F. The note itself says V/F is approximately 800–2000 L and reports a very low, variable oral F (0.4–1.0%); do not use the absolute V field as V/F or present a single fixed absorption profile without food/administration context.
- **Infigratinib:** reported terminal half-life and V/F ranges conflict across sources; the input notes nonlinear PK. A single one-compartment point estimate is not established by this bundle.
- **Lanreotide Autogel:** depot flip-flop absorption; ordinary terminal elimination and a one-compartment first-order absorption profile are not an adequate substitute for depot release.
- **Eptifibatide:** IV infusion kinetics require an infusion model; an SC-style Tmax/ka model is not suitable.
- **Sermorelin:** V/F is calculated from CL and ke, not directly reported in the cited source. It must remain marked as derived, not measured.
- **Cagrilintide, lixisenatide, abaloparatide, tesamorelin, glucagon, pasireotide, bremelanotide, mazdutide, survodutide, and others:** multiple records lack structured sources or have unverified parameters; do not promote based on note text alone.

## Evidence limitations

This register is a complete **input-file inventory and decision triage**, not a claim that every URL and every PK field was independently re-read in FDA/EMA/SmPC/ClinicalTrials.gov/full-text sources during this run. The JSON has structured source URL arrays for only a subset of records; CSV drops source arrays, model identity, numeric ranges and weight-based flags. A zero structured-URL count does not prove there is no publication; it means the file does not provide a directly inspectable source URL in that field. Notes such as a PMID, trial ID, or author/year are leads, not verified field-level provenance.

Before a candidate can be imported, independently verify each parameter against the exact molecule, salt/analogue, formulation, route, population, single/repeat dose, terminal versus effective half-life, Tmax definition, V versus V/F, CL versus CL/F, bioavailability, unit conversion and source context. Use the FDA/EMA/SmPC or a peer-reviewed human study as appropriate. Do not move animal/preclinical values into human fields, convert relative AUC/Cmax into mg/L, collapse stated ranges to one point, or present calculated assumptions as measured data.

## Integrity and implementation outcome

- JSON records: 70; CSV records: 70.
- All 70 map to an existing app compound card; PK eligibility is a separate determination.
- 15 already represented in app PK; 28 require field-level source/parameter reconciliation; 27 are not eligible for the human absolute-PK chart from this bundle.
- Added: 0; updated: 0; no catalogue schema, graph policy, user data or production data changed.
- No dose, frequency or course guidance is included.

Generated from the supplied JSON/CSV inventory and checked-in app catalogue on 2026-11-30. This document intentionally preserves unresolved issues instead of inventing source URLs or parameter values.
 
## Hexarelin classification correction (2026-11-30)

The detailed source review found that the prior app override assigned the 120-minute terminal half-life from PMID 8545255 to humans. The PubMed abstract states that the in vivo PK experiments were performed in dogs. The rat disposition study (PMID 10611139) reports 75.9 ± 9.3 minutes after IV dosing and SC bioavailability 64%. The human study PMID 7957536 measured the decline of plasma growth-hormone response, not hexarelin plasma concentrations. The record is therefore reclassified as **not eligible for a human PK graph**: human t½ remains unknown and animal values are shown only as nonclinical evidence.
