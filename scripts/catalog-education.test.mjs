import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const context = createContext({ window: {}, encodeURIComponent });
runInContext(readFileSync(resolve(root, "js/catalog-data.js"), "utf8"), context);
runInContext(readFileSync(resolve(root, "js/catalog-education.js"), "utf8"), context);
runInContext(readFileSync(resolve(root, "js/user-submitted-catalogue.js"), "utf8"), context);
const catalogue = context.window.PT_CATALOG;
const education = context.window.PT_CATALOG_EDUCATION;
const records = [...catalogue.DEFAULT_PEPTIDES, ...catalogue.DEFAULT_COMPOUNDS];
const levels = new Set(["approved", "human_trial", "human_pharm", "limited_human", "animal", "cell", "hypothesis"]);
const educationSchema = JSON.parse(readFileSync(resolve(root, "schemas/catalog-education.schema.json"), "utf8"));

test("every built-in catalogue entry has its own education and safety profile", () => {
  assert.equal(records.length, 146);
  assert.equal(education.count, records.length);
  assert.equal(records.filter(item => item.recordOrigin === "user_submitted").length, 45);
  assert.deepEqual([...education.ids].sort(), records.map(item => item.id).sort());
  for (const item of records) {
    const info = education.get(item.id);
    assert.ok(info, item.name);
    for (const field of ["useContext", "evidence", "safety", "studyContext"]) {
      assert.equal(typeof info[field], "string", item.name + " " + field);
      assert.ok(info[field].trim().length > 30, item.name + " " + field);
    }
    assert.ok(Array.isArray(info.sources) && info.sources.length > 0, item.name + " sources");
    for (const source of info.sources) {
      assert.ok(source.label && source.label.trim(), item.name + " source label");
      assert.match(source.url, /^https:\/\//, item.name + " source URL");
    }
  }
});

test("every record contains at least two separately classified biological or clinical effects", () => {
  for (const item of records) {
    const effects = education.get(item.id).effects;
    assert.ok(Array.isArray(effects) && effects.length >= 2, item.name + " effects");
    for (const effect of effects) {
      assert.ok(effect.title && effect.title.trim().length > 8, item.name + " effect title");
      assert.ok(effect.detail && effect.detail.trim().length > 40, item.name + " effect detail");
      assert.ok(levels.has(effect.level), item.name + " effect evidence level: " + effect.level);
      if (effect.sourceUrl) assert.match(effect.sourceUrl, /^https:\/\//, item.name + " effect source");
    }
  }
});

test("theoretical and preclinical claims are not labelled as proven human effects", () => {
  assert.match(education.effectLevelLabels.hypothesis, /Теоретическая гипотеза/);
  assert.match(education.effectLevelLabels.animal, /животные модели/);
  assert.match(education.effectLevelLabels.cell, /клетки или ткани/);
  assert.match(education.get("d1").effects.find(x => /сухожилий/.test(x.title)).detail, /не доказывает/);
  assert.match(education.get("d2").effects.find(x => /фрагмента TB-500/.test(x.title)).detail, /не установл/);
  assert.match(education.get("d43").effects.find(x => /генной терапии/.test(x.title)).detail, /не эквивалентно/);
});

test("published study duration is distinguished from a personal course", () => {
  for (const item of records) {
    const text = education.get(item.id).studyContext;
    assert.equal(typeof text, "string", item.name);
    assert.ok(text.trim().length > 60, item.name + " study context");
    assert.match(text, /не рекомендация по длительности индивидуального курса/i, item.name);
  }
  assert.match(education.get("d19").studyContext, /80 недель/);
  assert.match(education.get("d48").studyContext, /192 недель/);
  assert.match(education.get("d49").studyContext, /28 и 49 дней/);
});

test("education records do not carry prescription schedule or preparation fields", () => {
  for (const item of records) {
    const info = education.get(item.id);
    for (const forbidden of ["dose", "typicalDose", "frequency", "cycle", "stack", "reconstitution", "storage"]) {
      assert.equal(Object.hasOwn(info, forbidden), false, item.name + " " + forbidden);
    }
  }
});

test("all imported records have explicit target/mechanism descriptions and a useful class label", () => {
  const imported = records.filter(item => item.recordOrigin === "user_submitted");
  assert.equal(imported.length, 45);
  for (const item of imported) {
    assert.ok(typeof item.target === "string" && item.target.trim().length > 8, item.name + " target");
    assert.ok(typeof item.mechanism === "string" && item.mechanism.trim().length > 30, item.name + " mechanism");
    assert.ok(item.actionClass && item.actionClassLabel, item.name + " action class");
    assert.doesNotMatch(item.actionClassLabel, /Механизм не подтверждён/i, item.name);
    assert.equal(item.catalogCuration?.status, "curated", item.name + " curation");
  }
  assert.match(records.find(item => item.id === "user_adipotide").mechanism, /prohibitin/i);
  assert.match(records.find(item => item.id === "user_aicar").mechanism, /ZMP/);
  assert.match(records.find(item => item.id === "user_des_1_3_igf1").mechanism, /IGF1R/);
  assert.match(records.find(item => item.id === "user_dsip").mechanism, /адренергической/);
});

test("catalogue detail renderer displays effects, evidence labels and HTTPS references", () => {
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  const readme = readFileSync(resolve(root, "README.md"), "utf8");
  const css = readFileSync(resolve(root, "css/app.css"), "utf8");
  assert.ok(html.includes('js/catalog-education.js'));
  assert.ok(app.includes("function catalogEducationMarkup(item)"));
  assert.ok(app.includes("catalogEducationMarkup(p)"));
  assert.ok(app.includes("info.effects"));
  assert.ok(app.includes("CatalogEducation.effectLevelLabels"));
  assert.ok(!app.includes('id="pep-share"'));
  assert.ok(!app.includes('id="pep-copy-link"'));
  assert.ok(!app.includes("function sharePepCard"));
  assert.ok(css.includes(".catalog-effect-row"));
  assert.ok(readme.includes("two individually evidence-labelled effects"));
});


test("Hexarelin curation keeps human PK unknown and animal PK separately sourced", () => {
  const item = records.find(record => record.id === "d16");
  assert.ok(item);
  assert.equal(item.pkEvidence, "preclinical");
  assert.equal(item.halfLifeHours, null);
  assert.equal(item.pkDetails.human.status, "not_established");
  assert.equal(item.pkDetails.human.graphEligible, false);
  assert.match(item.pkDetails.human.note, /спад GH-ответа/);
  assert.equal(item.pkDetails.nonclinical.length, 2);
  assert.equal(item.pkDetails.nonclinical[0].species, "Dog");
  assert.equal(item.pkDetails.nonclinical[0].sourceLabel, "Hexarelin dog PK study, PMID 8545255");
  assert.equal(item.pkDetails.nonclinical[1].species, "Rat");
  assert.equal(item.pkDetails.nonclinical[1].sourceLabel, "Hexarelin rat disposition study, PMID 10611139");
});


test("curated bremelanotide uses the 2026 FDA VYLEESI label after curation is applied",()=>{
  const item=records.find(record=>record.id==="d10");
  assert.ok(item);
  assert.equal(item.sourceUrl,"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf");
  assert.equal(item.pkDetails.human.sourceUrl,"https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/210557s005lbl.pdf");
  assert.equal(item.pkDetails.human.sourceLabel,"FDA VYLEESI label, revised 2026-10, section 12.3");
  assert.equal(item.halfLifeHours,2.7);
  assert.deepEqual([...item.halfLifeRangeHours],[1.9,4.0]);
  assert.match(item.pkDetails.human.clearance,/6.5/);
  assert.match(item.pkDetails.human.tmax,/1 ч/);
  assert.match(item.pkDetails.human.note,/не переносить/);
});


test("catalogue detail prose keeps a readable full-width column beside source links", () => {
  const css = readFileSync(resolve(root, "css/app.css"), "utf8");
  assert.match(css, /#pepCardBody \.pk-field-row\s*\{[^}]*grid-template-columns:minmax\(0,1fr\) max-content/s);
  assert.match(css, /#pepCardBody \.pk-field-row \.kv\s*\{[^}]*width:100%/s);
  assert.match(css, /#pepCardBody \.catalog-education-row p,[\s\S]*?overflow-wrap:break-word/);
  assert.match(css, /writing-mode:horizontal-tb/);
  assert.match(css, /@media\(max-width:699px\)\s*\{[\s\S]*?#pepCardBody \.pk-field-row\s*\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
});

test("AAS, M-Tren, Halotestin, somatropin and mecasermin have distinct sourced safety profiles",()=>{
  for(const id of ["d102","d103","d74","d76","d77","d80","d82","d89","d92","d99","d100","d101"]){
    const item=records.find(record=>record.id===id),info=education.get(id);
    assert.ok(item&&info,id);
    assert.ok(info.safety.length>60,id);
    assert.ok(info.sources.length>=3,id);
    assert.ok(info.effects.length>=2,id);
  }
  assert.match(education.get("d89").useContext,/ААС|личной/i);
  assert.match(education.get("d92").useContext,/ААС|стероид|личной/i);
  assert.match(education.get("d77").safety,/ветеринар/i);
  assert.match(education.get("d76").safety,/ветеринар/i);
  assert.match(education.get("d99").evidence,/педиатр|показан/i);
  assert.match(education.get("d100").evidence,/первичн|дет/i);
});


test("every catalogue education entry follows the mandatory research-card schema", () => {
  assert.deepEqual(educationSchema.required, ["useContext", "evidence", "safety", "studyContext", "sources", "effects"]);
  const effectLevels = new Set(educationSchema.$defs.effect.properties.level.enum);
  assert.deepEqual([...effectLevels].sort(), [...levels].sort());
  for (const item of records) {
    const info = education.get(item.id);
    for (const field of educationSchema.required) assert.ok(Object.hasOwn(info, field), item.name + " missing " + field);
    for (const field of ["useContext", "evidence", "safety", "studyContext"]) {
      assert.equal(typeof info[field], "string", item.name + " " + field);
      assert.ok(info[field].trim().length >= 30, item.name + " " + field + " must be substantive");
    }
    assert.ok(Array.isArray(info.sources) && info.sources.length >= 1, item.name + " needs sources");
    assert.ok(Array.isArray(info.effects) && info.effects.length >= 2, item.name + " needs classified evidence entries");
    for (const source of info.sources) {
      assert.ok(source.label && source.url, item.name + " source metadata");
      assert.match(source.url, /^https:\/\//, item.name + " source must be HTTPS");
    }
    for (const effect of info.effects) {
      assert.ok(effectLevels.has(effect.level), item.name + " evidence level");
      assert.ok(effect.title && effect.detail, item.name + " effect text");
      if (effect.sourceUrl) assert.match(effect.sourceUrl, /^https:\/\//, item.name + " effect source must be HTTPS");
    }
  }
});

test("overall evidence grades are conservative and never promote preclinical-only claims to human evidence", () => {
  const expected = [["d99", "high"], ["d19", "moderate"], ["d1", "limited"], ["d2", "preclinical"], ["d3", "insufficient"]];
  for (const [id, grade] of expected) assert.equal(education.summarize(id).evidenceGrade, grade, id);
  for (const item of records) {
    const summary = education.summarize(item.id);
    assert.ok(["high", "moderate", "limited", "preclinical", "insufficient"].includes(summary.evidenceGrade), item.name);
    assert.ok(summary.evidenceGradeLabel && summary.evidenceGradeNote, item.name + " grade explanation");
    if (summary.evidenceGrade === "preclinical") assert.ok(!summary.categories.includes("Клинические данные у людей"), item.name);
  }
});

test("catalogue detail and list summaries visibly display the overall evidence grade", () => {
  const app = readFileSync(resolve(root, "js/app.js"), "utf8");
  const css = readFileSync(resolve(root, "css/app.css"), "utf8");
  assert.ok(app.includes("catalog-evidence-grade"));
  assert.ok(app.includes("catalog-research-grade"));
  assert.ok(app.includes("summary.evidenceGradeLabel"));
  assert.ok(css.includes(".catalog-evidence-grade"));
  assert.ok(css.includes(".catalog-research-grade"));
});
