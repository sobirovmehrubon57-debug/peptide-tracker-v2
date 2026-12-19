(function attachLocalStateStorage(root) {
  'use strict';

  const SNAPSHOT_KEY = 'pt_state_v1';
  const SNAPSHOT_VERSION = 1;
  const LEGACY_KEYS = Object.freeze({
    peptides: 'pt_peptides',
    injections: 'pt_injections',
    settings: 'pt_settings',
    vials: 'pt_vials',
    courses: 'pt_courses',
    templates: 'pt_templates',
    diary: 'pt_diary'
  });
  const FIELD_BY_LEGACY_KEY = Object.freeze(Object.keys(LEGACY_KEYS).reduce((map, field) => {
    map[LEGACY_KEYS[field]] = field;
    return map;
  }, {}));

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }

  function readSnapshot(storage) {
    try {
      const raw = storage.getItem(SNAPSHOT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed) || parsed.version !== SNAPSHOT_VERSION || !isPlainObject(parsed.data)) return null;
      for (const field of Object.keys(LEGACY_KEYS)) {
        if (!Object.prototype.hasOwnProperty.call(parsed.data, field)) return null;
        if (field === 'settings' ? !isPlainObject(parsed.data[field]) : !Array.isArray(parsed.data[field])) return null;
      }
      return parsed.data;
    } catch (error) {
      return null;
    }
  }

  function load(storage, legacyKey, fallback) {
    const field = FIELD_BY_LEGACY_KEY[legacyKey];
    if (field) {
      const snapshot = readSnapshot(storage);
      if (snapshot) return snapshot[field];
    }
    try {
      const value = JSON.parse(storage.getItem(legacyKey));
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function saveSnapshot(storage, data) {
    if (!isPlainObject(data)) return false;
    for (const field of Object.keys(LEGACY_KEYS)) {
      if (!Object.prototype.hasOwnProperty.call(data, field)) return false;
      if (field === 'settings' ? !isPlainObject(data[field]) : !Array.isArray(data[field])) return false;
    }

    let serialized;
    try {
      serialized = JSON.stringify({ version: SNAPSHOT_VERSION, data });
      if (typeof serialized !== 'string') return false;
      // This single key is the commit point. If it fails, the previous snapshot and
      // all legacy keys remain untouched and no cloud sync should be started.
      storage.setItem(SNAPSHOT_KEY, serialized);
    } catch (error) {
      return false;
    }

    // Keep old keys as best-effort mirrors for older app builds and external tools.
    for (const field of Object.keys(LEGACY_KEYS)) {
      try { storage.setItem(LEGACY_KEYS[field], JSON.stringify(data[field])); }
      catch (error) { /* the committed snapshot remains authoritative */ }
    }
    return true;
  }

  function hasStoredData(storage) {
    try {
      if (storage.getItem(SNAPSHOT_KEY) !== null) return true;
      return Object.values(LEGACY_KEYS).some(key => storage.getItem(key) !== null);
    } catch (error) {
      return false;
    }
  }

  root.PT_LOCAL_STATE_STORAGE = Object.freeze({
    SNAPSHOT_KEY,
    load,
    saveSnapshot,
    hasStoredData,
    readSnapshot
  });
})(typeof window !== 'undefined' ? window : globalThis);
