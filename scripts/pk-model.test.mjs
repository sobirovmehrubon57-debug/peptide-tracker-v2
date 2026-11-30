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
runInContext(readFileSync(resolve(root, "js/catalog-data.js"), "utf8"), context);
const catalog = context.window.PT_CATALOG;
const catalogItems = catalog.DEFAULT_PEPTIDES.concat(catalog.DEFAULT_COMPOUNDS);

function sourceParameter(value,unit="h",overrides={}){
  return {
    value,unit,sourceUrl:"https://example.org/human-pk-primary",
    year:2026,population:"Healthy adult human volunteers",
    dose:"Single dose in a published human PK study",route:"SC",
    evidence:"published_human_study",...overrides
  };
}
function completeParameterEvidence({halfLife=24,tmax=4,volume=10,clearance=null}={}){
  return {
    halfLife:sourceParameter(halfLife,"h"),
    tmax:sourceParameter(tmax,"h"),
    ...(volume!=null?{apparentVolume:sourceParameter(volume,"L")}:
      clearance!=null?{apparentClearance:sourceParameter(clearance,"L/h")}:{})
  };
}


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


test("plasma concentration scenarios require verified human volume and Tmax data", () => {
  const valid = {
    halfLifeHours: 24,
    pkEvidence: "label",
    pkDetails: { human: {
      graphEligible: true,
      tmaxHours: 4,
      parameterEvidence: completeParameterEvidence({halfLife:24,tmax:4,volume:11}),
      concentrationModel: {
        type: "one_compartment_first_order_absorption",
        apparentVolumeL: [10, 12],
        volumeBasis: "V/F"
      }
    } }
  };
  const p = PK.resolveParameters(valid);
  assert.equal(p.concentrationEligible, true);
  assert.deepEqual(Array.from(p.apparentVolumeL), [10, 12]);
  assert.equal(PK.buildConcentrationScenarios(p).length, 2);
});

test("plasma concentration model follows the dose, absorption peak and apparent V/F", () => {
  const p = PK.resolveParameters({
    halfLifeHours: 24,
    pkEvidence: "human_study",
    pkDetails: { human: {
      graphEligible: true,
      tmaxHours: 4,
      parameterEvidence: completeParameterEvidence({halfLife:24,tmax:4,volume:10}),
      concentrationModel: {
        type: "one_compartment_first_order_absorption",
        apparentVolumeL: 10,
        volumeBasis: "V/F"
      }
    } }
  });
  const scenario = PK.buildConcentrationScenarios(p)[0];
  const events = [{ timeHours: 0, amount: 1 }];
  const atZero = PK.sumPlasmaConcentrationMgPerL(0, scenario, events);
  const atPeak = PK.sumPlasmaConcentrationMgPerL(4, scenario, events);
  const before = PK.sumPlasmaConcentrationMgPerL(2, scenario, events);
  const after = PK.sumPlasmaConcentrationMgPerL(8, scenario, events);
  assert.equal(atZero, 0);
  assert.ok(atPeak > before);
  assert.ok(atPeak > after);
  const doubled = PK.sumPlasmaConcentrationMgPerL(4, scenario, [{ timeHours: 0, amount: 2 }]);
  assert.ok(Math.abs(doubled - 2 * atPeak) < 1e-12);
  assert.ok(atPeak > 0 && atPeak < 1);
});

