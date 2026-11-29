import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const source=readFileSync(resolve(root,"js/pk-model.js"),"utf8");
const ctx=createContext({window:{}});
runInContext(source,ctx);
const PK=ctx.window.PT_PK_MODEL;

test("terminal half-life leaves 50% after one t½ and 70.7% after three days when t½ is six days",()=>{
  assert.ok(Math.abs(PK.singleDoseFraction(144,144,null)-0.5)<1e-10);
  assert.ok(Math.abs(PK.singleDoseFraction(72,144,null)-Math.SQRT1_2)<1e-10);
});

test("first-order absorption curve peaks at its supplied Tmax",()=>{
  for(const tmax of [12,24,48,72]){
    const value=PK.singleDoseFraction(tmax,144,tmax);
    assert.ok(Math.abs(value-1)<1e-9,"Tmax "+tmax+"h should normalize to 100%");
  }
});

test("retatrutide at day 3 after injection differs from day 3 after peak",()=>{
  const afterDoseEarlyPeak=PK.singleDoseFraction(72,144,12);
  const afterDoseLatePeak=PK.singleDoseFraction(72,144,72);
  const afterPeakThreeDays=PK.singleDoseFraction(72,144,null);
  assert.ok(afterDoseEarlyPeak>0.75 && afterDoseEarlyPeak<0.77);
  assert.ok(afterDoseLatePeak>0.999);
  assert.ok(Math.abs(afterPeakThreeDays-Math.SQRT1_2)<1e-10);
});

test("weekly six-day half-life scenario computes accumulation without claiming a measured Cmax",()=>{
  const result=PK.accumulationSummary(144,168,4);
  assert.ok(result.steadyStateFactor>1.79&&result.steadyStateFactor<1.81);
  assert.ok(result.finiteFactor>1.72&&result.finiteFactor<1.74);
  assert.ok(result.fractionOfSteadyState>0.95&&result.fractionOfSteadyState<0.97);
  assert.ok(result.daysTo90Percent>19&&result.daysTo90Percent<21);
});

test("repeated-dose curve is the sum of individual modelled dose profiles",()=>{
  const single=PK.singleDoseFraction(180,144,12);
  const newDosePeak=PK.singleDoseFraction(12,144,12);
  const repeated=PK.repeatedDoseFraction(180,144,12,168,2);
  assert.ok(repeated>1);
  assert.ok(Math.abs(repeated-(single+newDosePeak))<1e-8);
});

test("invalid half-life or interval inputs do not produce numeric PK estimates",()=>{
  assert.equal(PK.singleDoseFraction(72,null,12),null);
  assert.equal(PK.solveAbsorptionRate(144,0),null);
  assert.equal(PK.accumulationSummary(144,0,4),null);
});
