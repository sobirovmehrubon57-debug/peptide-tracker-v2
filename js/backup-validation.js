(function attachBackupValidation(root) {
  'use strict';

  const APP_ID = 'peptide-tracker';
  const LEGACY_BACKUP_VERSION = 4;
  const BACKUP_VERSION = 5;
  const COLLECTIONS = Object.freeze(['peptides', 'injections', 'vials', 'courses', 'templates', 'diary']);

  function isPlainObject(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
      Object.prototype.toString.call(value) === '[object Object]');
  }

  function hasUniqueIds(items) {
    if (!Array.isArray(items)) return false;
    const ids = new Set();
    for (const item of items) {
      if (!isPlainObject(item) || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) {
        return false;
      }
      ids.add(item.id);
    }
    return true;
  }

  function isValidCalendarDate(value) {
    if (typeof value !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
    const parsed = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }

  function validateCollections(payload) {
    if (!isPlainObject(payload)) return { valid: false, errors: ['payload_not_object'] };
    const errors = [];

    for (const key of COLLECTIONS) {
      if (!Array.isArray(payload[key])) errors.push('missing_or_invalid_' + key);
    }
    if (errors.length) return { valid: false, errors };

    for (const key of COLLECTIONS) {
      if (!hasUniqueIds(payload[key])) errors.push('invalid_or_duplicate_ids_' + key);
    }

    if (!payload.peptides.every(item => isPlainObject(item) && typeof item.name === 'string' && item.name.trim())) {
      errors.push('invalid_peptides');
    }
    if (!payload.courses.every(item => isPlainObject(item) && typeof item.name === 'string' && item.name.trim())) {
      errors.push('invalid_courses');
    }
    if (!payload.templates.every(item =>
      isPlainObject(item) && typeof item.name === 'string' && item.name.trim() && Array.isArray(item.items))) {
      errors.push('invalid_templates');
    }
    if (!payload.diary.every(item => isPlainObject(item) && isValidCalendarDate(item.date))) {
      errors.push('invalid_diary_dates');
    }

    return { valid: errors.length === 0, errors };
  }

  function validateManifest(data) {
    const errors = [];
    const manifest = data && data.manifest;
    if (!isPlainObject(manifest)) return ['missing_or_invalid_backup_manifest'];
    if (manifest.schemaVersion !== 1) errors.push('unsupported_backup_manifest_version');
    if (manifest.algorithm !== 'SHA-256') errors.push('unsupported_backup_checksum_algorithm');
    if (typeof manifest.checksum !== 'string' || !/^[a-f0-9]{64}$/i.test(manifest.checksum)) {
      errors.push('invalid_backup_checksum');
    }
    if (!isPlainObject(manifest.counts)) {
      errors.push('invalid_backup_manifest_counts');
    } else {
      for (const key of COLLECTIONS) {
        if (!Array.isArray(data[key]) || manifest.counts[key] !== data[key].length) {
          errors.push('backup_manifest_count_mismatch_' + key);
        }
      }
    }
    return errors;
  }

  function validateBackup(data) {
    if (!isPlainObject(data)) return { valid: false, errors: ['backup_not_object'] };
    const errors = [];

    if (data.app !== APP_ID) errors.push('unsupported_backup_app');
    if (![LEGACY_BACKUP_VERSION, BACKUP_VERSION].includes(data.version)) errors.push('unsupported_backup_version');
    if (typeof data.exportedAt !== 'string' || !Number.isFinite(Date.parse(data.exportedAt))) {
      errors.push('invalid_export_timestamp');
    }
    if (!isPlainObject(data.settings)) errors.push('invalid_settings');

    const collections = validateCollections(data);
    errors.push(...collections.errors);
    if (data.version === BACKUP_VERSION) errors.push(...validateManifest(data));
    return { valid: errors.length === 0, errors };
  }

  function canonicalize(value) {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (isPlainObject(value)) {
      const result = {};
      Object.keys(value).sort().forEach(key => {
        if (value[key] !== undefined) result[key] = canonicalize(value[key]);
      });
      return result;
    }
    return value;
  }

  async function checksumBackup(data, cryptoProvider) {
    const cryptoApi = cryptoProvider || root.crypto ||
      (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
    if (!cryptoApi || !cryptoApi.subtle || typeof TextEncoder !== 'function') {
      throw new Error('backup_checksum_unavailable');
    }
    const payload = Object.assign({}, data);
    delete payload.manifest;
    const bytes = new TextEncoder().encode(JSON.stringify(canonicalize(payload)));
    const digest = await cryptoApi.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function createManifest(data, cryptoProvider) {
    const collections = validateCollections(data);
    if (!collections.valid) throw new Error('backup_payload_invalid');
    const checksum = await checksumBackup(data, cryptoProvider);
    const counts = {};
    COLLECTIONS.forEach(key => { counts[key] = data[key].length; });
    return { schemaVersion: 1, algorithm: 'SHA-256', checksum, counts };
  }

  async function verifyBackupIntegrity(data, cryptoProvider) {
    const validation = validateBackup(data);
    if (!validation.valid) return { valid: false, legacy: false, errors: validation.errors };
    if (data.version === LEGACY_BACKUP_VERSION) {
      return { valid: true, legacy: true, errors: ['legacy_backup_without_checksum'] };
    }
    let actual;
    try {
      actual = await checksumBackup(data, cryptoProvider);
    } catch (error) {
      return { valid: false, legacy: false, errors: [String(error && error.message || error)] };
    }
    if (actual !== data.manifest.checksum.toLowerCase()) {
      return { valid: false, legacy: false, errors: ['backup_checksum_mismatch'] };
    }
    return { valid: true, legacy: false, errors: [] };
  }

  root.PT_BACKUP_VALIDATION = Object.freeze({
    validateBackup,
    validateCollections,
    createManifest,
    verifyBackupIntegrity
  });
})(window);
