import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const context = { console };
context.window = context;
context.globalThis = context;
vm.runInNewContext(readFileSync(resolve(root, "js/catalog-data.js"), "utf8"), context, { filename: "catalog-data.js" });
vm.runInNewContext(readFileSync(resolve(root, "js/catalog-education.js"), "utf8"), context, { filename: "catalog-education.js" });
vm.runInNewContext(readFileSync(resolve(root, "js/catalog-enhancements.js"), "utf8"), context, { filename: "catalog-enhancements.js" });
vm.runInNewContext(readFileSync(resolve(root, "js/user-submitted-catalogue.js"), "utf8"), context, { filename: "user-submitted-catalogue.js" });

const catalog = context.PT_CATALOG;
const education = context.PT_CATALOG_EDUCATION;
const records = catalog.mergeCatalogDefaults([]);
const recordIds = new Set(records.map(item => item.id));

test("catalogue records have stable unique identifiers and required display fields", () => {
  assert.ok(records.length >= 110, `expected the complete catalogue (built-in plus imported records), got ${records.length}`);
  assert.equal(recordIds.size, records.length, "catalogue IDs must be unique");
  for (const item of records) {
    assert.ok(item.id && typeof item.id === "string", "record ID is required");
    assert.ok(item.name && typeof item.name === "string", `name missing for ${item.id}`);
    const metadata = catalog.LEGACY_CATALOG_META[item.id] || {};
    const type = item.catalogType || metadata.catalogType || "peptide";
    assert.ok(["peptide", "small_molecule", "hormone", "steroid", "blend", "other"].includes(type), `invalid type for ${item.id}`);
    assert.ok(Array.isArray(item.aliases) || Array.isArray(metadata.aliases), `aliases must be available for ${item.id}`);
  }
});

