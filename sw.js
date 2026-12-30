/* Peptide Tracker PWA-lite service worker.
 * Only explicit static app-shell assets are cacheable. API, health, Worker,
 * cross-origin, non-GET and all unknown requests are network-only.
 */
'use strict';

const CACHE_PREFIX = 'ptr-cache-';
const CACHE_NAME = 'ptr-cache-v1';
const APP_BASE = '/peptide-tracker-v2/';
const APP_SHELL = APP_BASE;
const STATIC_ASSETS = [
  APP_BASE,
  APP_BASE + 'index.html',
  APP_BASE + 'manifest.json',
  APP_BASE + 'css/app.css',
  APP_BASE + 'css/design-system.css',
  APP_BASE + 'css/mobile-native-experience.css',
  APP_BASE + 'js/catalog-data.js',
  APP_BASE + 'js/catalog-education.js',
  APP_BASE + 'js/user-submitted-catalogue.js',
  APP_BASE + 'js/catalog-peptide-structures.js',
  APP_BASE + 'js/catalog-2d.js',
  APP_BASE + 'js/user-reported-time-data.js',
  APP_BASE + 'js/device-inventory.js',
  APP_BASE + 'js/catalog-enhancements.js',
  APP_BASE + 'js/catalog-intelligence.js',
  APP_BASE + 'js/compare.js',
  APP_BASE + 'js/pk-model.js',
  APP_BASE + 'js/journal-timeline.js',
  APP_BASE + 'js/historical-entry.js',
  APP_BASE + 'js/schedule-builder.js',
  APP_BASE + 'js/backup-validation.js',
  APP_BASE + 'js/diary-journal.js',
  APP_BASE + 'js/remote-erasure.js',
  APP_BASE + 'js/sync-diagnostics.js',
  APP_BASE + 'js/local-state-storage.js',
  APP_BASE + 'js/web-auth.js',
  APP_BASE + 'js/app.js',
  APP_BASE + 'js/runtime-config.js',
  APP_BASE + 'js/syringe-app.mjs',
  APP_BASE + 'js/report-pdf-loader.mjs',
  APP_BASE + 'js/report-export.js',
  APP_BASE + 'js/report-pdf.bundle.mjs',
  APP_BASE + 'js/pwa-lite.js',
  APP_BASE + 'icons/icon-192.png',
  APP_BASE + 'icons/icon-512.png',
  APP_BASE + 'icons/apple-touch-icon.png'
];

function isCacheableStaticRequest(request, location) {
  if (!request || request.method !== 'GET' || !location) return false;
  let url;
  try { url = new URL(request.url); } catch { return false; }
  if (url.origin !== location.origin) return false;
  if (!url.pathname.startsWith(APP_BASE)) return false;
  if (url.pathname === APP_BASE + 'api/' || url.pathname.startsWith(APP_BASE + 'api/')) return false;
  if (url.pathname === '/health' || url.pathname.startsWith('/health/')) return false;
  if (url.pathname === APP_BASE + 'health' || url.pathname.startsWith(APP_BASE + 'health/')) return false;
  return STATIC_ASSETS.includes(url.pathname);
}

function isNetworkOnlyRequest(request, location) {
  if (!request || request.method !== 'GET' || !location) return true;
  let url;
  try { url = new URL(request.url); } catch { return true; }
  if (url.origin !== location.origin) return true;
  if (url.pathname === '/health' || url.pathname.startsWith('/health/')) return true;
  if (url.pathname === APP_BASE + 'health' || url.pathname.startsWith(APP_BASE + 'health/')) return true;
  if (url.pathname === APP_BASE + 'api/' || url.pathname.startsWith(APP_BASE + 'api/')) return true;
  return !isCacheableStaticRequest(request, location);
}

const workerScope = typeof self !== 'undefined' ? self : null;
if (workerScope && workerScope.addEventListener) {
  workerScope.addEventListener('install', event => {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(STATIC_ASSETS);
    })());
  });

  workerScope.addEventListener('activate', event => {
    event.waitUntil((async () => {
      const names = await caches.keys();
      await Promise.all(names
        .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .map(name => caches.delete(name)));
      await workerScope.clients.claim();
    })());
  });

  workerScope.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') workerScope.skipWaiting();
  });

  workerScope.addEventListener('fetch', event => {
    const request = event.request;
    if (isNetworkOnlyRequest(request, workerScope.location)) return;
    if (!isCacheableStaticRequest(request, workerScope.location)) return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type !== 'opaque') {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        if (request.mode === 'navigate') {
          const shell = await cache.match(APP_SHELL);
          if (shell) return shell;
        }
        throw error;
      }
    })());
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CACHE_PREFIX, CACHE_NAME, APP_BASE, STATIC_ASSETS, isCacheableStaticRequest, isNetworkOnlyRequest };
}
