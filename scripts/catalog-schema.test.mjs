import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(resolve(root, "schemas/catalog-record.schema.json"), "utf8"));
const catalogueSource = readFileSync(resolve(root, "js/catalog-data.js"), "utf8");
const userCatalogueSource = readFileSync(resolve(root, "js/user-submitted-catalogue.js"), "utf8");
const userTimeSource = readFileSync(resolve(root, "js/user-reported-time-data.js"), "utf8");
const uxSource = readFileSync(resolve(root, "js/catalog-enhancements.js"), "utf8");
const appSource = readFileSync(resolve(root, "js/app.js"), "utf8");
const context = createContext({ window: {} });
runInContext(catalogueSource, context);
runInContext(userCatalogueSource, context);
runInContext(userTimeSource, context);
runInContext(uxSource, context);
const catalogue = context.window.PT_CATALOG;
const UX = context.window.PT_CATALOG_UX;
const clone = value => JSON.parse(JSON.stringify(value));

function normalizedBuiltIns() {
  return [...catalogue.DEFAULT_PEPTIDES, ...catalogue.DEFAULT_COMPOUNDS].map(definition => {
    const item = clone(definition);
    const metadata = catalogue.LEGACY_CATALOG_META[item.id] || {};
    for (const [key, value] of Object.entries(metadata)) {
      // A null scalar is intentional when a published human range is present.
      if (key === "halfLifeHours" && Array.isArray(item.halfLifeRangeHours)) continue;
      if (item[key] == null) item[key] = clone(value);
    }
    if (!item.catalogType) item.catalogType = "peptide";
    if (!item.catalogStatus) item.catalogStatus = "research";
    if (!item.route) item.route = "other";
    if (!Array.isArray(item.aliases)) item.aliases = [];
    if (!item.pkEvidence) item.pkEvidence = "unverified";
    if (!item.pkDetails) item.pkDetails = {
      human: { status: "not_established", halfLifeText: "Человеческий t½ не установлен." },
      nonclinical: []
    };
    return item;
  });
}
const records = normalizedBuiltIns();

function matchesType(value, type) {
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value);
  if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  if (type === "integer") return Number.isInteger(value);
  return typeof value === type;
}

