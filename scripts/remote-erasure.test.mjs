import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/remote-erasure.js', import.meta.url), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox);
const { removeTelegramCloudData } = sandbox.window.PT_REMOTE_ERASURE;

test('removes only keys owned by Peptide Tracker', async () => {
  const keys = ['pt_n', 'pt_c0', 'pt_c1', 'other_feature', 'session'];
  let removed = [];
  const result = await removeTelegramCloudData({
    getKeys(callback) { callback(null, keys); },
    removeItems(items, callback) { removed = Array.from(items); callback(null, true); }
  });
  assert.equal(result.removed, 3);
  assert.deepEqual(removed, ['pt_n', 'pt_c0', 'pt_c1']);
});

test('removes more than one batch of owned keys without exceeding the batch size', async () => {
  const keys = ['pt_n', ...Array.from({ length: 205 }, (_, i) => 'pt_c' + i)];
  const batches = [];
  const result = await removeTelegramCloudData({
    getKeys(callback) { callback(null, keys); },
    removeItems(items, callback) { batches.push(Array.from(items)); callback(null, true); }
  });
  assert.equal(result.removed, 206);
  assert.deepEqual(batches.map(batch => batch.length), [100, 100, 6]);
});

test('falls back to individual removeItem calls when removeItems is unavailable', async () => {
  const removed = [];
  const result = await removeTelegramCloudData({
    getKeys(callback) { callback(null, ['pt_n', 'pt_c0', 'keep']); },
    removeItem(key, callback) { removed.push(key); callback(null, true); }
  });
  assert.equal(result.removed, 2);
  assert.deepEqual(removed, ['pt_n', 'pt_c0']);
});

test('fails closed when the key list or a removal operation fails', async () => {
  await assert.rejects(() => removeTelegramCloudData({
    getKeys(callback) { callback(new Error('unavailable')); }
  }), /unavailable/);

  await assert.rejects(() => removeTelegramCloudData({
    getKeys(callback) { callback(null, ['pt_n']); },
    removeItems(items, callback) { callback(null, false); }
  }), /failed/);
});

test('does not require a removal call when no app-owned keys exist', async () => {
  const result = await removeTelegramCloudData({
    getKeys(callback) { callback(null, ['other_feature']); }
  });
  assert.equal(result.removed, 0);
});
