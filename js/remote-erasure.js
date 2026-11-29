(function attachRemoteErasure(root) {
  'use strict';

  const OWNED_KEY = /^(?:pt_n|pt_c\\d+)$/;
  const CHUNK_SIZE = 100;

  function callbackCall(storage, method, args, expectsValue) {
    return new Promise((resolve, reject) => {
      if (!storage || typeof storage[method] !== 'function') {
        reject(new Error('telegram_cloud_' + method + '_unavailable'));
        return;
      }
      try {
        storage[method](...args, (error, value) => {
          if (error) {
            reject(error instanceof Error ? error : new Error(String(error)));
            return;
          }
          if (expectsValue && value === false) {
            reject(new Error('telegram_cloud_' + method + '_failed'));
            return;
          }
          resolve(value);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  async function removeTelegramCloudData(storage) {
    const keys = await callbackCall(storage, 'getKeys', [], true);
    if (!Array.isArray(keys)) throw new Error('telegram_cloud_keys_invalid');

    const owned = Array.from(new Set(keys.filter(key => typeof key === 'string' && OWNED_KEY.test(key))));
    if (!owned.length) return { removed: 0 };

    for (let offset = 0; offset < owned.length; offset += CHUNK_SIZE) {
      const chunk = owned.slice(offset, offset + CHUNK_SIZE);
      if (storage && typeof storage.removeItems === 'function') {
        await callbackCall(storage, 'removeItems', [chunk], true);
      } else {
        for (const key of chunk) {
          await callbackCall(storage, 'removeItem', [key], true);
        }
      }
    }
    return { removed: owned.length };
  }

  root.PT_REMOTE_ERASURE = Object.freeze({ removeTelegramCloudData });
})(window);
