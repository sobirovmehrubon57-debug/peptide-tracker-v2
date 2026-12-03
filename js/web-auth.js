/* Telegram-issued one-time handoff for standalone browser sessions. */
(function () {
  'use strict';

  const config = window.PT_RUNTIME_CONFIG || {};
  let apiOrigin = '';
  try {
    const candidate = new URL(typeof config.apiOrigin === 'string' ? config.apiOrigin : '');
    if (candidate.protocol === 'https:' && candidate.origin === candidate.href.replace(/\\/$/, '')) {
      apiOrigin = candidate.origin;
    }
  } catch (_) {}

  async function initializeWebAuth() {
    if (!apiOrigin || typeof fetch !== 'function') return false;

    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const ticket = fragment.get('pt_ticket');
    if (ticket) {
      // Remove the one-time credential before any app analytics or navigation runs.
      window.history.replaceState(null, document.title, window.location.pathname + window.location.search);
      try {
        const response = await fetch(apiOrigin + '/api/v1/web-auth/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket }),
          credentials: 'include',
          cache: 'no-store',
          referrerPolicy: 'no-referrer'
        });
        if (!response.ok) {
          window.PT_WEB_AUTH_ERROR = 'ticket_invalid_or_expired';
          return false;
        }
      } catch (_) {
        window.PT_WEB_AUTH_ERROR = 'connection_failed';
        return false;
      }
    }

    try {
      const response = await fetch(apiOrigin + '/api/v1/web-auth/session', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        referrerPolicy: 'no-referrer'
      });
      if (!response.ok) return false;
      const result = await response.json();
      return result && result.authenticated === true;
    } catch (_) {
      return false;
    }
  }

  window.PT_WEB_SESSION = false;
  window.PT_WEB_AUTH_READY = initializeWebAuth().then(function (authenticated) {
    window.PT_WEB_SESSION = authenticated;
    return authenticated;
  }).catch(function () {
    window.PT_WEB_SESSION = false;
    return false;
  });
})();
