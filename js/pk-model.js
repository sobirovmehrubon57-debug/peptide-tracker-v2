(function (global) {
'use strict';

const LN2 = Math.log(2);
const finitePositive = value => Number.isFinite(Number(value)) && Number(value) > 0;

function toHours(value, unit) {
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const u = String(unit || '').toLowerCase();
  if (/мин|min/.test(u)) return n / 60;
  if (/сут|дн|day|день/.test(u)) return n * 24;
  if (/ч|час|hour|hrs?|\bh\b/.test(u)) return n;
  return null;
}

function parseTmaxText(text) {
  const value = String(text || '').trim();
  if (!value) return null;
  const unit = '(?:мин(?:ут(?:а|ы)?)?|min(?:ute)?s?|ч(?:ас(?:а|ов)?)?|h(?:rs?|ours?)?|сут(?:ки|ок)?|дн(?:я|ей)?|days?)';
  const num = '([0-9]+(?:[.,][0-9]+)?)';
  const range = new RegExp(num + '\\s*(' + unit + ')?\\s*(?:–|—|-|\\bto\\b|\\bдо\\b)\\s*' + num + '\\s*(' + unit + ')', 'i');
  const match = value.match(range);
  if (match) {
    const sharedUnit = match[4] || match[2];
    const first = toHours(match[1], sharedUnit);
    const second = toHours(match[3], match[4] || sharedUnit);
    if (finitePositive(first) && finitePositive(second)) return [Math.min(first, second), Math.max(first, second)];
  }
  const single = value.match(new RegExp(num + '\\s*(' + unit + ')', 'i'));
  if (single) {
    const hours = toHours(single[1], single[2]);
    if (finitePositive(hours)) return [hours, hours];
  }
  return null;
}

function routeMatches(catalogRoute, studyRoute) {
  const route=String(catalogRoute||'').toLowerCase();
  const study=String(studyRoute||'').toLowerCase();
  if (/subcutaneous|subcut|подкож|\bsc\b/.test(route)) return /subcutaneous|subcut|подкож|\bsc\b/.test(study);
  if (/intravenous|intraven|внутрив|\biv\b/.test(route)) return /intravenous|intraven|внутрив|\biv\b/.test(study);
  if (/intramuscular|intramus|внутримыш|\bim\b/.test(route)) return /intramuscular|intramus|внутримыш|\bim\b/.test(study);
  if (/oral|per os|перораль/.test(route)) return /oral|per os|перораль/.test(study);
  if (/intranasal|nasal|интраназ|назал/.test(route)) return /intranasal|nasal|интраназ|назал/.test(study);
  return false;
}

function normalizeRange(raw, scalar) {
  const values = Array.isArray(raw) && raw.length === 2 ? raw.map(Number) :
    finitePositive(scalar) ? [Number(scalar), Number(scalar)] : null;
  if (!values || !values.every(finitePositive) || values[0] > values[1]) return null;
  return values;
}

function resolveParameters(item) {
  const human = item && item.pkDetails && item.pkDetails.human || {};
  const evidenceOk = item && ['label', 'human_study'].includes(item.pkEvidence) && human.graphEligible === true;
  if (!evidenceOk) return { eligible: false, reason: 'Нет подтверждённого человеческого PK для графика.', human };
  if (human.halfLifeType === 'depot_release') {
    return { eligible: false, reason: 'Высвобождение из депо нельзя моделировать как обычное терминальное выведение.', human, depotRelease: true };
  }
  const rangeFromText = parseTmaxText(human.halfLifeText);
  const explicitRange = normalizeRange(item.halfLifeRangeHours, null);
  const halfLifeHours = explicitRange || (rangeFromText && rangeFromText[0] !== rangeFromText[1]
    ? rangeFromText : normalizeRange(null, item.halfLifeHours));
  if (!halfLifeHours) return { eligible: false, reason: 'Человеческий t½ не установлен в пригодном для модели виде.', human };
  const tmaxHours = normalizeRange(human.tmaxRangeHours, human.tmaxHours) || parseTmaxText(human.tmax);
  const concentrationModel = human.concentrationModel || null;
  const apparentVolumeL = concentrationModel && concentrationModel.volumeBasis === 'V/F'
    ? (Array.isArray(concentrationModel.apparentVolumeL)
      ? normalizeRange(concentrationModel.apparentVolumeL, null)
      : normalizeRange(null, concentrationModel.apparentVolumeL))
    : null;
  const concentrationEligible = !!(tmaxHours && concentrationModel &&
    concentrationModel.type === 'one_compartment_first_order_absorption' && apparentVolumeL);
  return {
    eligible: true,
    reason: '',
    human,
    halfLifeHours,
    tmaxHours,
    halfLifeType: human.halfLifeType || 'terminal',
    absorptionKnown: !!tmaxHours,
    concentrationEligible,
    concentrationReason: concentrationEligible ? '' :
      'Для этой формы/пути нет полного набора человеческих Tmax и apparent V/F для расчёта мг/л.',
    apparentVolumeL,
    volumeBasis: concentrationModel && concentrationModel.volumeBasis || null
  };
}

function absorptionRateForTmax(halfLifeHours, tmaxHours) {
  if (!finitePositive(halfLifeHours) || !finitePositive(tmaxHours)) return null;
  const ke = LN2 / halfLifeHours;
  const tAt = ka => Math.log(ka / ke) / (ka - ke);
  let low = ke * (1 + 1e-10);
  let high = Math.max(ke * 2, 1 / tmaxHours);
  let guard = 0;
  while (tAt(high) > tmaxHours && guard++ < 100) high *= 2;
  if (!Number.isFinite(high) || guard >= 100) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (tAt(mid) > tmaxHours) low = mid;
    else high = mid;
  }
  const ka = (low + high) / 2;
  return Number.isFinite(ka) && ka > ke ? ka : null;
}

function rawConcentration(elapsedHours, scenario) {
  const t = Number(elapsedHours);
  if (!Number.isFinite(t) || t < 0) return 0;
  if (!scenario || !finitePositive(scenario.ke)) return 0;
  if (!finitePositive(scenario.ka)) return Math.exp(-scenario.ke * t);
  const denominator = scenario.ka - scenario.ke;
  if (Math.abs(denominator) < 1e-12) return scenario.ke * t * Math.exp(-scenario.ke * t);
  return (scenario.ka / denominator) * (Math.exp(-scenario.ke * t) - Math.exp(-scenario.ka * t));
}

function buildScenarios(parameters) {
  if (!parameters || !parameters.eligible) return [];
  const halfLives = [...new Set(parameters.halfLifeHours)];
  const tmaxes = parameters.tmaxHours ? [...new Set(parameters.tmaxHours)] : [null];
  const scenarios = [];
  halfLives.forEach(halfLifeHours => {
    tmaxes.forEach(tmaxHours => {
      const ke = LN2 / halfLifeHours;
      const ka = tmaxHours == null ? null : absorptionRateForTmax(halfLifeHours, tmaxHours);
      const effectiveTmax = ka && tmaxHours != null ? tmaxHours : null;
      const rawPeak = effectiveTmax == null ? 1 : rawConcentration(effectiveTmax, { ke, ka });
      scenarios.push({
        halfLifeHours, tmaxHours: effectiveTmax, ke, ka,
        rawPeak: finitePositive(rawPeak) ? rawPeak : 1,
        absorptionKnown: effectiveTmax != null
      });
    });
  });
  return scenarios;
}

function normalizedSingleDose(elapsedHours, scenario) {
  if (!scenario || elapsedHours < 0) return 0;
  return rawConcentration(elapsedHours, scenario) / scenario.rawPeak * 100;
}

function remainingAfterPeakPercent(elapsedHours, halfLifeHours) {
  if (!Number.isFinite(Number(elapsedHours)) || Number(elapsedHours) < 0 || !finitePositive(halfLifeHours)) return null;
  return 100 * Math.pow(0.5, Number(elapsedHours) / Number(halfLifeHours));
}

function sumDoseResponses(elapsedHours, scenario, administrations) {
  const t = Number(elapsedHours);
  if (!Number.isFinite(t) || !Array.isArray(administrations)) return 0;
  return administrations.reduce((sum, dose) => {
    const age = t - Number(dose.timeHours);
    const amount = finitePositive(dose.amount) ? Number(dose.amount) : 0;
    return sum + amount * normalizedSingleDose(age, scenario);
  }, 0);
}

function buildRepeatedAdministrations(intervalHours, count, amount) {
  if (!finitePositive(intervalHours)) return [];
  const n = Math.min(200, Math.max(1, Math.floor(Number(count) || 1)));
  const dose = finitePositive(amount) ? Number(amount) : 1;
  return Array.from({ length: n }, (_, index) => ({ timeHours: -index * Number(intervalHours), amount: dose }));
}

function simulateRepeated(intervalHours, scenario, count) {
  if (!finitePositive(intervalHours) || !scenario) return null;
  const intervals = Math.min(200, Math.max(1, Number(count) || Math.ceil(8 * scenario.halfLifeHours / intervalHours)));
  const doses = buildRepeatedAdministrations(intervalHours, intervals, 1);
  let peak = 0, trough = 0, peakAtHours = 0;
  const samples = 720;
  for (let i = 0; i <= samples; i++) {
    const t = Number(intervalHours) * i / samples;
    const concentration = sumDoseResponses(t, scenario, doses);
    if (concentration > peak) { peak = concentration; peakAtHours = t; }
    if (i === samples) trough = concentration;
  }
  return {
    accumulationPeakRatio: peak / 100,
    peakPercentOfSingleDoseCmax: peak,
    troughPercentOfSingleDoseCmax: trough,
    peakAtHours,
    priorDoses: intervals - 1
  };
}

function buildConcentrationScenarios(parameters) {
  if (!parameters || !parameters.eligible || !parameters.concentrationEligible ||
      !Array.isArray(parameters.apparentVolumeL)) return [];
  const base = buildScenarios(parameters);
  return base.flatMap(scenario => parameters.apparentVolumeL.map(apparentVolumeL => ({
    ...scenario,
    apparentVolumeL,
    concentrationUnit: 'mg/L'
  })));
}

function sumPlasmaConcentrationMgPerL(elapsedHours, scenario, administrations) {
  const t = Number(elapsedHours);
  if (!Number.isFinite(t) || !scenario || !finitePositive(scenario.apparentVolumeL) ||
      !Array.isArray(administrations)) return 0;
  return administrations.reduce((sum, dose) => {
    const age = t - Number(dose.timeHours);
    const amountMg = finitePositive(dose.amount) ? Number(dose.amount) : 0;
    if (age < 0 || amountMg <= 0) return sum;
    return sum + (amountMg / scenario.apparentVolumeL) * rawConcentration(age, scenario);
  }, 0);
}

function formatRange(range, unit, digits) {
  if (!range) return 'не установлено';
  const fmt = value => Number(value).toFixed(digits == null ? 1 : digits).replace(/\.0$/, '');
  return range[0] === range[1] ? fmt(range[0]) + ' ' + unit : fmt(range[0]) + '–' + fmt(range[1]) + ' ' + unit;
}

global.PT_PK_MODEL = Object.freeze({
  parseTmaxText,
  resolveParameters,
  absorptionRateForTmax,
  rawConcentration,
  buildScenarios,
  buildConcentrationScenarios,
  sumPlasmaConcentrationMgPerL,
  routeMatches,
  normalizedSingleDose,
  remainingAfterPeakPercent,
  sumDoseResponses,
  buildRepeatedAdministrations,
  simulateRepeated,
  formatRange
});
})(window);
