import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const source = readFileSync(new URL('../js/backup-validation.js', import.meta.url), 'utf8');
const sandbox = { window: {}, TextEncoder };
vm.runInNewContext(source, sandbox);
const validation = sandbox.window.PT_BACKUP_VALIDATION;

function validBackup() {
  return {
    app: 'peptide-tracker',
    version: 4,
    exportedAt: '2026-11-30T00:00:00.000Z',
    peptides: [{ id: 'p1', name: 'Example' }],
    injections: [{ id: 'i1' }],
    settings: { remindersEnabled: true, reminderMinutesBefore: 15 },
    vials: [{ id: 'v1' }],
    courses: [{ id: 'c1', name: 'Course' }],
    templates: [{ id: 't1', name: 'Template', items: [] }],
    diary: [{ id: 'd1', date: '2026-11-29' }]
  };
}

test('accepts a complete current-format backup', () => {
  assert.equal(validation.validateBackup(validBackup()).valid, true);
});

test('rejects a backup from another application or unsupported version', () => {
  const wrongApp = validBackup();
  wrongApp.app = 'other-app';
  assert.ok(validation.validateBackup(wrongApp).errors.includes('unsupported_backup_app'));

  const wrongVersion = validBackup();
  wrongVersion.version = 3;
  assert.ok(validation.validateBackup(wrongVersion).errors.includes('unsupported_backup_version'));
});

test('rejects partial backups instead of defaulting missing collections to empty arrays', () => {
  for (const field of ['peptides', 'injections', 'vials', 'courses', 'templates', 'diary']) {
    const backup = validBackup();
    delete backup[field];
    assert.equal(validation.validateBackup(backup).valid, false, field);
  }
});

test('rejects duplicate record IDs that would make updates ambiguous', () => {
  const backup = validBackup();
  backup.injections.push({ id: 'i1' });
  assert.ok(validation.validateBackup(backup).errors.includes('invalid_or_duplicate_ids_injections'));
});

test('rejects null or primitive entries without throwing', () => {
  for (const field of ['peptides', 'injections', 'vials', 'courses', 'templates', 'diary']) {
    const backup = validBackup();
    backup[field].push(null);
    assert.equal(validation.validateBackup(backup).valid, false, field);
  }
});

test('rejects malformed course, template and diary records', () => {
  const badCourse = validBackup();
  badCourse.courses[0].name = '';
  assert.ok(validation.validateBackup(badCourse).errors.includes('invalid_courses'));

  const badTemplate = validBackup();
  badTemplate.templates[0].items = null;
  assert.ok(validation.validateBackup(badTemplate).errors.includes('invalid_templates'));

  const badDiary = validBackup();
  badDiary.diary[0].date = '2026-02-31';
  assert.ok(validation.validateBackup(badDiary).errors.includes('invalid_diary_dates'));
});

test('rejects malformed export timestamps and malformed payload objects', () => {
  const invalidDate = validBackup();
  invalidDate.exportedAt = 'not-a-date';
  assert.ok(validation.validateBackup(invalidDate).errors.includes('invalid_export_timestamp'));
  assert.equal(validation.validateBackup([]).valid, false);
});


test('creates and verifies a version 5 SHA-256 manifest', async () => {
  const backup = validBackup();
  backup.version = 5;
  backup.manifest = await validation.createManifest(backup, webcrypto);
  assert.equal(validation.validateBackup(backup).valid, true);
  const result = await validation.verifyBackupIntegrity(backup, webcrypto);
  assert.equal(result.valid, true);
  assert.equal(result.legacy, false);
  assert.deepEqual(Array.from(result.errors), []);
});

test('rejects a modified backup when its checksum no longer matches', async () => {
  const backup = validBackup();
  backup.version = 5;
  backup.manifest = await validation.createManifest(backup, webcrypto);
  backup.injections[0].note = 'changed after export';
  const result = await validation.verifyBackupIntegrity(backup, webcrypto);
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('backup_checksum_mismatch'));
});

test('rejects manifest counts that do not match the stored collections', async () => {
  const backup = validBackup();
  backup.version = 5;
  backup.manifest = await validation.createManifest(backup, webcrypto);
  backup.manifest.counts.injections = 99;
  assert.ok(validation.validateBackup(backup).errors.includes('backup_manifest_count_mismatch_injections'));
});

test('keeps legacy version 4 imports structurally valid but marks them as unchecksummed', async () => {
  const result = await validation.verifyBackupIntegrity(validBackup(), webcrypto);
  assert.equal(result.valid, true);
  assert.equal(result.legacy, true);
  assert.deepEqual(Array.from(result.errors), ['legacy_backup_without_checksum']);
});

test('checksum is independent of object key order', async () => {
  const backup = validBackup();
  backup.version = 5;
  backup.manifest = await validation.createManifest(backup, webcrypto);
  const reordered = JSON.parse(JSON.stringify(backup));
  reordered.settings = { reminderMinutesBefore: 15, remindersEnabled: true };
  const result = await validation.verifyBackupIntegrity(reordered, webcrypto);
  assert.equal(result.valid, true);
});
