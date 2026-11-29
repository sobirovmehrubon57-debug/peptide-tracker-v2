import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const context = createContext({ window: {} });
runInContext(readFileSync(resolve(root, "js/pk-model.js"), "utf8"), context);
const PK = context.window.PT_PK_MODEL;

test("Retatrutide uses the published six-day human half-life and 12–72 h Tmax range", () => {
  const item = {
    halfLifeHours: null,
    halfLifeRangeHours: [134, 165],
    pkEvidence: "human_study",
    pkDetails: { human: { graphEligible: true, tmaxRangeHours: [12, 72] } }
  };
  const p = PK.resolveParameters(item);
  assert.equal(p.eligible, true);
  assert.deepEqual(Array.from(p.halfLifeHours), [134, 165]);
  assert.deepEqual(Array.from(p.tmaxHours), [12, 72]);
  assert.equal(PK.buildScenarios(p).length, 4);
});

test("one-compartment elimination after the peak halves at one half-life", () => {
  assert.ok(Math.abs(PK.remainingAfterPeakPercent(144, 144) - 50) < 1e-10);
  assert.ok(Math.abs(PK.remainingAfterPeakPercent(72, 144) - 70.710678) < 1e-5);
  assert.ok(Math.abs(PK.remainingAfterPeakPercent(432, 144) - 12.5) < 1e-10);
});

test("subcutaneous absorption model starts at zero and peaks at the reported Tmax", () => {
  const ka = PK.absorptionRateForTmax(144, 48);
  assert.ok(ka > Math.log(2) / 144);
  const scenario = { ke: Math.log(2) / 144, ka, rawPeak: 1 };
  assert.equal(PK.rawConcentration(0, scenario), 0);
  const atPeak = PK.rawConcentration(48, scenario);
  assert.ok(atPeak > PK.rawConcentration(24, scenario));
  assert.ok(atPeak > PK.rawConcentration(72, scenario));
});

test("Tmax parser understands hour, minute and day ranges", () => {
  assert.deepEqual(Array.from(PK.parseTmaxText("Median 48 h (range 24–72 h)")), [24, 72]);
  assert.deepEqual(Array.from(PK.parseTmaxText("0.5–1 ч")), [0.5, 1]);
  assert.deepEqual(Array.from(PK.parseTmaxText("19–21 мин")), [19/60, 21/60]);
  assert.deepEqual(Array.from(PK.parseTmaxText("~2 суток")), [48, 48]);
});

test("depot release is not treated as ordinary terminal elimination", () => {
  const p = PK.resolveParameters({
    halfLifeRangeHours: [23*24, 30*24],
    pkEvidence: "label",
    pkDetails: { human: { graphEligible: true, halfLifeType: "depot_release" } }
  });
  assert.equal(p.eligible, false);
  assert.equal(p.depotRelease, true);
});

test("a human range remains a range rather than a midpoint", () => {
  const p = PK.resolveParameters({
    halfLifeHours: null,
    halfLifeRangeHours: [10, 13],
    pkEvidence: "label",
    pkDetails: { human: { graphEligible: true } }
  });
  assert.equal(p.eligible, true);
  assert.deepEqual(Array.from(p.halfLifeHours), [10, 13]);
  assert.equal(PK.buildScenarios(p).length, 2);
});

test("repeated administration model produces accumulation and a peak/trough", () => {
  const p = PK.resolveParameters({
    halfLifeHours: 144,
    pkEvidence: "human_study",
    pkDetails: { human: { graphEligible: true, tmaxHours: 48 } }
  });
  const scenario = PK.buildScenarios(p)[0];
  const repeated = PK.simulateRepeated(168, scenario);
  assert.ok(repeated.accumulationPeakRatio > 1);
  assert.ok(repeated.troughPercentOfSingleDoseCmax > 0);
  assert.ok(repeated.peakPercentOfSingleDoseCmax > repeated.troughPercentOfSingleDoseCmax);
});

test("an 84-hour interval represents a 3.5-day repeat scenario and preserves individual event times", () => {
  const p = PK.resolveParameters({
    halfLifeHours: 144,
    pkEvidence: "human_study",
    pkDetails: { human: { graphEligible: true, tmaxHours: 48 } }
  });
  const scenario = PK.buildScenarios(p)[0];
  const repeatedDoses = PK.buildRepeatedAdministrations(84, 3, 1);
  assert.deepEqual(Array.from(repeatedDoses, dose => dose.timeHours === 0 ? 0 : dose.timeHours), [0, -84, -168]);

  const journalEvents = [
    { timeHours: 0, amount: 1 },
    { timeHours: 84, amount: 1 },
    { timeHours: 168, amount: 1.5 }
  ];
  const at216 = PK.sumDoseResponses(216, scenario, journalEvents);
  const expected = journalEvents.reduce((sum, dose) =>
    sum + dose.amount * PK.normalizedSingleDose(216 - dose.timeHours, scenario), 0);
  assert.ok(Number.isFinite(at216) && at216 > 0);
  assert.ok(Math.abs(at216 - expected) < 1e-8);

  const repeated = PK.simulateRepeated(84, scenario);
  assert.ok(Number.isFinite(repeated.accumulationPeakRatio));
  assert.ok(repeated.accumulationPeakRatio > 1);
});

test("unverified and unknown human PK are not plotted as human profiles", () => {
  const p = PK.resolveParameters({
    halfLifeHours: null,
    pkEvidence: "preclinical",
    pkDetails: { human: { graphEligible: false } }
  });
  assert.equal(p.eligible, false);
  assert.deepEqual(Array.from(PK.buildScenarios(p)), []);
});

test("half-life ranges parsed from reported text never become a midpoint", () => {
  const p = PK.resolveParameters({
    halfLifeHours: 0.555,
    pkEvidence: "human_study",
    pkDetails: { human: { graphEligible: true, halfLifeText: "0.42–0.69 ч" } }
  });
  assert.equal(p.eligible, true);
  assert.deepEqual(Array.from(p.halfLifeHours), [0.42, 0.69]);
});

test("journal route must match the route used in the human PK study", () => {
  assert.equal(PK.routeMatches("subcutaneous", "SC; healthy volunteers"), true);
  assert.equal(PK.routeMatches("oral", "Oral; infigratinib"), true);
  assert.equal(PK.routeMatches("intravenous", "IV bolus/infusion"), true);
  assert.equal(PK.routeMatches("subcutaneous", "IV bolus"), false);
  assert.equal(PK.routeMatches("other", "SC"), false);
});

test("saved injections contribute separately to a selected historical point",()=>{
  const scenario={ke:Math.log(2)/144,ka:null,rawPeak:1,halfLifeHours:144};
  const events=[{timeHours:0,amount:1},{timeHours:24,amount:2}];
  const at72=PK.sumDoseResponses(72,scenario,events);
  const expected=100*Math.pow(0.5,72/144)+200*Math.pow(0.5,48/144);
  assert.ok(Math.abs(at72-expected)<1e-8);
  const first=PK.sumDoseResponses(72,scenario,[events[0]]);
  const second=PK.sumDoseResponses(72,scenario,[events[1]]);
  assert.ok(first>0&&second>first);
  assert.ok(Math.abs(at72-first-second)<1e-8);
});

test("journal route must match the human study route before its points are used",()=>{
  assert.equal(PK.routeMatches("subcutaneous","SC; human study"),true);
  assert.equal(PK.routeMatches("intramuscular","SC; human study"),false);
  assert.equal(PK.routeMatches("oral","SC; human study"),false);
});
