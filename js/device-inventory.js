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

  root.PT_DEVICE_INVENTORY = Object.freeze({
    parseNum,
    format,
    validatePen,
    summarizeInventory,
    loadPen,
    savePen,
    clearPen
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.PT_DEVICE_INVENTORY;
  }
})(typeof window !== 'undefined' ? window : globalThis);
