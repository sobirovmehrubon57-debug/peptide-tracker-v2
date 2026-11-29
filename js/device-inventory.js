(function (root) {
  'use strict';

  const STORAGE_KEY = 'pt_pen_label_params_v1';

  // Strict numeric parsing: blank strings and non-numeric text stay invalid.
  function parseNum(value) {
    const raw = String(value == null ? '' : value).trim().replace(',', '.');
    if (raw === '') return NaN;
    const number = Number(raw);
    return Number.isFinite(number) ? number : NaN;
  }

  function format(number, decimals = 2) {
    if (!Number.isFinite(number)) return '—';
    return Number(number).toLocaleString('ru-RU', { maximumFractionDigits: decimals });
  }

  // Validate only the manufacturer-labelled device specifications.
  // These values are not used to derive a medicine dose or clicks.
  function validatePen(pen) {
    if (!pen) return 'Параметры ручки не заданы';
    const values = [pen.totalUnits, pen.cartridgeMl, pen.drugMg, pen.maxSingleUnits];
    if (!values.every(value => Number.isFinite(value) && value > 0)) {
      return 'Все параметры ручки должны быть числами больше 0';
    }
    if (pen.maxSingleUnits > pen.totalUnits) {
      return 'Максимальное значение на окне не может быть больше общей шкалы ручки';
    }
    return null;
  }

  // Inventory summary only: remaining ingredient mass is estimated from
  // the labelled total content and the remaining liquid volume.
  // No dose-per-unit, injection volume, or click conversion is performed.
  function summarizeInventory(pen, remainingMl, syringeCapacityMl) {
    if (!pen) return { ok: false, error: 'Введите данные картриджа по маркировке' };

    const drugMg = parseNum(pen.drugMg);
    const cartridgeMl = parseNum(pen.cartridgeMl);
    const leftMl = parseNum(remainingMl);
    const syringeMl = parseNum(syringeCapacityMl);

    if (!(Number.isFinite(drugMg) && drugMg > 0)) {
      return { ok: false, error: 'Количество вещества по маркировке должно быть больше 0' };
    }
    if (!(Number.isFinite(cartridgeMl) && cartridgeMl > 0)) {
      return { ok: false, error: 'Объём картриджа должен быть больше 0 мл' };
    }
    if (!(Number.isFinite(leftMl) && leftMl >= 0 && leftMl <= cartridgeMl)) {
      return { ok: false, error: 'Остаток должен быть числом от 0 до исходного объёма картриджа' };
    }
    if (!(Number.isFinite(syringeMl) && syringeMl > 0)) {
      return { ok: false, error: 'Вместимость шприца должна быть больше 0 мл' };
    }

    const scaleProvided = pen.totalUnits != null && pen.totalUnits !== '' ||
      pen.maxSingleUnits != null && pen.maxSingleUnits !== '';
    if (scaleProvided) {
      const validationError = validatePen({
        totalUnits: parseNum(pen.totalUnits),
        cartridgeMl,
        drugMg,
        maxSingleUnits: parseNum(pen.maxSingleUnits)
      });
      if (validationError) return { ok: false, error: validationError };
    }

    return {
      ok: true,
      totalDrugMg: drugMg,
      cartridgeMl,
      remainingMl: leftMl,
      remainingDrugMg: drugMg * (leftMl / cartridgeMl),
      syringeCapacityMl: syringeMl,
      totalVolumeFits: cartridgeMl <= syringeMl,
      totalUnits: scaleProvided ? parseNum(pen.totalUnits) : null,
      maxSingleUnits: scaleProvided ? parseNum(pen.maxSingleUnits) : null
    };
  }

  function calculatePenDose(pen, requestedDoseMg, stepUnits, confirmedLabel) {
    if (confirmedLabel !== true) {
      return { ok: false, error: 'Сначала подтвердите маркировку именно этой ручки и картриджа' };
    }

    const totalUnits = parseNum(pen && pen.totalUnits);
    const cartridgeMl = parseNum(pen && pen.cartridgeMl);
    const drugMg = parseNum(pen && pen.drugMg);
    const doseMg = parseNum(requestedDoseMg);
    const step = parseNum(stepUnits);
    const maxRaw = pen && pen.maxSingleUnits;
    const maxSingleUnits = maxRaw == null || String(maxRaw).trim() === ''
      ? null
      : parseNum(maxRaw);

    if (!(Number.isFinite(totalUnits) && totalUnits > 0)) {
      return { ok: false, error: 'Укажите полную шкалу ручки по инструкции производителя' };
    }
    if (!(Number.isFinite(cartridgeMl) && cartridgeMl > 0)) {
      return { ok: false, error: 'Укажите объём картриджа по маркировке' };
    }
    if (!(Number.isFinite(drugMg) && drugMg > 0)) {
      return { ok: false, error: 'Укажите общее количество вещества по маркировке' };
    }
    if (!(Number.isFinite(doseMg) && doseMg > 0)) {
      return { ok: false, error: 'Введите положительную дозу из назначения в мг' };
    }
    if (doseMg > drugMg) {
      return { ok: false, error: 'Указанная доза превышает всё количество вещества в картридже' };
    }
    if (!(Number.isFinite(step) && step > 0)) {
      return { ok: false, error: 'Шаг установки ручки должен быть больше 0' };
    }
    if (maxSingleUnits != null &&
        (!(Number.isFinite(maxSingleUnits) && maxSingleUnits > 0) ||
         maxSingleUnits > totalUnits)) {
      return { ok: false, error: 'Максимум на окне должен соответствовать маркировке и не превышать полную шкалу' };
    }

    const mgPerUnit = drugMg / totalUnits;
    const mlPerUnit = cartridgeMl / totalUnits;
    const doseUnits = doseMg / mgPerUnit;
    const volumeMl = doseUnits * mlPerUnit;
    const stepCount = doseUnits / step;
    const stepAligned = Math.abs(stepCount - Math.round(stepCount)) <=
      Math.max(1e-8, Math.abs(stepCount) * 1e-8);
    const exceedsMax = maxSingleUnits != null &&
      doseUnits > maxSingleUnits + Math.max(1e-8, maxSingleUnits * 1e-8);

    return {
      ok: true,
      requestedDoseMg: doseMg,
      doseUnits,
      volumeMl,
      mgPerUnit,
      stepUnits: step,
      stepAligned,
      maxSingleUnits,
      exceedsMax
    };
  }

  function storageRef(explicitStorage) {
    if (explicitStorage) return explicitStorage;
    try { return root.localStorage; }
    catch (error) { return null; }
  }

  function loadPen(explicitStorage) {
    try {
      const storage = storageRef(explicitStorage);
      if (!storage) return null;
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const pen = JSON.parse(raw);
      return validatePen(pen) ? null : pen;
    } catch (error) {
      return null;
    }
  }

  function savePen(pen, explicitStorage) {
    const validationError = validatePen(pen);
    if (validationError) return { ok: false, error: validationError };
    try {
      const storage = storageRef(explicitStorage);
      if (!storage) throw new Error('Storage unavailable');
      storage.setItem(STORAGE_KEY, JSON.stringify(pen));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: 'Не удалось сохранить параметры: хранилище браузера недоступно' };
    }
  }

  function clearPen(explicitStorage) {
    try {
      const storage = storageRef(explicitStorage);
      if (!storage) return false;
      storage.removeItem(STORAGE_KEY);
      return true;
    } catch (error) {
      return false;
    }
  }


  // Estimate cartridge depletion from completed injections linked to this exact stock ID.
  // The estimate uses labelled mass units only; it never converts pen dial units or volume.
  function forecastPenStock(pen, injectionRecords, nowMs, lookbackDays, extraUseMcg) {
    const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    const windowDays = Number.isFinite(Number(lookbackDays)) && Number(lookbackDays) > 0
      ? Number(lookbackDays) : 30;
    const extraMcg = Number.isFinite(Number(extraUseMcg)) && Number(extraUseMcg) >= 0
      ? Number(extraUseMcg) : 0;
    const totalMcg = parseNum(pen && pen.mg) * 1000;
    const remainingMcg = pen && Number.isFinite(pen.remainingMcg) ? pen.remainingMcg : NaN;
    const stockId = pen && typeof pen.id === 'string' ? pen.id : '';

    if (!pen || pen.pen !== true || !stockId || !Array.isArray(injectionRecords) ||
        !Number.isFinite(now) ||
        !(Number.isFinite(totalMcg) && totalMcg > 0) ||
        !(Number.isFinite(remainingMcg) && remainingMcg >= 0 && remainingMcg <= totalMcg)) {
      return { ok: false, reason: 'invalid_stock', eventCount: 0 };
    }

    const dayMs = 24 * 60 * 60 * 1000;
    const cutoff = now - windowDays * dayMs;
    const usage = [];
    let ignoredUnitCount = 0;

    injectionRecords.forEach(record => {
      if (!record || record.status !== 'done' ||
          String(record.stockId || record.vialId || '') !== stockId ||
          (pen.peptideId && record.peptideId && record.peptideId !== pen.peptideId)) return;
      const timestamp = new Date(record.datetimeISO).getTime();
      if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now) return;

      const dose = parseNum(record.dose);
      if (!(Number.isFinite(dose) && dose > 0)) return;
      const unit = String(record.unit || '').trim().toLowerCase();
      let doseMcg = NaN;
      if (unit === 'мг' || unit === 'mg') doseMcg = dose * 1000;
      else if (unit === 'мкг' || unit === 'µg' || unit === 'ug' || unit === 'mcg') doseMcg = dose;
      else { ignoredUnitCount++; return; }
      if (!(Number.isFinite(doseMcg) && doseMcg > 0)) return;
      usage.push({ timestamp, usedMcg: doseMcg + extraMcg });
    });

    usage.sort((a, b) => a.timestamp - b.timestamp);
    if (!usage.length) return { ok: false, reason: 'no_recent_use', eventCount: 0, ignoredUnitCount };

    const observationDays = (now - Math.max(cutoff, usage[0].timestamp)) / dayMs;
    if (usage.length < 2 || observationDays < 7) {
      return {
        ok: false,
        reason: 'need_more_history',
        eventCount: usage.length,
        observationDays,
        ignoredUnitCount
      };
    }

    // The first event establishes the observation baseline; only later events
    // represent consumption measured during that interval.
    const usedMcg = usage.slice(1).reduce((sum, item) => sum + item.usedMcg, 0);
    const dailyUseMcg = usedMcg / observationDays;
    if (!(dailyUseMcg > 0 && Number.isFinite(dailyUseMcg))) {
      return { ok: false, reason: 'no_recent_use', eventCount: usage.length, ignoredUnitCount };
    }

    const remaining = Math.max(0, remainingMcg);
    const daysLeft = remaining / dailyUseMcg;
    return {
      ok: true,
      remainingMg: remaining / 1000,
      usedMg: usedMcg / 1000,
      dailyUseMg: dailyUseMcg / 1000,
      daysLeft,
      projectedEmptyAt: now + daysLeft * dayMs,
      observationDays,
      eventCount: usage.length,
      lookbackDays: windowDays,
      ignoredUnitCount
    };
  }

  root.PT_DEVICE_INVENTORY = Object.freeze({
    parseNum,
    format,
    validatePen,
    summarizeInventory,
    calculatePenDose,
    forecastPenStock,
    loadPen,
    savePen,
    clearPen
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.PT_DEVICE_INVENTORY;
  }
})(typeof window !== 'undefined' ? window : globalThis);