test("all 146 runtime catalogue cards map to complete research entries with labelled evidence levels", () => {
  const allowedLevels = new Set(Object.keys(education.effectLevelLabels));
  assert.equal(records.length, 146, `expected 146 runtime catalogue cards (101 built-in + 45 imported), got ${records.length}`);
  for (const item of records) {
    const id = item.id;
    const info = education.get(id);
    assert.ok(info, `research entry missing for catalogue card ${id}`);
    assert.ok(info.useContext && info.evidence && info.safety, `education context/evidence/safety missing for ${id}`);
    assert.ok(Array.isArray(info.sources) && info.sources.length > 0, `research sources missing for ${id}`);
    assert.ok(Array.isArray(info.effects) && info.effects.length > 0, `classified research claims missing for ${id}`);
    for (const effect of info.effects || []) {
      assert.ok(effect.title && effect.detail, `effect text missing for ${id}`);
      assert.ok(allowedLevels.has(effect.level), `unknown evidence level ${effect.level} for ${id}`);
      if (effect.sourceUrl) assert.match(effect.sourceUrl, /^https:\/\//, `effect source must use HTTPS for ${id}`);
    }
    for (const source of info.sources || []) {
      assert.ok(source.label && source.url, `source label or URL missing for ${id}`);
      assert.match(source.url, /^https:\/\//, `source must use HTTPS for ${id}`);
    }
  }
});

test("approved tesamorelin, tirzepatide and semaglutide records cite current product labels", () => {
  const required = {
    d14: ["https://dailymed-beta.nlm.nih.gov/dailymed/drugInfo.cfm?setid=3d783378-b02d-4f19-99dd-0fc91a042224"],
    d18: ["https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d2d7da5d-ad07-4228-955f-cf7e355c8cc0", "https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=487cd7e7-434c-4925-99fa-aa80b1cc776b"],
    d20: ["https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ee06186f-2aa3-4990-a760-757579d8f77b"]
  };
  for (const [id, urls] of Object.entries(required)) {
    const item = records.find(record => record.id === id);
    assert.ok(item && !/Регистрация именно этой молекулы.*не подтверждена/.test(item.regulatoryStatus), `generic unverified status remains for ${id}`);
    for (const url of urls) assert.ok(education.entries[id].sources.some(source => source.url === url), `official label missing for ${id}: ${url}`);
  }
});

test("BPC-157 and TB-500 summaries preserve compound-specific 2026 evidence limits", () => {
  const bpc = education.entries.d1;
  assert.match(bpc.evidence, /n=30/);
  assert.match(bpc.evidence, /очень низкая/i);
  assert.ok(bpc.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/42885452/"));
  const tb500 = education.entries.d2;
  assert.match(tb500.evidence, /одну прямую работу с TB-500/i);
  assert.ok(tb500.sources.some(source => source.url === "https://doi.org/10.3390/app16126202"));
  assert.ok(tb500.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/42937313/"));
});

test("GH secretagogue and neuropeptide PK values are route-specific and not over-modeled", () => {
  for (const id of ["d3", "d5", "d7", "d8"]) {
    const item = records.find(record => record.id === id);
    assert.ok(item, `missing record ${id}`);
    assert.equal(item.halfLifeHours, null, `unsupported scalar human t½ remains for ${id}`);
    assert.notEqual(item.pkDetails.human.graphEligible, true, `unsupported PK graph enabled for ${id}`);
  }
  const ipamorelin = records.find(record => record.id === "d4");
  assert.equal(ipamorelin.pkEvidence, "human_study");
  assert.equal(ipamorelin.pkDetails.human.graphEligible, false, "IV infusion PK must not be extrapolated to other routes");
  assert.match(ipamorelin.pkDetails.human.halfLifeText, /2 ч/);
  const ghrp6 = records.find(record => record.id === "d6");
  assert.equal(ghrp6.halfLifeHours, null, "bi-exponential IV GHRP-6 study must not become a one-compartment scalar graph");
  assert.equal(ghrp6.pkEvidence, "human_study");
  assert.equal(ghrp6.pkDetails.human.graphEligible, false);
  assert.match(ghrp6.pkDetails.human.halfLifeText, /2\.5 ± 1\.1 ч/);
  assert.match(education.entries.d4.evidence, /p=0\.15/);
  assert.match(education.entries.d7.safety, /не выявило исследований человеческой PK/i);
  assert.match(education.entries.d8.evidence, /62 пациента/);
});

test("Epitalon evidence separates synthetic AEDG, Epithalamin and absent human PK", () => {
  const item = records.find(record => record.id === "d12");
  assert.ok(item);
  assert.equal(item.halfLifeHours, null);
  assert.notEqual(item.pkDetails.human.graphEligible, true);
  assert.match(education.entries.d12.evidence, /PMID 12195242/);
  assert.match(education.entries.d12.evidence, /адекватно мощного RCT/i);
  assert.match(education.entries.d12.safety, /не нашло PK-данных/i);
  assert.ok(education.entries.d12.sources.some(source => source.url === "https://www.fda.gov/media/193345/download#page=36"));
});

test("2025 thymosin alpha-1 evidence and repaired official source links stay current", () => {
  const thymalfasin = records.find(record => record.id === "d13");
  assert.ok(thymalfasin);
  assert.match(thymalfasin.regulatoryStatus, /«35\+ странах» не используется/i);
  assert.doesNotMatch(thymalfasin.regulatoryStatus, /зарегистрирован более чем в 35 странах/i);
  assert.match(education.entries.d13.evidence, /HR составил 0\.97/);
  assert.match(education.entries.d13.evidence, /p=0\.82/);
  assert.ok(education.entries.d13.sources.some(source => source.url === "https://www.bmj.com/content/389/bmj.r1098"));
  const infigratinib = records.find(record => record.id === "d31");
  assert.ok(infigratinib.sources.some(source => source.url === "https://jrct.mhlw.go.jp/en-latest-detail/jRCT2031240562"));
  assert.ok(education.entries.d48.sources.some(source => source.url === "https://www.accessdata.fda.gov/drugsatfda_docs/nda/2025/215244Orig1s000IntegratedR.pdf"));
  assert.ok(education.entries.user_lemon_bottle.sources.some(source => source.url === "https://tukes.fi/en/-/fimea-and-tukes-warn-against-the-lemon-bottle-product-intended-for-dissolving-fat"));
  for (const id of ["user_glow", "user_klow", "user_bpc_tb500_combo"]) {
    const blend = records.find(record => record.id === id);
    assert.ok(blend, `missing blend record ${id}`);
    assert.match(blend.regulatoryStatus, /30\.10\.2026/);
    assert.doesNotMatch(blend.regulatoryStatus, /draft/i);
  }
});

test("Infigratinib status reflects Phase III results and FDA Priority Review, not approval", () => {
  const item = records.find(record => record.id === "d31");
  assert.ok(item);
  assert.equal(item.catalogStatus, "regulatory_review");
  assert.ok(item.sources.some(source => source.url === "https://jrct.mhlw.go.jp/en-latest-detail/jRCT2031240562"));
  assert.match(item.regulatoryStatus, /PDUFA — 04\.02\.2027/);
  assert.match(item.regulatoryStatus, /одобрения.*ещё нет/i);
  assert.match(education.entries.d31.evidence, /\+1\.74 см\/год/);
  assert.ok(education.entries.d31.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/42370681/"));
  assert.ok(education.entries.d31.sources.some(source => source.url.includes("FDA-Acceptance-and-Priority-Review")));
  assert.ok(education.entries.d58.sources.some(source => source.url === "https://www.hpra.ie/find-a-medicine/for-human-use/authorised-medicines/details/39651"));
  assert.ok(education.entries.d58.sources.some(source => source.url.includes("lanreotide-list-nationally-authorised-medicinal-products")));
  assert.ok(education.entries.user_lemon_bottle.sources.every(source => !source.url.includes("swissmedic.ch")));
  assert.ok(education.entries.d58.sources.every(source => !source.url.includes("/EPAR/somatuline-autogel")));
});

test("AOD-9604, LL-37 and growth-axis analogues are separated by exact human evidence", () => {
  assert.match(education.entries.d41.evidence, /536 участниками/);
  assert.match(education.entries.d41.evidence, /не показало статистически значимого снижения веса/i);
  assert.match(education.entries.d42.evidence, /Phase IIb.*148 участников/);
  assert.match(education.entries.d42.evidence, /не выявило значимого улучшения/i);
  assert.ok(education.entries.d42.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/34687253/"));
  assert.match(education.entries.d43.evidence, /AAV1\.CMV\.FS344 gene transfer/);
  assert.match(education.entries.d43.evidence, /не клиническое испытание инъекций очищенного/i);
  assert.ok(education.entries.d43.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/25322757/"));
  assert.match(education.entries.d44.evidence, /не выявлено опубликованных клинических исследований/i);
  assert.match(education.entries.d45.evidence, /human clinical studies PEG-MGF не выявлены/i);
  const exactSources = {
    d41: "https://www.fda.gov/media/183891/download",
    d42: "https://pubmed.ncbi.nlm.nih.gov/34687253/",
    d43: "https://pubmed.ncbi.nlm.nih.gov/25322757/",
    d44: "https://pubmed.ncbi.nlm.nih.gov/42395176/",
    d45: "https://pubmed.ncbi.nlm.nih.gov/42395176/"
  };
  for (const [id, sourceUrl] of Object.entries(exactSources)) {
    const item = records.find(record => record.id === id);
    assert.ok(item);
    assert.equal(item.sourceUrl, sourceUrl);
    assert.doesNotMatch(item.sourceUrl, /\?term=/);
  }
  for (const id of ["d44", "d45"]) {
    const item = records.find(record => record.id === id);
    assert.ok(item);
    assert.equal(item.halfLifeHours, null);
  }
});

test("CJC-1295 DAC, Humanin, Kisspeptin-10, Cibinetide, Tβ4 and incretin candidates retain exact evidence limits", () => {
  assert.match(education.entries.d49.evidence, /t½ 5\.8–8\.1 суток/);
  assert.ok(education.entries.d49.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/16352683/"));
  assert.match(education.entries.d50.evidence, /наблюдательные данные/);
  assert.match(education.entries.d50.evidence, /не испытания введения Humanin человеку/);
  assert.equal(records.find(record => record.id === "d50").sourceUrl, "https://pubmed.ncbi.nlm.nih.gov/32575074/");
  assert.match(education.entries.d51.evidence, /3\.8 ± 0\.3 минуты/);
  assert.match(education.entries.d52.evidence, /64 рандомизированных участника/);
  assert.match(education.entries.d52.evidence, /первичный суррогатный показатель/);
  assert.equal(records.find(record => record.id === "d52").sourceUrl, "https://pubmed.ncbi.nlm.nih.gov/28475703/");
  assert.equal(records.find(record => record.id === "d52").halfLifeHours, null);
  assert.match(education.entries.d53.evidence, /54 здоровых добровольцев/);
  assert.match(education.entries.d53.evidence, /0\.5–2\.08 часа/);
  assert.match(education.entries.d53.evidence, /нельзя переносить на TB-500/);
  assert.match(education.entries.d54.evidence, /706 участников/);
  assert.match(education.entries.d54.evidence, /11\.8%/);
  assert.match(education.entries.d54.evidence, /12\.5%.*2\.0%/);
  assert.ok(education.entries.d54.sources.some(source => source.url === "https://www.novonordisk.com/content/dam/nncorp/global/en/investors/pdfs/financial-results/2026/Q3-2026-full-presentation.pdf#page=56"));
  assert.match(education.entries.d54.safety, /186 ч/);
  assert.match(education.entries.d55.evidence, /725 взрослых/);
  assert.match(education.entries.d55.evidence, /12\.2%.*13\.0%.*5\.4%/);
  assert.match(education.entries.d55.safety, /118 ч.*126 ч/);
});

test("Mazdutide national approvals and Phase III obesity/T2D results are jurisdiction-specific", () => {
  const item = records.find(record => record.id === "d56");
  assert.ok(item);
  assert.equal(item.catalogStatus, "jurisdiction_dependent");
  assert.equal(item.halfLifeHours, 192, 'the curated 2025 Phase 1 human terminal value is the active record');
  assert.equal(item.halfLifeRangeHours, undefined, 'the superseded Phase 1b cohort range must not override the curated Phase 1 record');
  assert.match(item.pkDetails.human.halfLifeText, /~192 ч/);
  assert.match(education.entries.d56.evidence, /610 китайских взрослых/);
  assert.match(education.entries.d56.evidence, /−14\.01%/);
  assert.match(education.entries.d56.evidence, /−16\.65%/);
  assert.match(education.entries.d56.safety, /NMPA одобрило mazdutide в Китае/);
  assert.ok(education.entries.d56.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/40421736/"));
  assert.ok(education.entries.d56.sources.some(source => source.url === "https://pubmed.ncbi.nlm.nih.gov/42251595/"));
  assert.ok(education.entries.d56.sources.some(source => source.url === "https://www.nature.com/articles/s41586-025-10031-z"));
});

test("catalogue and PK source links are HTTPS and PK graphs require validated human evidence", () => {
  for (const item of records) {
    for (const source of item.sources || []) {
      assert.match(source.url || "", /^https:\/\//, `invalid source URL for ${item.id}`);
    }
    if (item.sourceUrl) assert.match(item.sourceUrl, /^https:\/\//, `invalid primary source URL for ${item.id}`);
    const human = item.pkDetails && item.pkDetails.human;
    if (catalog.hasValidatedHumanPK(item)) {
      assert.equal(human.graphEligible, true, `validated PK must be graph eligible for ${item.id}`);
      assert.ok(human.sourceUrl || item.sourceUrl, `validated PK source missing for ${item.id}`);
    }
  }
});


test("HHS 503A interim policy is represented only for its six exact catalogue substances", () => {
  const policyUrl = "https://www.hhs.gov/sites/default/files/hhs-503a-peptide-enforcement-discretion-policy-appendix-b.pdf";
  const policyIds = ["d1", "d2", "d7", "d12", "d39", "d40"];
  for (const id of policyIds) {
    const item = records.find(record => record.id === id);
    assert.ok(item, `missing HHS policy catalogue record ${id}`);
    assert.match(item.regulatoryStatus, /HHS/);
    assert.match(item.regulatoryStatus, /не одобр|не FDA(?:\/EMA)? approval|not FDA-approved/i);
    const entry = education.entries[id];
    assert.ok(entry && entry.sources.some(source => source.url === policyUrl), `HHS source missing for ${id}`);
  }
});

test("every catalogue card, including imported user-submitted entries, has an explicit regulatory status", () => {
  for (const item of records) {
    assert.equal(typeof item.regulatoryStatus, "string", `regulatory status missing for ${item.id}`);
    assert.ok(item.regulatoryStatus.trim().length >= 20, `regulatory status is too short for ${item.id}`);
    assert.doesNotMatch(item.regulatoryStatus, /^не проверен$/i, `placeholder regulatory status for ${item.id}`);
  }
});

test("every built-in card has at least one source-backed research entry", () => {
  for (const item of records) {
    const entry = education.entries[item.id];
    assert.ok(entry, `research entry missing for ${item.id}`);
    assert.ok(Array.isArray(entry.sources) && entry.sources.length > 0, `no primary/reference sources for ${item.id}`);
    assert.ok(Array.isArray(entry.effects) && entry.effects.length > 0, `no classified research claims for ${item.id}`);
  }
});

test("catalogue search resolves Russian aliases, brand names and compact identifiers", () => {
  const exenatide = records.find(item => item.name.includes("Exenatide"));
  const knt = records.find(item => item.name === "KNT-0919");
  assert.ok(exenatide && knt, "search fixtures must exist");
  assert.ok(context.PT_CATALOG_UX.searchScore(exenatide, "Byetta") > 0);
  assert.ok(context.PT_CATALOG_UX.searchScore(exenatide, "эксенатид") > 0);
  assert.ok(context.PT_CATALOG_UX.searchScore(knt, "KNT0919") > 0);
});

test("imported records are assigned to source-grounded mechanistic subgroups where identity is clear", () => {
  const expected = {
    d71: "incretin_metabolic",
    d72: "incretin_metabolic",
    user_ace_031: "myostatin_activin",
    user_aicar: "metabolic_enzyme",
    user_bam15: "mitochondrial",
    user_cerebrolysin: "neuroactive_peptides",
    user_des_1_3_igf1: "igf_growth",
    user_foxo4_dri: "cellular_senescence",
    user_gonadorelin: "reproductive",
    user_matrixyl: "extracellular_matrix",
    user_melanotan_1: "melanocortin",
    user_slu_pp_332: "nuclear_receptor_metabolism",
    user_snap_8: "neurotransmitter_release",
    user_tesofensine: "monoamine_transport",
    user_thymalin: "immunomodulatory",
    user_vip: "neuroactive_peptides",
    user_bpc_tb500_combo: "combinations"
  };
  for (const [id, actionClass] of Object.entries(expected)) {
    const item = records.find(record => record.id === id);
    assert.ok(item, `missing imported record ${id}`);
    assert.equal(item.actionClass, actionClass, `wrong subgroup for ${id}`);
    assert.ok(catalog.ACTION_CLASSES[item.actionClass], `subgroup label missing for ${id}`);
  }
  const imported = records.filter(record => record.recordOrigin === "user_submitted");
  assert.equal(imported.length, 45, "all 45 imported cards must remain in the runtime catalogue");
  for (const item of imported) {
    assert.ok(item.actionClass && catalog.ACTION_CLASSES[item.actionClass], `subgroup missing for ${item.id}`);
    assert.equal(item.actionClassLabel, catalog.ACTION_CLASSES[item.actionClass], `subgroup label mismatch for ${item.id}`);
  }
  for (const id of ["user_adamax", "user_hep_1", "user_gk_ambiguous", "user_glp_gip_unspecified"]) {
    assert.equal(records.find(record => record.id === id).actionClass, "uncertain_cellular",
      `unresolved identity must remain explicitly unclassified: ${id}`);
  }
});

test("catalogue quick filters and regulatory status labels cover AAS and jurisdiction-specific records", () => {
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  assert.match(app, /value:'steroid', label:'ААС \/ стероиды'/);
  assert.match(html, /option value="jurisdiction_dependent"/);
  assert.match(html, /option value="regulatory_review"/);
  assert.match(html, /option value="topical"/);
  for (const status of ["jurisdiction_dependent", "regulatory_review", "topical"]) {
    assert.ok(app.includes(status + ":"), `status label missing for ${status}`);
  }
  assert.match(app, /const groupedByAction = actionClass === 'all' && !q && !catalogFavoritesOnly/);
});

test("catalogue search also resolves compound composition, type labels and mechanistic subgroups", () => {
  const cortagen = records.find(item => item.id === "user_cortagen");
  const mazdutide = records.find(item => item.id === "d56");
  const anabolic = records.find(item => item.id === "d73");
  assert.ok(cortagen && mazdutide && anabolic);
  assert.ok(context.PT_CATALOG_UX.searchScore(cortagen, "AEDP") > 0);
  assert.ok(context.PT_CATALOG_UX.searchScore(mazdutide, mazdutide.actionClassLabel) > 0);
  assert.ok(context.PT_CATALOG_UX.searchScore(anabolic, "анаболический") > 0);
});

test("research summaries distinguish human, animal and cell evidence without inventing study counts", () => {
  const human = education.summarize("d14");
  assert.equal(human.available, true);
  assert.ok(human.categories.some(label => label.includes("людей")));
  assert.ok(human.sourceCount > 0);
  assert.equal(typeof human.effectCount, "number");
  assert.deepEqual(Array.from(education.summarize("user_missing").categories), []);
  assert.equal(education.summarize("user_missing").available, false);
  const preclinical = education.summarize("user_5_amino_1mq");
  assert.ok(preclinical.categories.includes("Животные модели"));
  assert.ok(preclinical.categories.includes("Клетки и ткани"));
  assert.ok(!preclinical.categories.includes("Клинические данные у людей"));
});
