/* Install UI and service-worker lifecycle. No user or health data is handled here. */
(function () {
  'use strict';

  const BASE_URL = 'https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/';
  const DISMISSED_KEY = 'pt_pwa_install_dismissed_v1';
  const telegram = window.Telegram && window.Telegram.WebApp;
  const isTelegram = Boolean(telegram && telegram.platform && telegram.platform !== 'unknown');
  const root = document.getElementById('pwaTools');
  if (!root) return;

  const installButton = document.getElementById('pwaInstallButton');
  const iosHelp = document.getElementById('pwaIosHelp');
  const dismissButton = document.getElementById('pwaDismissButton');
  const openBrowserButton = document.getElementById('pwaOpenBrowserButton');
  const updateButton = document.getElementById('pwaUpdateButton');
  let deferredInstallPrompt = null;
  let registration = null;

  function dismissed() {
    try { return window.localStorage.getItem(DISMISSED_KEY) === '1'; } catch { return false; }
  }
  function hideInstall() {
    root.hidden = true;
    try { window.localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* storage may be unavailable */ }
  }
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(window.navigator.userAgent) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  }

  if (isTelegram) {
    root.hidden = false;
    root.classList.add('pwa-telegram');
    if (openBrowserButton) {
      openBrowserButton.hidden = false;
      openBrowserButton.addEventListener('click', function () {
        const url = BASE_URL;
        if (telegram && typeof telegram.openLink === 'function') telegram.openLink(url);
        else window.open(url, '_blank', 'noopener,noreferrer');
      });
    }
  } else {
    if (openBrowserButton) openBrowserButton.hidden = true;
    if (isStandalone() || dismissed()) {
      root.hidden = true;
    } else if (isIOS()) {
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

  if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
    window.addEventListener('load', async function () {
      try {
        registration = await navigator.serviceWorker.register('/peptide-tracker-v2/sw.js', {
          scope: '/peptide-tracker-v2/'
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
            if (registration && registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          });
        }
        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          if (reloading) return;
          reloading = true;
          window.location.reload();
        });
      } catch (error) {
        // PWA support is progressive enhancement; the existing app remains usable.
        console.warn('PWA service worker unavailable', error);
      }
    });
  }
})();
