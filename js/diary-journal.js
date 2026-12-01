(function (root) {
  'use strict';
  function upsert(entries, date, values, entryId, createId) {
    if (!Array.isArray(entries)) throw new TypeError('Diary entries must be an array');
    const hasId = entryId != null && String(entryId) !== '';
    const index = hasId
      ? entries.findIndex(entry => entry && String(entry.id) === String(entryId))
      : entries.findIndex(entry => entry && entry.date === date);
    if (hasId && index < 0) return { ok: false, entries, entry: null, created: false };
    const existing = index >= 0 ? entries[index] : null;
    const base = existing || { id: createId(), date };
    const updated = Object.assign({}, base, values);
    const nextEntries = entries.slice();
    if (index >= 0) nextEntries[index] = updated;
    else nextEntries.push(updated);
    return { ok: true, entries: nextEntries, entry: updated, created: !existing };
  }
  function remove(entries, entryId) {
    if (!Array.isArray(entries) || entryId == null) return Array.isArray(entries) ? entries.slice() : [];
    return entries.filter(entry => !entry || String(entry.id) !== String(entryId));
  }
  root.PT_DIARY_JOURNAL = Object.freeze({ upsert, remove });
})(window);