test("plasma concentration refuses missing volume, missing Tmax and unverified half-life", () => {
  const noVolume = PK.resolveParameters({
    halfLifeHours: 24,
    pkEvidence: "label",
    pkDetails: { human: { graphEligible: true, tmaxHours: 4, parameterEvidence: {
      halfLife:sourceParameter(24,"h"),tmax:sourceParameter(4,"h")
    } } }
  });
  assert.equal(noVolume.eligible, true);
  assert.equal(noVolume.concentrationEligible, false);
  assert.deepEqual(Array.from(PK.buildConcentrationScenarios(noVolume)), []);

  const noTmax = PK.resolveParameters({
    halfLifeHours: 24,
    pkEvidence: "label",
    pkDetails: { human: { graphEligible: true,
      parameterEvidence:{halfLife:sourceParameter(24,"h"),apparentVolume:sourceParameter(10,"L")},
      concentrationModel: { type: "one_compartment_first_order_absorption", apparentVolumeL: 10, volumeBasis: "V/F" }
    } }
  });
  assert.equal(noTmax.concentrationEligible, false);

  const unverified = PK.resolveParameters({
    halfLifeHours: null,
    pkEvidence: "preclinical",
    pkDetails: { human: { graphEligible: false,
      concentrationModel: { type: "one_compartment_first_order_absorption", apparentVolumeL: 10, volumeBasis: "V/F" }
    } }
  });
  assert.equal(unverified.eligible, false);
  assert.equal(unverified.concentrationEligible, undefined);
});

test("concentration ranges preserve half-life, Tmax and V/F endpoints instead of inventing a midpoint", () => {
  const p = PK.resolveParameters({
    halfLifeRangeHours: [120, 144],
    pkEvidence: "label",
    pkDetails: { human: {
      graphEligible: true,
      tmaxRangeHours: [8, 72],
      parameterEvidence:completeParameterEvidence({halfLife:132,tmax:24,volume:10.75}),
      concentrationModel: {
        type: "one_compartment_first_order_absorption",
        apparentVolumeL: [9.7, 11.8],
        volumeBasis: "V/F"
      }
    } }
  });
  assert.equal(PK.buildConcentrationScenarios(p).length, 8);
  assert.deepEqual(Array.from(p.halfLifeHours), [120, 144]);
  assert.deepEqual(Array.from(p.tmaxHours), [8, 72]);
  assert.deepEqual(Array.from(p.apparentVolumeL), [9.7, 11.8]);
});


test("catalogue enables only complete source-provenanced human PK entries", () => {
  for (const id of ["d18", "d19", "d20", "d22", "d23", "d24", "d54", "d55", "d71", "d72"]) {
    const item = catalogItems.find(entry => entry.id === id);
    assert.ok(item, "missing catalogue entry " + id);
    const parameters = PK.resolveParameters(item);
    assert.equal(parameters.eligible, true, id + " human t½");
    assert.equal(parameters.concentrationEligible, true, id + " plasma concentration");
    assert.equal(parameters.parameterProvenance.halfLife, true, id + " half-life source");
    assert.equal(parameters.parameterProvenance.tmax, true, id + " Tmax source");
    assert.ok(parameters.parameterProvenance.apparentVolume || parameters.parameterProvenance.apparentClearance,
      id + " apparent V/F or CL/F source");
    assert.ok(PK.buildConcentrationScenarios(parameters).length > 0, id + " model scenarios");
  }
  const mazdutide=catalogItems.find(entry=>entry.id==="d56");
  assert.ok(mazdutide);
  assert.equal(PK.resolveParameters(mazdutide).eligible,true,"mazdutide human t½ remains listed");
  assert.equal(PK.resolveParameters(mazdutide).concentrationEligible,false,"mazdutide has no validated apparent V/F or CL/F");
  const bpc = catalogItems.find(entry => entry.id === "d1");
  const tb500 = catalogItems.find(entry => entry.id === "d2");
  assert.ok(bpc&&tb500);
  assert.equal(PK.resolveParameters(bpc).eligible, false);
  assert.equal(PK.resolveParameters(tb500).eligible, false);
});


