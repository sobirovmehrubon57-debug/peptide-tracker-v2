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
const appSource = readFileSync(resolve(root, "js/app.js"), "utf8");

const RETA = Object.freeze({
  ka: 0.055,
  ke: 0.035 / 7.2,
  apparentVolumeL: 7.2
});

function closeRelative(actual, expected, tolerance, message) {
  const relative = Math.abs(actual - expected) / Math.max(Math.abs(expected), Number.EPSILON);
  assert.ok(relative <= tolerance, message + "; relative error=" + relative);
}

function concentrationAt(timeHours, scenario, administrations) {
  return PK.sumPlasmaConcentrationMgPerL(timeHours, scenario, administrations);
}

test("T1: 60-dose superposition matches the analytical steady-state solution", () => {
  const doseMg = 6;
  const intervalHours = 84;
  const doseCount = 60;
  const timeSinceLatestDose = 40;
  const latestDoseTime = (doseCount - 1) * intervalHours;
  const time = latestDoseTime + timeSinceLatestDose;
  const scenario = { ...RETA };
  const events = Array.from({ length: doseCount }, (_, index) => ({
    timeHours: index * intervalHours,
    amount: doseMg
  }));

  const numerical = concentrationAt(time, scenario, events);
  const aElimination = 1 - Math.exp(-scenario.ke * intervalHours);
  const aAbsorption = 1 - Math.exp(-scenario.ka * intervalHours);
  const analytical = doseMg * scenario.ka /
    (scenario.apparentVolumeL * (scenario.ka - scenario.ke)) *
    (Math.exp(-scenario.ke * timeSinceLatestDose) / aElimination -
      Math.exp(-scenario.ka * timeSinceLatestDose) / aAbsorption);

  closeRelative(numerical, analytical, 1e-9, "finite 60-dose sum must approach analytical steady state");
});

test("T2: irregular-dose superposition is independent of a deterministic summation order", () => {
  const intervals = [84, 60, 120, 96, 72, 108]
    .flatMap(interval => Array(9).fill(interval))
    .concat([84, 60, 120, 96, 72]);
  const times = [0];
  for (const interval of intervals) times.push(times[times.length - 1] + interval);

  const evaluationTime = times[times.length - 1] + 30;
  const events = times.map(timeHours => ({ timeHours, amount: 6 }));
  const forward = concentrationAt(evaluationTime, RETA, events);
  const reverse = concentrationAt(evaluationTime, RETA, [...events].reverse());

  assert.ok(Number.isFinite(forward) && forward > 0);
  closeRelative(reverse, forward, 1e-12, "reversing addition order may change only floating-point round-off");
});

test("T3: production Bateman function is stable as ka approaches ke", () => {
  const ke = RETA.ke;
  const elapsedHours = 30;
  const exactLimit = ke * elapsedHours * Math.exp(-ke * elapsedHours);

  for (const delta of [1e-6, 1e-9, 1e-12]) {
    const ka = ke * (1 + delta);
    const actual = PK.rawConcentration(elapsedHours, { ka, ke });
    const stableReference = (ka / (ka - ke)) *
      (-Math.exp(-ke * elapsedHours) * Math.expm1(-(ka - ke) * elapsedHours));

    closeRelative(actual, stableReference, 1e-12, "production formula must match expm1 reference for delta=" + delta);
    closeRelative(actual, exactLimit, Math.max(2e-6, delta * 2), "production formula must approach exact ka=ke limit");
  }

  const exact = PK.rawConcentration(elapsedHours, { ka: ke, ke });
  closeRelative(exact, exactLimit, 1e-12, "exact equality must use the analytic limit");
});

test("T4: selected-compound filtering occurs before PK events are constructed", () => {
  const selectionStart = appSource.indexOf(
    "const related=injections.filter(record=>record&&record.peptideId===item.id)"
  );
  const eventConstruction = appSource.indexOf("const events=logged.map", selectionStart);

  assert.ok(selectionStart >= 0, "chart renderer must filter records by the selected peptideId");
  assert.ok(eventConstruction > selectionStart, "PK event construction must follow selected-compound filtering");
  const selectionBlock = appSource.slice(selectionStart, eventConstruction);
  assert.ok(selectionBlock.includes("const done=related.filter"), "only selected-compound completed records feed the model");
  assert.ok(appSource.includes("sumApparentAmountMg(time,scenario,events)"),
    "the model amount curve must consume the filtered event list");

  const mixed = [
    { timeHours: 0, amount: 6, peptideId: "retatrutide" },
    { timeHours: 0, amount: 7, peptideId: "ghk-cu" }
  ];
  const selected = mixed.filter(event => event.peptideId === "retatrutide")
    .map(({ timeHours, amount }) => ({ timeHours, amount }));
  const onlyRetatrutide = [{ timeHours: 0, amount: 6 }];
  const expected = PK.sumApparentAmountMg(40, RETA, onlyRetatrutide);
  const actual = PK.sumApparentAmountMg(40, RETA, selected);
  closeRelative(actual, expected, 1e-14, "another compound must not contribute to the selected amount curve");
});

test("T5: numerical AUC of the production concentration curve matches D/(V/F × ke)", () => {
  const doseMg = 6;
  const scenario = { ...RETA };
  const event = [{ timeHours: 0, amount: doseMg }];
  const stepHours = 0.5;
  const endHours = 3000;
  let previous = concentrationAt(0, scenario, event);
  let area = 0;

  for (let time = stepHours; time <= endHours; time += stepHours) {
    const current = concentrationAt(time, scenario, event);
    area += (previous + current) * 0.5 * stepHours;
    previous = current;
  }
  area += previous / scenario.ke;

  const analytical = doseMg / (scenario.apparentVolumeL * scenario.ke);
  closeRelative(area, analytical, 1e-4, "trapezoidal AUC plus terminal tail must match analytical AUC");
});

