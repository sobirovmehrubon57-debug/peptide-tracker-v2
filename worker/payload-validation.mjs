const COLLECTIONS = Object.freeze(["peptides", "injections", "vials", "courses", "templates", "diary"]);

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    Object.prototype.toString.call(value) === "[object Object]");
}

function hasUniqueIds(items) {
  if (!Array.isArray(items)) return false;
  const ids = new Set();
  for (const item of items) {
    if (!isPlainObject(item) || typeof item.id !== "string" || !item.id.trim() || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

function isValidDate(value) {
  return typeof value === "string" && value !== "" && Number.isFinite(new Date(value).getTime());
}

function isValidCalendarDate(value) {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validPeptides(items) {
  return items.every(item => isPlainObject(item) &&
    typeof item.name === "string" && item.name.trim() !== "" &&
    typeof item.unit === "string" &&
    (item.halfLifeHours == null || (typeof item.halfLifeHours === "number" && Number.isFinite(item.halfLifeHours) && item.halfLifeHours > 0)) &&
    (item.typicalDose == null || (typeof item.typicalDose === "number" && Number.isFinite(item.typicalDose) && item.typicalDose > 0)) &&
    (item.typicalDose == null || typeof item.doseDefault === "boolean" || item.isCustom === false || item.isCustom == null));
}

function validInjections(items) {
  return items.every(item => isPlainObject(item) &&
    typeof item.peptideId === "string" &&
    typeof item.dose === "number" && Number.isFinite(item.dose) && item.dose > 0 &&
    typeof item.unit === "string" &&
    isValidDate(item.datetimeISO) &&
    ["pending", "done", "skipped"].includes(item.status) &&
    (item.consumables == null || (Array.isArray(item.consumables) && item.consumables.every((consumable, index, all) =>
      isPlainObject(consumable) && typeof consumable.stockId === "string" && consumable.stockId !== "" &&
      typeof consumable.quantity === "number" && Number.isFinite(consumable.quantity) && consumable.quantity > 0 &&
      all.findIndex(candidate => isPlainObject(candidate) && candidate.stockId === consumable.stockId) === index))));
}

function validVials(items) {
  return items.every(item => {
    if (!isPlainObject(item)) return false;
    if (item.kind === "supply") {
      return typeof item.name === "string" && item.name.trim() !== "" &&
        typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity >= 0 &&
        typeof item.unit === "string" && item.unit !== "" &&
        (item.lowThreshold == null || (typeof item.lowThreshold === "number" && Number.isFinite(item.lowThreshold) && item.lowThreshold >= 0)) &&
        (item.expiryISO == null || item.expiryISO === "" || isValidDate(item.expiryISO));
    }
    return typeof item.peptideId === "string" &&
      typeof item.mg === "number" && Number.isFinite(item.mg) && item.mg > 0 &&
      (item.remainingMcg == null || (typeof item.remainingMcg === "number" && Number.isFinite(item.remainingMcg) && item.remainingMcg >= 0 && item.remainingMcg <= item.mg * 1000 + 1e-6)) &&
      (item.pen == null || typeof item.pen === "boolean") &&
      (item.penCapacityUnits == null || (typeof item.penCapacityUnits === "number" && Number.isFinite(item.penCapacityUnits) && item.penCapacityUnits > 0)) &&
      (item.maxWindowUnits == null || (typeof item.maxWindowUnits === "number" && Number.isFinite(item.maxWindowUnits) && item.maxWindowUnits > 0 && (item.penCapacityUnits == null || item.maxWindowUnits <= item.penCapacityUnits))) &&
      (item.shelfDays == null || (typeof item.shelfDays === "number" && Number.isFinite(item.shelfDays) && item.shelfDays >= 0)) &&
      (item.openedISO == null || item.openedISO === "" || isValidDate(item.openedISO)) &&
      (item.expiryISO == null || item.expiryISO === "" || isValidDate(item.expiryISO));
  });
}

function validSettings(value) {
  return isPlainObject(value) &&
    typeof value.remindersEnabled === "boolean" &&
    typeof value.reminderMinutesBefore === "number" &&
    Number.isFinite(value.reminderMinutesBefore);
}

export function validateSyncPayload(payload) {
  if (!isPlainObject(payload) || payload.v !== 4 || !validSettings(payload.settings)) return false;

  for (const key of COLLECTIONS) {
    if (!Array.isArray(payload[key]) || !hasUniqueIds(payload[key])) return false;
  }

  return validPeptides(payload.peptides) &&
    validInjections(payload.injections) &&
    validVials(payload.vials) &&
    payload.courses.every(item => isPlainObject(item) && typeof item.name === "string" && item.name.trim() !== "") &&
    payload.templates.every(item => isPlainObject(item) && typeof item.name === "string" && item.name.trim() !== "" && Array.isArray(item.items)) &&
    payload.diary.every(item => isPlainObject(item) && isValidCalendarDate(item.date));
}
