const COLLECTIONS = Object.freeze(["peptides", "injections", "vials", "courses", "templates", "diary"]);

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasUniqueIds(items) {
  if (!Array.isArray(items)) return false;
  const ids = new Set();
  for (const item of items) {
    if (!isPlainObject(item) || typeof item.id !== "string" || !item.id.trim() || ids.has(item.id)) {
      return false;
    }
    ids.add(item.id);
  }
  return true;
}

function isValidCalendarDate(value) {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateSyncPayload(payload) {
  if (!isPlainObject(payload) || payload.v !== 4 || !isPlainObject(payload.settings)) return false;

  for (const key of COLLECTIONS) {
    if (!Array.isArray(payload[key]) || !hasUniqueIds(payload[key])) return false;
  }

  if (!payload.peptides.every(item => typeof item.name === "string" && item.name.trim())) return false;
  if (!payload.courses.every(item => typeof item.name === "string" && item.name.trim())) return false;
  if (!payload.templates.every(item =>
    typeof item.name === "string" && item.name.trim() && Array.isArray(item.items))) return false;
  if (!payload.diary.every(item => isValidCalendarDate(item.date))) return false;

  return true;
}