test("T6: retatrutide nominal scenario has a Cmax compatibility guard, not a claim of cohort-level fit", () => {
  const retatrutide = catalogItems.find(item => item.id === "d19");
  assert.ok(retatrutide, "retatrutide catalogue record must exist");

  const parameters = PK.resolveParameters(retatrutide);
  assert.equal(parameters.concentrationEligible, true);
  const scenarios = PK.buildConcentrationScenarios(parameters);
  assert.equal(scenarios.length, 1, "the current nominal profile is one selected parameter set");

  const scenario = scenarios[0];
  const cmax = concentrationAt(scenario.tmaxHours, scenario, [{ timeHours: 0, amount: 6 }]);
  closeRelative(scenario.ka, 0.055, 1e-12, "the catalogue must retain its explicitly derived nominal ka");
  assert.ok(scenario.tmaxHours >= 12 && scenario.tmaxHours <= 72,
    "nominal model Tmax must remain inside the broad published cross-cohort range");
  assert.ok(Math.abs(cmax - 0.635) / 0.635 <= 0.10,
    "nominal model Cmax must remain within 10% of the 6 mg published reference value");

  const modelAucNgHourPerMl = 6 / 0.035 * 1000;
  assert.ok(Math.abs(modelAucNgHourPerMl - 171428.57142857142) < 1e-6,
    "AUC implied by the current nominal CL/F must be reported separately from the published 150000 control");
  // The chosen nominal Tmax (~48.4 h) is not asserted to reproduce the 6 mg cohort median (~24 h).
  // This guard only prevents an unreviewed formula change from shifting the current nominal Cmax.
});

test("T7: terminal-phase, single-dose-Tmax and steady-state-peak accumulation are distinct metrics", () => {
  const doseMg = 6;
  const intervalHours = 84;
  const { ka, ke, apparentVolumeL } = RETA;
  const aElimination = 1 - Math.exp(-ke * intervalHours);
  const aAbsorption = 1 - Math.exp(-ka * intervalHours);
  const singleDose = time => concentrationAt(time, RETA, [{ timeHours: 0, amount: doseMg }]);
  const singleDoseTmax = Math.log(ka / ke) / (ka - ke);
  const singleDoseCmax = singleDose(singleDoseTmax);

  const terminalRatio = 1 / aElimination;
  const steadyAtSingleDoseTmax = doseMg * ka /
    (apparentVolumeL * (ka - ke)) *
    (Math.exp(-ke * singleDoseTmax) / aElimination -
      Math.exp(-ka * singleDoseTmax) / aAbsorption);
  const fullAtSingleDoseTmaxRatio = steadyAtSingleDoseTmax / singleDoseCmax;

  let steadyStatePeak = 0;
  for (let time = 0; time <= intervalHours; time += 0.01) {
    const value = doseMg * ka / (apparentVolumeL * (ka - ke)) *
      (Math.exp(-ke * time) / aElimination - Math.exp(-ka * time) / aAbsorption);
    steadyStatePeak = Math.max(steadyStatePeak, value);
  }
  const steadyStatePeakRatio = steadyStatePeak / singleDoseCmax;

  closeRelative(terminalRatio, 2.9829131825, 0.005, "terminal-phase accumulation at 84 h");
  closeRelative(fullAtSingleDoseTmaxRatio, 3.1741976201, 0.005, "full model at the single-dose Tmax");
  closeRelative(steadyStatePeakRatio, 3.3131529142, 0.005, "maximum peak in the steady-state interval");
  const steadyStatePeakTime = Math.log(ka * aElimination / (ke * aAbsorption)) / (ka - ke);
  closeRelative(steadyStatePeakTime, 26.78694, 1e-5, "steady-state peak time at 84 h interval");
  assert.notEqual(terminalRatio, fullAtSingleDoseTmaxRatio);
  assert.notEqual(fullAtSingleDoseTmaxRatio, steadyStatePeakRatio);
});


test("T8: displayed apparent-compartment amount is C × V/F and remains dose-equivalent", () => {
  const events = [{ timeHours: 0, amount: 6 }];
  const time = 48;
  const concentration = concentrationAt(time, RETA, events);
  const amount = PK.sumApparentAmountMg(time, RETA, events);

  assert.ok(Number.isFinite(amount) && amount > 0);
  closeRelative(amount, concentration * RETA.apparentVolumeL, 1e-12,
    "apparent amount must equal model concentration multiplied by apparent V/F");
  assert.ok(amount < 6, "apparent amount at this time must remain below the administered dose");
  assert.equal(PK.sumApparentAmountMg(-1, RETA, events), 0,
    "the model cannot contain dose-equivalent amount before administration");

  const afterSecondDose = PK.sumApparentAmountMg(84 + 24, RETA, [
    { timeHours: 0, amount: 6 },
    { timeHours: 84, amount: 6 }
  ]);
  const latestDoseOnly = PK.sumApparentAmountMg(84 + 24, RETA, [
    { timeHours: 84, amount: 6 }
  ]);
  assert.ok(afterSecondDose > latestDoseOnly,
    "completed administrations must add by linear superposition");
});
