# Independent web identity and data continuity plan

Status: discovery / architecture gate. This document does not change runtime behavior or production data.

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
3. Linking requires proof of control of both the existing Telegram account and the new web account in the same deliberate flow. Never link by matching email, display name, or browser-local data.
4. A link operation is idempotent and transactional. A retry must not duplicate records or attach one Telegram identity to two web accounts.
5. Sync must retain optimistic concurrency/revision checks. A stale browser snapshot must never silently replace a newer server snapshot.
6. If local and server data differ and there is no provably safe automatic merge, preserve both snapshots and stop for an explicit conflict-resolution step.
7. Account deletion, unlinking, migration, and production schema changes are separate, explicitly approved operations.
8. All new auth/session secrets are server-side only. Browser storage must not hold long-lived bearer credentials.
9. Staging uses only the staging Worker and staging D1. No staging request or test may fall back to production.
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

### Phase 2 — explicit Telegram-to-web account linking

- Require an authenticated web session and a fresh, valid Telegram proof in one linking flow.
- Bind identities with uniqueness constraints and a transaction.
- Before linking, compare server revision and local snapshot metadata. Do not copy or merge data as a side effect of merely logging in.
- Show the user which Telegram account is being linked and require explicit confirmation.
- Define unlink behavior before enabling linking.

### Phase 3 — one canonical cloud state and bidirectional sync

- Choose the storage/ownership migration only after Phase 0 proves every consumer can safely support it.
- Preserve the original Telegram state and revision as a recoverable source until parity is proven.
- Use an explicit migration marker and idempotent migration job; verify row counts, payload hashes, revisions, and ownership before any cutover.
- Keep conflict handling revision-based; do not use last-write-wins for whole snapshots.
- Support web-only accounts without inventing Telegram chat IDs or accidentally sending Telegram reminders to synthetic identities.

### Phase 4 — standalone PWA experience

- Add a dedicated web sign-in / account screen for non-Telegram users.
- Keep Telegram Mini App behavior intact.
- Verify install flow, standalone display, app icons, manifest, service-worker scope/update behavior, offline messaging, and sync recovery on iOS Safari and Android Chrome.
- Clearly distinguish unsynced local changes from confirmed cloud-saved changes.

### Phase 5 — staged rollout and acceptance

- Test on staging with synthetic accounts and a copy of representative test payloads only.
- Test Telegram-only, web-only, linked account, concurrent edits, offline edits, expired session, logout, duplicate link attempts, conflict recovery, deletion tombstones, reminders, and reinstall/restore.
- Verify staging isolation and CI before proposing production deployment.
- Production migration/deployment remains a separate approval gate.

## Preferred sign-in UX: Telegram-issued one-time browser handoff

The user has an existing Telegram bot and wants the lowest-friction web onboarding, without typing codes, passwords, or email addresses. Prefer a Telegram-assisted handoff over email OTP.

Proposed user journey:
1. In the authenticated private bot chat, the user taps an explicit "Connect web version" / "Open web version" action.
2. The Worker creates a cryptographically random, high-entropy, short-lived, single-use handoff ticket bound to that Telegram user ID. Store only a hash of the ticket, with expiry and consumed state.
3. The bot sends a link to the standalone web origin containing the opaque ticket. Do not put Telegram IDs, bot tokens, D1 identifiers, or signed user data in the URL.
4. The web app exchanges the ticket server-side. The exchange must atomically consume it and create a revocable web session associated with the existing Telegram identity.
5. The browser receives only an opaque Secure, HttpOnly, SameSite session cookie. The raw handoff ticket must be removed from the visible URL immediately after exchange and never sent to analytics, logs, referrers, or third-party assets.
6. Existing Telegram-keyed state remains the source of truth initially. No copy, re-key, merge, or destructive migration occurs during handoff.
7. Subsequent visits use the web session until expiry/revocation. Provide an obvious "Log out" and "Disconnect web session" control.

Security requirements:
- Only issue a ticket from a verified private Telegram chat interaction; validate Telegram webhook authenticity and bind the ticket to the verified sender, not user-supplied IDs.
- Ticket must be high entropy, short-lived (e.g. 2–5 minutes), single-use, stored hashed, rate-limited, and atomically consumed. A replay or expired ticket must fail closed.
- Do not use a permanent token, Telegram initData copied into a URL, or a token that can be exchanged repeatedly.
- Use HTTPS only, strict Origin checks, CSRF protections for cookie-authenticated mutations, session rotation/revocation, and no permissive credentialed CORS.
- Avoid third-party scripts/resources on the handoff page so the ticket cannot leak through referrers or analytics.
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
