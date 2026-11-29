(function (global) {
  'use strict';
  const LN2 = Math.LN2;

  function validHalfLife(value) {
    return Number.isFinite(Number(value)) && Number(value) > 0;
  }

  // First-order absorption model. ka is fitted so the Bateman curve peaks at Tmax.
  function solveAbsorptionRate(halfLifeHours, tmaxHours) {
    if (!validHalfLife(halfLifeHours) || !validHalfLife(tmaxHours)) return null;
    const ke = LN2 / Number(halfLifeHours);
    const target = Number(tmaxHours);
    const maxPossibleTmax = 1 / ke;
    if (target >= maxPossibleTmax) return null;

    let low = ke * (1 + 1e-10);
    let high = Math.max(1, ke * 1000);
    const peakTime = ka => Math.log(ka / ke) / (ka - ke);
    if (peakTime(high) > target) return null;
    for (let i = 0; i < 120; i++) {
      const mid = (low + high) / 2;
      if (peakTime(mid) > target) low = mid;
      else high = mid;
    }
    const result = (low + high) / 2;
    return Number.isFinite(result) && result > ke ? result : null;
  }

  // Returns fraction of a single-dose Cmax. Without Tmax, time zero is the
  // observed/assumed peak and only the terminal elimination phase is shown.
  function singleDoseFraction(elapsedHours, halfLifeHours, tmaxHours) {
    if (!validHalfLife(halfLifeHours) || !Number.isFinite(Number(elapsedHours))) return null;
    const t = Number(elapsedHours);
    if (t < 0) return 0;
    const ke = LN2 / Number(halfLifeHours);
    if (!validHalfLife(tmaxHours)) return Math.exp(-ke * t);

    const peakTime = Number(tmaxHours);
    const ka = solveAbsorptionRate(halfLifeHours, peakTime);
    if (!ka) return null;
    const peak = Math.exp(-ke * peakTime) - Math.exp(-ka * peakTime);
    if (!(peak > 0)) return null;
    const value = (Math.exp(-ke * t) - Math.exp(-ka * t)) / peak;
    return Number.isFinite(value) ? Math.max(0, value) : null;
  }

  function repeatedDoseFraction(elapsedHours, halfLifeHours, tmaxHours, intervalHours, doseCount) {
    if (!validHalfLife(halfLifeHours) || !validHalfLife(intervalHours)) return null;
    const count = Math.max(1, Math.min(20, Math.floor(Number(doseCount) || 1)));
    const t = Number(elapsedHours);
    if (!Number.isFinite(t) || t < 0) return 0;
    let total = 0;
    for (let i = 0; i < count; i++) {
      const sinceDose = t - i * Number(intervalHours);
      if (sinceDose < 0) continue;
      const part = singleDoseFraction(sinceDose, halfLifeHours, tmaxHours);
      if (part == null) return null;
      total += part;
    }
    return total;
  }

  function accumulationSummary(halfLifeHours, intervalHours, doseCount) {
    if (!validHalfLife(halfLifeHours) || !validHalfLife(intervalHours)) return null;
    const count = Math.max(1, Math.min(20, Math.floor(Number(doseCount) || 1)));
    const r = Math.exp(-LN2 * Number(intervalHours) / Number(halfLifeHours));
    const steadyFactor = 1 / (1 - r);
    const finiteFactor = (1 - Math.pow(r, count)) / (1 - r);
    return {
      residualPerInterval: r,
      steadyStateFactor: steadyFactor,
      finiteFactor,
      fractionOfSteadyState: finiteFactor / steadyFactor,
      daysTo90Percent: Math.log(0.1) / (-LN2 / Number(halfLifeHours)) / 24,
      daysTo95Percent: Math.log(0.05) / (-LN2 / Number(halfLifeHours)) / 24
    };
  }

  global.PT_PK_MODEL = Object.freeze({
    solveAbsorptionRate,
    singleDoseFraction,
    repeatedDoseFraction,
    accumulationSummary
  });
})(window);