test("retatrutide Phase 1 nominal profile reproduces the 6 mg Cmax and Tmax controls", () => {
  const item=catalogItems.find(entry=>entry.id==="d19");
  assert.ok(item);
  const parameters=PK.resolveParameters(item);
  assert.equal(parameters.concentrationEligible,true);
  assert.deepEqual(Array.from(parameters.halfLifeHours),[134,165]);
  assert.deepEqual(Array.from(parameters.tmaxHours),[12,72]);
  const scenario=PK.buildConcentrationScenarios(parameters)[0];
  assert.ok(scenario.ka>scenario.ke);
  assert.ok(Math.abs(scenario.ka-0.055)<1e-12);
  assert.ok(Math.abs(scenario.ke-0.035/7.2)<1e-12);
  const cmax=PK.sumPlasmaConcentrationMgPerL(scenario.tmaxHours,scenario,[{timeHours:0,amount:6}]);
  assert.ok(Math.abs(cmax-0.635)<=0.635*0.15,
    "6 mg model Cmax "+cmax+" must be within ±15% of 0.635 mg/L");
  assert.ok(scenario.tmaxHours>=36&&scenario.tmaxHours<=60,
    "modeled Tmax "+scenario.tmaxHours+" must be in 36–60 h");
  const aucNgHourPerMl=6/0.035*1000;
  assert.ok(Math.abs(aucNgHourPerMl-150000)<=150000*0.15,
    "dose/CL-derived AUC "+aucNgHourPerMl+" must be within ±15% of 150000 ng·h/mL");
  const threePointFiveDays=PK.accumulationRatioAtPeak(84,scenario);
  const weekly=PK.accumulationRatioAtPeak(168,scenario);
  assert.ok(Math.abs(threePointFiveDays-3.0)<=0.1*3.0,
    "84 h accumulation ratio "+threePointFiveDays+" should be close to 3.0");
  assert.ok(Math.abs(weekly-1.8)<=0.1*1.8,
    "168 h accumulation ratio "+weekly+" should be close to 1.8");
});

test("model refuses source-less parameter values and distinguishes calculated ka",()=>{
  const item=catalogItems.find(entry=>entry.id==="d19");
  const human=item.pkDetails.human;
  assert.equal(human.parameterEvidence.absorptionRate.evidence,"derived");
  assert.match(human.parameterEvidence.absorptionRate.method,/ka.*не измерялся|ka.*не публиковался/i);
  const altered=structuredClone(item);
  delete altered.pkDetails.human.parameterEvidence.tmax.sourceUrl;
  assert.equal(PK.resolveParameters(altered).concentrationEligible,false);
});

test("per-dose concentration scenarios preserve separate survodutide BMI populations",()=>{
  const item=catalogItems.find(entry=>entry.id==="d55");
  const parameters=PK.resolveParameters(item);
  const scenarios=PK.buildConcentrationScenarios(parameters);
  assert.equal(scenarios.length,2);
  assert.deepEqual(Array.from(scenarios.map(x=>x.halfLifeHours)).sort((a,b)=>a-b),[118,126]);
  assert.deepEqual(Array.from(scenarios.map(x=>x.apparentVolumeL)).sort((a,b)=>a-b),[8.07,9.79]);
  assert.equal(new Set(scenarios.map(x=>x.populationProfile)).size,2);
});

test("single-dose evidence records do not authorize concentration extrapolation beyond the studied dose",()=>{
  for(const [id,dose] of [["d54",0.6],["d55",0.3]]){
    const item=catalogItems.find(entry=>entry.id===id);
    const range=item.pkDetails.human.concentrationModel.doseRangeMg;
    assert.deepEqual(Array.from(range),[dose,dose]);
  }
});


test("pasireotide SC keeps the label-derived effective half-life distinct from terminal t½", () => {
  const item = catalogItems.find(entry => entry.id === "d59");
  assert.ok(item, "pasireotide SC catalogue record exists");
  const parameters = PK.resolveParameters(item);
  assert.equal(parameters.eligible, true, "label-backed human half-life remains visible");
  assert.equal(parameters.halfLifeType, "effective", "10–13 h is effective, not terminal");
  assert.equal(parameters.concentrationEligible, false,
    "effective half-life alone does not establish an absolute concentration model");
});


test("thymosin alpha-1 keeps the primary-study upper bound visible and has no absolute concentration model", () => {
  const item = catalogItems.find(entry => entry.id === "d13");
  assert.ok(item);
  assert.equal(item.halfLifeHours, 2, "the current scalar is a secondary-source approximation");
  assert.match(item.pkDetails.human.halfLifeText, /<3 ч/,
    "the primary study reports less than 3 hours, not a measured 2-hour mean");
  assert.match(item.pkDetails.human.note, /приближённая оценка/);
  assert.equal(PK.resolveParameters(item).concentrationEligible, false,
    "SC half-life alone does not establish absolute concentration PK");
});

