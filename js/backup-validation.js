(function attachBackupValidation(root) {
  'use strict';

  const APP_ID = 'peptide-tracker';
  const BACKUP_VERSION = 4;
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
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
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

  function validateBackup(data) {
    if (!isPlainObject(data)) return { valid: false, errors: ['backup_not_object'] };
    const errors = [];

    if (data.app !== APP_ID) errors.push('unsupported_backup_app');
    if (data.version !== BACKUP_VERSION) errors.push('unsupported_backup_version');
    if (typeof data.exportedAt !== 'string' || !Number.isFinite(Date.parse(data.exportedAt))) {
      errors.push('invalid_export_timestamp');
    }
    if (!isPlainObject(data.settings)) errors.push('invalid_settings');

    const collections = validateCollections(data);
    errors.push(...collections.errors);
    return { valid: errors.length === 0, errors };
  }

  root.PT_BACKUP_VALIDATION = Object.freeze({ validateBackup, validateCollections });
})(window);
