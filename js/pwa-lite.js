/* Install UI and service-worker lifecycle. No user or health data is handled here. */
(function () {
  'use strict';

  const APP_BASE_URL = new URL('./', window.location.href);
  const DISMISSED_KEY = 'pt_pwa_install_dismissed_v1';
  const telegram = window.Telegram && window.Telegram.WebApp;
  const isTelegram = Boolean(telegram && telegram.platform && telegram.platform !== 'unknown');
  const root = document.getElementById('pwaTools');
  const runtimeConfig = window.PT_RUNTIME_CONFIG || {};
  const offlineStatus = document.getElementById('pwaOfflineStatus');
  if (!root) return;
  const telegramNote = root.querySelector('.pwa-telegram-note');
  if (telegramNote) telegramNote.textContent = runtimeConfig.webAuthEnabled === true
    ? 'Для полного режима откройте приложение в браузере. Чтобы подключить существующие данные, нажмите «Подключить веб-версию» в боте и откройте полученную ссылку.'
    : 'Для полного режима откройте приложение в браузере. Вне Telegram записи пока сохраняются только на этом устройстве.';

  const installButton = document.getElementById('pwaInstallButton');
  const iosHelp = document.getElementById('pwaIosHelp');
  const dismissButton = document.getElementById('pwaDismissButton');
  const openBrowserButton = document.getElementById('pwaOpenBrowserButton');
  const updateButton = document.getElementById('pwaUpdateButton');
  let deferredInstallPrompt = null;
  let registration = null;
  let updateAccepted = false;

  function dismissed() {
    try { return window.localStorage.getItem(DISMISSED_KEY) === '1'; } catch { return false; }
  }
  function hideInstall() {
    root.hidden = true;
    try { window.localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* storage may be unavailable */ }
  }
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }
  function isIOSSafari() {
    const ua = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    return ios && /Safari/i.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(ua);
  }

  function updateOnlineStatus() {
    if (offlineStatus) offlineStatus.hidden = window.navigator.onLine;
  }
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();

  const browserEntryEnabled = runtimeConfig.environment === 'staging';

  if (isTelegram) {
    if (browserEntryEnabled) {
      root.hidden = false;
      root.classList.add('pwa-telegram');
      if (openBrowserButton) {
        openBrowserButton.hidden = false;
        openBrowserButton.addEventListener('click', function () {
          const handoffUrl = window.location.href;
          if (typeof telegram.openLink === 'function') telegram.openLink(handoffUrl);
          else window.open(handoffUrl, '_blank', 'noopener,noreferrer');
        });
      }
    } else {
      // Production Telegram users stay inside the Mini App; staging keeps the browser handoff for QA.
      root.hidden = true;
      if (openBrowserButton) openBrowserButton.hidden = true;
    }
  } else {
    if (openBrowserButton) openBrowserButton.hidden = true;
    if (isStandalone() || dismissed()) {
      root.hidden = true;
    } else if (isIOSSafari()) {
      root.hidden = false;
      if (iosHelp) iosHelp.hidden = false;
      if (dismissButton) dismissButton.hidden = false;
    }
  }

  if (!isTelegram && !isStandalone() && !dismissed()) {
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredInstallPrompt = event;
      root.hidden = false;
      if (installButton) installButton.hidden = false;
      if (dismissButton) dismissButton.hidden = false;
    });
    window.addEventListener('appinstalled', function () {
      hideInstall();
      deferredInstallPrompt = null;
    });
  }

  if (installButton) {
    installButton.addEventListener('click', async function () {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installButton.hidden = true;
    });
  }
  if (dismissButton) dismissButton.addEventListener('click', hideInstall);

  // The Telegram WebView keeps its existing lifecycle and is not controlled by this PWA worker.
  if (!isTelegram && 'serviceWorker' in navigator && window.location.protocol === 'https:') {
    window.addEventListener('load', async function () {
      try {
        registration = await navigator.serviceWorker.register(new URL('sw.js', APP_BASE_URL).pathname, {
          scope: APP_BASE_URL.pathname
        });
        registration.addEventListener('updatefound', function () {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', function () {
            if (installing.state === 'installed' && navigator.serviceWorker.controller && updateButton) {
              updateButton.hidden = false;
            }
          });
        });
        await registration.update();
        if (registration.waiting && navigator.serviceWorker.controller && updateButton) {
          updateButton.hidden = false;
        }
        if (updateButton) {
          updateButton.addEventListener('click', function () {
            if (!registration || !registration.waiting) return;
            if (!window.confirm('Обновить приложение сейчас? Перед обновлением сохраните введённые данные.')) return;
            updateAccepted = true;
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          });
        }
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          if (updateAccepted) window.location.reload();
        });
      } catch (error) {
        console.warn('PWA service worker unavailable', error);
      }
    });
  }
})();