test("tesamorelin record preserves EGRIFTA WR formulation-specific label values", () => {
  const item = catalogItems.find(entry => entry.id === "d14");
  assert.ok(item);
  assert.ok(Math.abs(item.halfLifeHours - 11 / 60) < 1e-12);
  assert.match(item.pkDetails.human.route, /EGRIFTA WR/);
  assert.match(item.pkDetails.human.halfLifeText, /11 мин/);
  assert.match(item.pkDetails.human.volumeDistribution, /л\/кг/);
  assert.equal(PK.resolveParameters(item).concentrationEligible, false,
    "weight-normalized volume and formulation-specific F do not create an absolute model");
});

test("orforglipron derives apparent CL/F without substituting IV Vss as oral V/F", () => {
  const item = catalogItems.find(entry => entry.id === "d72");
  assert.ok(item);
  const human = item.pkDetails.human;
  assert.equal(human.parameterEvidence.apparentClearance.evidence, "derived");
  assert.equal(human.concentrationModel.clearanceBasis, "CL/F");
  assert.equal(human.concentrationModel.apparentVolumeL, undefined);
  assert.equal(human.concentrationModel.volumeBasis, undefined);
  assert.equal(human.parameterEvidence.apparentVolume, undefined);
  assert.equal(PK.resolveParameters(item).concentrationEligible, true);
});


test("sermorelin legacy half-life without route-specific provenance stays outside validated human PK", () => {
  const item = catalogItems.find(entry => entry.id === "d15");
  assert.ok(item);
  assert.ok(Math.abs(item.halfLifeHours - 11.5 / 60) < 1e-12);
  const parameters = PK.resolveParameters(item);
  assert.equal(parameters.eligible, true, "the current review-backed half-life remains visible");
  assert.equal(parameters.concentrationEligible, false,
    "half-life-only evidence does not establish absolute concentration PK");
});

test("lixisenatide label-backed half-life alone does not enable an absolute concentration model", () => {
  const item = catalogItems.find(entry => entry.id === "d25");
  assert.ok(item);
  const parameters = PK.resolveParameters(item);
  assert.equal(item.halfLifeHours, 3);
  assert.equal(parameters.eligible, true);
  assert.deepEqual(Array.from(parameters.tmaxHours), [1, 3.5]);
  assert.equal(parameters.concentrationEligible, false,
    "textual Tmax without parameter-level Vz/F or CL/F provenance does not enable an absolute model");
});

test("elamipretide remains normalized-only without a weight-specific absolute PK model", () => {
  const item = catalogItems.find(entry => entry.id === "d48");
  assert.ok(item);
  const parameters = PK.resolveParameters(item);
  assert.equal(parameters.eligible, true);
  assert.equal(parameters.halfLifeHours[0], 2.8);
  assert.deepEqual(Array.from(parameters.tmaxHours), [0.5, 1]);
  assert.equal(parameters.concentrationEligible, false);
});

test("CJC-1295 DAC half-life range does not imply an absolute concentration model", () => {
  const item = catalogItems.find(entry => entry.id === "d49");
  assert.ok(item);
  const parameters = PK.resolveParameters(item);
  assert.equal(parameters.eligible, true);
  assert.deepEqual(Array.from(parameters.halfLifeHours), [139.2, 194.4]);
  assert.deepEqual(Array.from(parameters.tmaxHours), [1, 1.5]);
  assert.equal(parameters.concentrationEligible, false);
});

test("lanreotide Autogel catalog record preserves depot-release semantics", () => {
  const item = catalogItems.find(entry => entry.id === "d58");
  assert.ok(item);
  assert.equal(item.pkDetails.human.halfLifeType, "depot_release");
  const parameters = PK.resolveParameters(item);
  assert.equal(parameters.eligible, false,
    "depot-release-limited PK must not enter the ordinary terminal profile");
});