// Small dependency-free validator for the JSON Schema keywords used by this project's schema.
function validate(value, definition, path = "$") {
  const errors = [];
  if (definition.type) {
    const types = Array.isArray(definition.type) ? definition.type : [definition.type];
    if (!types.some(type => matchesType(value, type))) {
      return [`${path}: expected ${types.join(" or ")}`];
    }
  }
  if (definition.enum && !definition.enum.includes(value)) errors.push(`${path}: value is not in enum`);
  if (typeof value === "string") {
    if (definition.minLength != null && value.length < definition.minLength) errors.push(`${path}: string is too short`);
    if (definition.pattern && !(new RegExp(definition.pattern)).test(value)) errors.push(`${path}: string does not match pattern`);
    if (definition.format === "uri") {
      try { new URL(value); } catch { errors.push(`${path}: invalid URI`); }
    }
    if (definition.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) {
      errors.push(`${path}: invalid date`);
    }
  }
  if (typeof value === "number" && definition.exclusiveMinimum != null && !(value > definition.exclusiveMinimum)) {
    errors.push(`${path}: number must be greater than ${definition.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (definition.minItems != null && value.length < definition.minItems) errors.push(`${path}: array is too short`);
    if (definition.uniqueItems && new Set(value.map(item => JSON.stringify(item))).size !== value.length) {
      errors.push(`${path}: array items must be unique`);
    }
    if (definition.items) value.forEach((item, index) => errors.push(...validate(item, definition.items, `${path}[${index}]`)));
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const key of definition.required || []) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push(`${path}: missing required property ${key}`);
    }
    for (const [key, propertySchema] of Object.entries(definition.properties || {})) {
      if (Object.prototype.hasOwnProperty.call(value, key)) errors.push(...validate(value[key], propertySchema, `${path}.${key}`));
    }
  }
  for (const sub of definition.allOf || []) errors.push(...validate(value, sub, path));
  if (definition.if) {
    const conditionMatches = validate(value, definition.if, path).length === 0;
    if (conditionMatches && definition.then) errors.push(...validate(value, definition.then, path));
    if (!conditionMatches && definition.else) errors.push(...validate(value, definition.else, path));
  }
  if (definition.anyOf && !definition.anyOf.some(sub => validate(value, sub, path).length === 0)) {
    errors.push(`${path}: did not match any allowed schema`);
  }
  if (definition.not && validate(value, definition.not, path).length === 0) {
    errors.push(`${path}: matched a forbidden schema`);
  }
  return errors;
}

test("all built-in catalogue cards satisfy the JSON Schema", () => {
  assert.ok(records.length >= 50, "catalogue should contain the built-in records");
  for (const record of records) {
    const errors = validate(record, schema);
    assert.deepEqual(errors, [], `${record.id} ${record.name}: ${errors.join("; ")}`);
  }
});

test("catalogue curation and mixture metadata are nested under properties and validated", () => {
  for (const key of ["catalogCuration", "mixture", "componentIds", "compositionNote"]) {
    assert.ok(schema.properties[key], key + " must be declared inside properties");
  }
  const sample = clone(records[0]);
  sample.catalogCuration = {
    status: "curated",
    lastVerified: "2026-12-05",
    sourceReview: "Reviewed against cited sources."
  };
  sample.mixture = true;
  sample.componentIds = ["d1", "d2"];
  sample.compositionNote = "Combination; component PK is not inferred.";
  assert.deepEqual(validate(sample, schema), []);

  for (const [key, invalid] of [
    ["catalogCuration", "curated"],
    ["mixture", "yes"],
    ["componentIds", "d1,d2"],
    ["compositionNote", 42]
  ]) {
    const broken = clone(sample);
    broken[key] = invalid;
    assert.ok(validate(broken, schema).some(message => message.startsWith("$.") && message.includes(key)),
      key + " must reject an invalid value");
  }
  const brokenCuration = clone(sample);
  brokenCuration.catalogCuration.lastVerified = "not-a-date";
  assert.ok(validate(brokenCuration, schema).some(message => message.includes("$.catalogCuration.lastVerified")),
    "curation date must be validated");
});

test("numeric human half-life values require an HTTPS source and explicit confidence grade", () => {
  const sample = clone(records.find(item => typeof item.halfLifeHours === "number"));
  assert.ok(sample, "at least one numeric human PK record is expected");
  assert.ok(sample.pkDetails.human.sourceUrl);
  assert.ok(sample.pkDetails.human.confidence);
  delete sample.pkDetails.human.sourceUrl;
  delete sample.pkDetails.human.confidence;
  assert.ok(validate(sample, schema).some(message => message.includes("missing required property")));
});

test("animal half-life data stay outside the primary human PK section", () => {
  const unknown = clone(records.find(item => item.halfLifeHours === null && Array.isArray(item.pkDetails.nonclinical)));
  assert.ok(unknown, "a record with unknown human PK is expected");
  assert.equal(Object.hasOwn(unknown.pkDetails.human, "animal_t12"), false);
  assert.equal(validate(unknown, schema).length, 0, "nonclinical section may still contain separate animal observations");
  unknown.pkDetails.human.animal_t12 = 0.25;
  assert.ok(validate(unknown, schema).some(message => message.includes("forbidden")));
});

test("brand aliases resolve to the correct molecule through the production fuzzy search", () => {
  const expected = [
    ["Ozempic", "d20"],
    ["Wegovy", "d20"],
    ["Rybelsus", "d71"],
    ["Mounjaro", "d18"],
    ["Zepbound", "d18"],
    ["Saxenda", "d23"],
    ["Victoza", "d23"]
  ];
  for (const [brand, id] of expected) {
    const matches = records.filter(record => UX.searchScore(record, brand) > 0).map(record => record.id);
    assert.deepEqual(matches, [id], `${brand} must resolve to ${id} only`);
  }
});

test("human PK confidence label is present in the existing PK card renderer", () => {
  const sourced = records.filter(item => item.halfLifeHours !== null);
  assert.ok(sourced.length > 0);
  assert.ok(sourced.every(item => ["high", "moderate"].includes(item.pkDetails.human.confidence)));
  assert.ok(appSource.includes("human.confidenceLabel"));
});

test("iOS layout adapts to the visual viewport, container resize and safe-area insets", () => {
  const app = appSource;
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  const css = readFileSync(resolve(root, "css/app.css"), "utf8");
  assert.ok(app.includes("new ResizeObserver"));
  assert.ok(app.includes("window.visualViewport.addEventListener('resize'"));
  assert.ok(app.includes("syncAppViewport"));
  assert.ok(css.includes("-webkit-overflow-scrolling:touch"));
  assert.ok(css.includes("env(safe-area-inset-bottom)"));
  assert.match(html, /name=["']viewport["'][^>]*viewport-fit=cover/);
});


test("a human half-life range requires a human source and confidence grade", () => {
  const range = clone(records.find(item => Array.isArray(item.halfLifeRangeHours)));
  assert.ok(range, "at least one range record exists");
  assert.ok(validate(range, schema).length === 0);
  delete range.pkDetails.human.sourceUrl;
  delete range.pkDetails.human.confidence;
  assert.ok(validate(range, schema).some(message => message.includes("missing required property")));
});

test("Tmax ranges and PK type distinctions are represented in the catalogue schema", () => {
  const retatrutide = clone(records.find(item => item.id === "d19"));
  assert.deepEqual(retatrutide.pkDetails.human.tmaxRangeHours, [12, 72]);
  assert.ok(["terminal", "effective", "depot_release"].includes(retatrutide.pkDetails.human.halfLifeType));
});

test("Retatrutide, tirzepatide and semaglutide store Tmax in the human PK section", () => {
  for (const id of ["d18", "d19", "d20"]) {
    const item = records.find(record => record.id === id);
    assert.ok(item, id);
    assert.ok(Array.isArray(item.pkDetails.human.tmaxRangeHours), id);
    assert.equal(validate(item, schema).length, 0, id);
  }
  assert.deepEqual(records.find(record => record.id === "d19").pkDetails.human.tmaxRangeHours, [12, 72]);
});

test("user-submitted entries stay reference-only unless a source-reviewed curation record exists", () => {
  const imported = records.filter(item => item.recordOrigin === "user_submitted");
  assert.ok(imported.length >= 35, "submitted list should contribute new reference records");
  const curated = imported.filter(item => item.catalogCuration?.status === "curated");
  assert.ok(curated.length >= 25, "the submitted list should contain source-reviewed enrichment");
  for (const item of imported) {
    assert.equal(item.trackable, false, item.name + " must remain outside injection scheduling until verified");
    assert.equal(item.doseDefault, false, item.name + " must not prefill a dose");
    assert.ok(Array.isArray(item.focusAreas) && item.focusAreas.length > 0, item.name + " needs navigation tags");
    if (item.catalogCuration?.status === "curated") {
      assert.equal(item.catalogCuration.lastVerified, "2026-12-05");
      assert.ok(item.catalogCuration.sourceReview.length > 0);
      if (item.halfLifeHours !== null || Array.isArray(item.halfLifeRangeHours)) {
        const human = item.pkDetails.human;
        assert.ok(/^https:\/\//.test(human.sourceUrl || item.sourceUrl || ""), item.name + " numeric human PK needs HTTPS source");
        assert.ok(["high", "moderate"].includes(human.confidence), item.name + " numeric human PK needs an evidence tier");
        if (human.graphEligible === false) {
          assert.match(human.note || "", /graph is not eligible|single first-order|not supported/i, item.name + " numeric PK excluded from graph needs an explicit model limitation");
        } else {
          assert.equal(human.graphEligible, true, item.name + " validated PK may enter the graph");
        }
      } else {
        assert.equal(item.pkDetails.human.graphEligible, false, item.name + " unknown/weak PK must stay out of the graph");
      }
    } else {
      assert.equal(item.halfLifeHours, null, item.name + " without curation must not invent a human half-life");
      assert.equal(item.pkEvidence, "unverified", item.name + " without curation must remain unverified");
      assert.equal(item.pkDetails.human.graphEligible, false, item.name + " must not enter the PK graph");
    }
    for (const key of ["typicalDose", "frequency", "cycle", "stackWith", "reconstitution", "storage", "pros", "cons", "notes"]) {
      assert.equal(Object.hasOwn(item, key), false, item.name + " must not contain " + key);
    }
  }
});

test("focus labels are searchable and imported records retain their provenance", () => {
  const amino = records.find(item => item.name === "5-Amino-1MQ");
  const blend = records.find(item => item.name === "KLOW");
  assert.ok(amino);
  assert.ok(blend);
  assert.ok(UX.searchScore(amino, "снижение веса") > 0);
  assert.ok(UX.searchScore(blend, "восстановление") > 0);
  assert.equal(blend.recordOrigin, "user_submitted");
});


test("all supplied time references are attached to the matching catalogue cards", () => {
  const dataset = context.window.PT_USER_REPORTED_TIME;
  assert.ok(dataset, "user-reported time registry should be loaded");
  assert.deepEqual(Array.from(dataset.missingRecords), [], "every supplied name should match one catalogue record");
  assert.ok(dataset.entries.length >= 65, "the submitted list should contribute a complete time index");
  for (const record of dataset.entries) {
    const item = records.find(value => value.name === record.name);
    assert.ok(item, record.name + " should have a catalogue card");
    assert.equal(record.id, item.id, record.name + " should carry its stable catalogue ID");
    assert.ok(item.userReportedTime, record.name + " should carry its submitted time entry");
    assert.equal(item.userReportedTime.source, "user_supplied_list");
    assert.equal(item.userReportedTime.verified, false);
    for (const entry of item.userReportedTime.entries) {
      assert.equal(entry.verified, false, record.name + " submitted interval must remain unverified");
      assert.ok(Number.isFinite(entry.minHours) && entry.minHours >= 0);
      assert.ok(Number.isFinite(entry.maxHours) && entry.maxHours >= entry.minHours);
    }
  }
});

test("submitted intervals never replace verified human half-life or become PK graph inputs", () => {
  const tirzepatide = records.find(item => item.name === "Tirzepatide");
  const retatrutide = records.find(item => item.name === "Retatrutide");
  const carnitine = records.find(item => item.name === "L-Carnitine (liquid)");
  assert.ok(tirzepatide && retatrutide && carnitine);
  assert.equal(tirzepatide.pkEvidence, "label");
  assert.equal(tirzepatide.pkDetails.human.graphEligible, true);
  assert.ok(tirzepatide.pkDetails.human.sourceUrl.startsWith("https://"));
  assert.equal(tirzepatide.userReportedTime.verified, false);
  assert.equal(retatrutide.userReportedTime.verified, false);
  assert.ok(carnitine.userReportedTime.entries.some(entry => entry.kind === "tmax"));
  assert.ok(carnitine.userReportedTime.entries.some(entry => entry.kind === "plasma_duration"));
  assert.equal(carnitine.userReportedTime.entries.some(entry => entry.kind === "unspecified_time"), false);
  assert.match(appSource, /renderUserReportedTime\(item\)/);
  assert.match(appSource, /renderAllUserReportedTimes\(\)/);
});

test("mixture cards have exact component IDs and never inherit or average component PK", () => {
  const combo = records.find(item => item.name === "KLOW");
  const glow = records.find(item => item.name === "GLOW");
  const unspecified = records.find(item => item.name === "GLP/GIP dual agonist (identity unspecified)");
  assert.ok(combo && glow && unspecified);
  assert.equal(combo.userReportedTime.entries.length, 4);
  assert.deepEqual(Array.from(combo.userReportedTime.entries, entry => entry.component), ["KPV", "BPC-157", "TB-500", "GHK-Cu"]);
  assert.deepEqual(combo.componentIds, ["d40", "d1", "d2", "d11"]);
  assert.deepEqual(glow.componentIds, ["d1", "d2", "d11"]);
  assert.equal(combo.mixture, true);
  assert.equal(combo.halfLifeHours, null);
  assert.equal(combo.halfLifeRangeHours, undefined);
  assert.equal(combo.pkDetails.human.graphEligible, false);
  assert.equal(unspecified.halfLifeHours, null);
  assert.equal(unspecified.componentIds.length, 0);
});



test("curated PK values are route/formulation-specific and unknowns stay null", () => {
  const byId = id => records.find(item => item.id === id);
  const ipamorelin = byId("d4");
  const ghrp6 = byId("d6");
  const pt141 = byId("d10");
  const tesamorelin = byId("d14");
  const hexarelin = byId("d16");
  const ss31 = byId("d48");
  const survodutide = byId("d55");
  const mazdutide = byId("d56");
  assert.equal(ipamorelin.halfLifeHours, 2);
  assert.equal(ipamorelin.pkDetails.human.route, "IV infusion");
  assert.equal(ipamorelin.pkDetails.human.graphEligible, false);
  assert.equal(ghrp6.halfLifeHours, null);
  assert.equal(ghrp6.pkDetails.human.route, "IV bolus");
  assert.equal(ghrp6.pkDetails.human.graphEligible, false);
  assert.match(ghrp6.pkDetails.human.halfLifeText, /2.5 ± 1.1 ч/);
  assert.deepEqual(pt141.halfLifeRangeHours, [1.9, 4.0]);
  assert.ok(Math.abs(tesamorelin.halfLifeHours - 11 / 60) < 1e-8);
  assert.equal(hexarelin.halfLifeHours, null);
  assert.equal(hexarelin.pkEvidence, "preclinical");
  assert.equal(hexarelin.pkDetails.human.status, "not_established");
  assert.equal(hexarelin.pkDetails.human.graphEligible, false);
  assert.equal(hexarelin.pkDetails.nonclinical.length, 2);
  assert.equal(hexarelin.pkDetails.nonclinical[0].species, "Dog");
  assert.equal(hexarelin.pkDetails.nonclinical[1].species, "Rat");
  assert.equal(ss31.halfLifeHours, 2.8);
  assert.equal(ss31.pkEvidence, "human_study");
  assert.equal(survodutide.halfLifeHours, null);
  assert.equal(survodutide.pkDetails.human.graphEligible, false);
  assert.equal(mazdutide.catalogStatus, "jurisdiction_dependent");
  assert.match(mazdutide.regulatoryStatus, /Китае/);
  assert.equal(mazdutide.halfLifeHours, 192);
  assert.equal(byId("d9").halfLifeHours, null);
  assert.equal(byId("d1").halfLifeHours, null);
  assert.equal(byId("d11").halfLifeHours, null);
  assert.equal(byId("user_l_carnitine").halfLifeHours, 17.4);
  assert.equal(byId("user_vip").halfLifeHours, 1 / 60);
  assert.equal(byId("user_afamelanotide").halfLifeHours, 0.5);
  assert.equal(byId("user_afamelanotide").pkDetails.human.halfLifeType, "terminal");
  assert.equal(byId("user_afamelanotide").pkDetails.human.graphEligible, false);
  assert.equal(byId("user_oxytocin_in").halfLifeHours, null);
});

test("catalogue labels are centralized and shared by imported records", () => {
  assert.equal(catalogue.FOCUS_LABELS, catalogue.FOCUS_AREA_LABELS);
  assert.equal(catalogue.FOCUS_AREA_LABELS.weight_loss, "Снижение веса");
  assert.equal(catalogue.FOCUS_AREA_LABELS.recovery, "Восстановление");
  assert.equal(catalogue.catalogTypeLabel("blend"), "Смесь / комплекс");
  assert.equal(catalogue.catalogTypeLabel("small_molecule"), "Малая молекула");
  assert.equal(catalogue.catalogTypeLabel("unknown"), "Пептид / белок");
  assert.match(userCatalogueSource, /const areas = focusById\[item\.id\]/);
  assert.doesNotMatch(userCatalogueSource, /const focusByName/);
  const focusMap = catalogue.FOCUS_AREAS_BY_ID;
  assert.ok(focusMap && Object.keys(focusMap).length >= 34);
  for (const [id, areas] of Object.entries(focusMap)) {
    assert.ok(records.some(item => item.id === id), id + " focus metadata must reference a catalogue ID");
    assert.ok(areas.length > 0 && areas.every(area => Object.hasOwn(catalogue.FOCUS_AREA_LABELS, area)), id + " must use known focus labels");
  }
});

test("reported-time rows and compound selectors use stable catalogue IDs", () => {
  const dataset = context.window.PT_USER_REPORTED_TIME;
  for (const record of dataset.entries) {
    const item = records.find(value => value.name === record.name);
    assert.ok(item);
    assert.equal(record.id, item.id, record.name + " should have its stable catalogue ID");
  }
  assert.match(appSource, /byId\(peptides,record\.id\)/);
  assert.doesNotMatch(appSource, /peptides\.find\(value=>value\.name===record\.name\)/);
  assert.match(appSource, /pkAllReportedTimesRendered = false/);
  assert.match(appSource, /catalogSearchDebounceTimer/);
});


test("human absolute PK parameters require provenance and the one-compartment model shape",()=>{
  const retatrutide=records.find(record=>record.id==="d19");
  assert.ok(retatrutide);
  const humanSchema=schema.properties.pkDetails.properties.human.properties;
  assert.ok(humanSchema.parameterEvidence);
  assert.ok(humanSchema.concentrationModel);
  const parameters=retatrutide.pkDetails.human.parameterEvidence;
  for(const key of ["halfLife","tmax","apparentClearance","apparentVolume","absorptionRate"]){
    const value=parameters[key];
    assert.ok(value,key+" is required in retatrutide provenance");
    for(const field of ["value","unit","sourceUrl","year","population","dose","route","evidence"])
      assert.ok(Object.prototype.hasOwnProperty.call(value,field),key+" must include "+field);
  }
  assert.deepEqual(validate(retatrutide,schema),[]);
  const broken=clone(retatrutide);
  delete broken.pkDetails.human.parameterEvidence.tmax.sourceUrl;
  assert.ok(validate(broken,schema).some(message=>message.includes("sourceUrl")),
    "missing parameter source URL must fail validation");
  const wrongEvidence=clone(retatrutide);
  wrongEvidence.pkDetails.human.parameterEvidence.absorptionRate.evidence="animal_model";
  assert.ok(validate(wrongEvidence,schema).some(message=>message.includes("enum")),
    "animal evidence must not be accepted for human PK model parameters");
});

test("mazdutide retains sourced human half-life but is excluded from absolute concentration",()=>{
  const mazdutide=catalogue.DEFAULT_COMPOUNDS.find(record=>record.id==="d56");
  assert.ok(mazdutide);
  assert.ok(mazdutide.halfLifeHours === null || mazdutide.halfLifeHours === 192);
  assert.match(mazdutide.pkDetails.human.halfLifeText,/(?:150\.9–403\.5 ч|~192 ч)/);
  assert.ok(mazdutide.pkDetails.human.sourceUrl);
  assert.equal(mazdutide.pkDetails.human.concentrationModel,undefined);
  assert.equal(mazdutide.pkDetails.human.concentrationModel,undefined);
  assert.deepEqual(validate(mazdutide,schema),[]);
});
