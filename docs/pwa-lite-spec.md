# PWA-lite — Peptide Tracker

## Goal
Make the static application installable on iOS and Android, launch without browser chrome where supported, and provide a safe offline app shell. This is a presentation/runtime enhancement only: Telegram authentication, user data, synchronization, Worker and D1 remain unchanged.

## Branch and delivery
- Work on `feat/pwa-lite`, created from the current `main`.
- Deliver one pull request targeting `main`.
- Never commit directly to `main`; merge only after the pull-request CI succeeds.
- Keep the implementation limited to the static application. Do not change Worker, D1, migrations, secrets, or sync contracts.

## Requirements

### 1. Web app manifest
Add a valid `manifest.json` with:
- `name`: `Peptide Tracker`
- `short_name`: `Peptide Tracker`
- `display`: `standalone`
- `start_url` and `scope`: exactly `/peptide-tracker-v2/`
- theme/background colors consistent with the existing dark UI
- PNG icons at 192×192 and 512×512, with correct `sizes`, `type`, and `purpose` metadata.

### 2. Icons and document metadata
- Provide 192×192 and 512×512 app icons and a 180×180 `apple-touch-icon`.
- Add `rel="manifest"`, `apple-mobile-web-app-capable`, and `theme-color` metadata to `index.html`.
- All application-owned asset URLs must use the `/peptide-tracker-v2/` prefix or safe relative URLs that resolve within that scope.

### 3. Service worker and cache policy
Add a root-level `sw.js` and versioned cache name (`ptr-cache-vN`).
- Cache only an explicit allowlist of same-origin static app-shell assets: HTML, CSS, JavaScript modules, fonts, and icons required to render the shell.
- Never cache or intercept API/Worker traffic: requests under `/api/`, `/health`, requests to the configured Worker origin, any other origin, and non-GET requests must go directly to the network.
- Never cache responses containing user-specific or health data. Do not use runtime caching for arbitrary navigations or fetch responses.
- On activation, remove only obsolete caches owned by this app (the `ptr-cache-` namespace), preserving unrelated origin caches.
- Check for a service-worker update when the app starts. Update behavior must not cause reload loops or discard unsaved user input.
- If an allowlisted asset is not cached, use the network. A network failure may fall back only to a known cached app-shell document/asset.
- Offline mode is read-only with respect to server synchronization: show a clear offline/unavailable status and never imply that a change has been saved to the server. Do not add a background write queue.

### 4. Install prompt
- The install prompt must not appear inside Telegram. Detect Telegram using `Telegram.WebApp.platform !== "unknown"` when the Telegram WebApp object is available; fail closed (hide the prompt) when the environment cannot be reliably classified.
- Android/Chromium: expose an install button only after `beforeinstallprompt`; call the captured prompt from the button gesture and handle the result.
- iPhone/iPad Safari: show a concise three-step instruction: Share → Add to Home Screen → Add. Do not pretend Safari has a programmatic install prompt.
- The user can dismiss the prompt. Persist dismissal locally and do not show it again on subsequent visits.
- Do not interfere with the existing Telegram Mini App install/open behavior.

### 5. Open in browser
Add an “Open in browser” action for Telegram Mini App users. It must open the canonical GitHub Pages app URL in the system browser where supported, without changing authentication or implying that Telegram login is available outside Telegram. Hide the action outside Telegram.

## Explicit exclusions
- No push notifications, subscriptions, background sync, or notification permissions.
- No login or account creation outside Telegram.
- No Worker, D1, database schema, migration, or synchronization changes.
- No native wrappers.
- No caching of user records, journal entries, diary data, API responses, or health information.

## Tests
Add focused automated tests for:
1. Manifest required fields, exact `start_url`/`scope`, and icon file existence/dimensions.
2. Service-worker network-only behavior for `/api/`, `/health`, cross-origin/Worker-origin requests, and non-GET requests, using a stubbed fetch/cache environment.
3. Removal of obsolete `ptr-cache-vN` caches while preserving unrelated caches.
4. Install prompt visibility: hidden in Telegram (platform other than `unknown`) and shown only in supported ordinary browsers.
5. Existing regression suite remains green (currently 277 tests; verify the current actual test count rather than hard-coding it).

## Acceptance criteria
- Pull-request CI is green, including the repository's three-browser checks.
- Manual verification on iPhone Safari: Add to Home Screen, standalone launch, app shell opens offline.
- Manual verification on Android Chrome: install prompt and standalone launch.
- Verify API/Worker requests are not served from cache and personal data never enters the service-worker cache.
- Verify a new service-worker version activates cleanly and old app-owned caches are removed.
- Verify install UI never appears inside Telegram.

## Implementation order
PWA-lite starts after the P1 work is complete. If P1 is blocked, this work may proceed in parallel because it must not touch data, Worker, D1, or synchronization.
