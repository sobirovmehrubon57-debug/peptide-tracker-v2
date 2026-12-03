# Independent web identity and data continuity plan

Status: implementation in progress on a feature branch. Runtime changes are staged for review; nothing has been deployed to production.

## Verified current state

- The Worker sync endpoint authenticates with Telegram Web App `initData` using the `tma` Authorization scheme.
- The current `user_state` table is keyed by `telegram_user_id`; the full application snapshot is stored in `payload_json` with a monotonically increasing `revision`, `updated_at`, and a deletion tombstone.
- The snapshot contains the app's collections (peptides, injections, settings, vials, courses, templates, diary).
- The browser stores a local copy in localStorage. Outside Telegram, current code reports local-only mode unless a separate web session is established.
- Reminder delivery and several auxiliary endpoints use Telegram identity directly. These consumers must be included in any identity redesign; changing only `/api/v1/sync` would be incomplete.
- Existing migrations create the Telegram-keyed state table and related analytics/reminder tables. No production migration is part of this discovery work.

## Non-negotiable safety invariants

1. No existing Telegram row is deleted, overwritten, re-keyed, or copied during sign-in or account-link initiation.
2. Telegram authentication remains supported throughout rollout.
3. A browser session can be created only by consuming a fresh one-time ticket issued from the verified private Telegram chat. Never trust a user-supplied Telegram ID, email, display name, or browser-local data.
4. Ticket consumption is atomic and single-use. Replaying a callback or link must not create another session from the same ticket.
5. Sync must retain optimistic concurrency/revision checks. A stale browser snapshot must never silently replace a newer server snapshot.
6. If local and server data differ and there is no provably safe automatic merge, preserve both snapshots and stop for an explicit conflict-resolution step.
7. Account deletion, unlinking, migration, and production schema changes are separate, explicitly approved operations.
8. All new auth/session secrets are server-side only. Browser storage must not hold long-lived bearer credentials.
9. Staging uses only the staging Worker and staging D1. No staging request or test may fall back to production.
10. The web-auth bootstrap is enabled only in staging builds in this phase. Production Pages remains disabled until a production same-origin frontend proxy and a separately approved rollout exist.
10. Rollout is additive and reversible until verified; production deployment and D1 migration require separate approval.

## Implementation sequence

### Phase 0 — finish the data and endpoint inventory

- Enumerate every endpoint and every direct query that assumes `telegram_user_id`.
- Inventory all payload fields and local-storage migration/import/export behavior.
- Map reminder queue, PDF/report delivery, analytics, remote erasure, admin functions, and sync diagnostics to their identity requirements.
- Add tests that prove existing Telegram sync behavior and data shape remain unchanged.

### Phase 1 — Telegram handoff and web session, without data migration

- Issue high-entropy, short-lived, single-use tickets only from verified private-chat callback interactions.
- Exchange the ticket once for an opaque, revocable Secure/HttpOnly/SameSite browser session.
- Use a same-origin frontend Worker proxy for API calls so browser cookie restrictions do not break iOS Safari.
- Validate exact Origin on state-changing requests; rate-limit issuance and reject expired/replayed tickets.
- Keep Telegram initData auth unchanged and preserve the existing Telegram-keyed state row.

### Phase 2 — use the existing Telegram-owned state from the browser

- Resolve the web session to the same Telegram user ID already used by the current D1 row.
- Keep the existing `user_state` primary key and revision checks unchanged.
- Do not copy, merge, or re-key the snapshot during handoff; the existing row is the shared source of truth.
- Keep Telegram-only functions (reminders, admin, Telegram report delivery) explicitly Telegram-aware rather than fabricating Telegram identities for web-only users.

### Phase 3 — complete browser parity safely

- Audit every endpoint and feature that currently assumes Telegram initData.
- Add web-session support only to endpoints that make sense outside Telegram, with explicit Origin/CSRF checks.
- Keep Telegram-only functions behind Telegram authentication and clearly explain any unavailable action in the standalone app.
- Keep conflict handling revision-based; do not use last-write-wins for whole snapshots.

### Phase 4 — standalone PWA experience

- Add a clear connected-session state and logout control; the initial login is performed from the bot with a one-time link, not a form.
- Keep Telegram Mini App behavior intact.
- Verify install flow, standalone display, app icons, manifest, service-worker scope/update behavior, offline messaging, and sync recovery on iOS Safari and Android Chrome.
- Clearly distinguish unsynced local changes from confirmed cloud-saved changes.

### Phase 5 — staged rollout and acceptance

- Test on staging with synthetic accounts and a copy of representative test payloads only.
- Test Telegram-only access, browser handoff, concurrent edits, offline edits, expired/replayed ticket, expired/revoked session, logout, conflict recovery, deletion tombstones, reminders, and reinstall/restore.
- Verify staging isolation and CI before proposing production deployment.
- Production migration/deployment remains a separate approval gate.

## Preferred sign-in UX: Telegram-issued one-time browser handoff

The user has an existing Telegram bot and wants the lowest-friction web onboarding, without typing codes, passwords, or email addresses. Prefer a Telegram-assisted handoff over email OTP.

Proposed user journey:
1. In the authenticated private bot chat, the user taps the explicit "Подключить веб-версию" action.
2. The Worker creates a cryptographically random, high-entropy, short-lived, single-use handoff ticket bound to that Telegram user ID. Store only a hash of the ticket, with expiry and consumed state.
3. The bot sends a link to the standalone web origin with the opaque ticket in the URL fragment (not the query string), so the browser does not send it in the initial HTTP request.
4. The web app exchanges the ticket server-side. The exchange must atomically consume it and create a revocable web session associated with the existing Telegram identity.
5. The browser receives only an opaque Secure, HttpOnly, SameSite session cookie. The raw handoff ticket is removed from the visible URL before app analytics starts.
6. Existing Telegram-keyed state remains the source of truth initially. No copy, re-key, merge, or destructive migration occurs during handoff.
7. Subsequent visits use the web session until expiry/revocation. Provide an obvious "Log out" and "Disconnect web session" control.

Security requirements:
- Only issue a ticket from a verified private Telegram chat interaction; validate Telegram webhook authenticity and bind the ticket to the verified sender, not user-supplied IDs.
- Ticket must be high entropy, short-lived (e.g. 2–5 minutes), single-use, stored hashed, rate-limited, and atomically consumed. A replay or expired ticket must fail closed.
- Do not use a permanent token, Telegram initData copied into a URL, or a token that can be exchanged repeatedly.
- Use HTTPS only, strict Origin checks, CSRF protections for cookie-authenticated mutations, session rotation/revocation, and no permissive credentialed CORS.
- Use a no-referrer policy and never send the fragment to analytics or third-party resources.
- If the user opens the link in a different browser/device, the handoff still works by possession of the one-time private-chat link; warn that anyone who obtains the link before expiry could claim it, so it must be single-use and very short-lived.
- Do not auto-link by email, display name, or browser local data.
- Preserve Telegram auth and all existing data paths until web session support is fully verified.

No email provider is required for this first version. If later adding account recovery independent of Telegram, choose and review a recovery method separately.

## Definition of done

- Existing Telegram users can continue using the bot with unchanged data.
- An existing Telegram user can establish a browser session from the bot without typing a code or password.
- The user can access the same cloud data from Telegram and the standalone web app; first-time access never copies or re-keys the existing row.
- Web sessions can access the existing Telegram-owned state without requiring Telegram initData on subsequent browser visits.
- Sync conflicts never silently discard either side.
- PWA works as a standalone app on supported iOS and Android browsers.
- Staging acceptance tests pass, and production changes are separately reviewed and approved.
