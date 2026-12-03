const ENCODER = new TextEncoder();
const HANDOFF_TTL_MS = 3 * 60 * 1000;
const HANDOFF_RATE_WINDOW_MS = 15 * 60 * 1000;
const HANDOFF_MAX_PER_WINDOW = 5;
const WEB_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hashToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", ENCODER.encode(token));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function createWebHandoffTicket(db, telegramUserId, callbackQueryId, nowMs = Date.now()) {
  const userId = String(telegramUserId || "");
  const callbackId = String(callbackQueryId || "");
  if (!db || !/^\d{1,20}$/.test(userId) || !callbackId || callbackId.length > 256) {
    return { ok: false, reason: "invalid_input" };
  }



  const token = randomToken();
  const ticketHash = await hashToken(token);
  try {
    const inserted = await db.prepare(
      "INSERT INTO web_handoff_tickets (ticket_hash, telegram_user_id, callback_query_id, created_at_ms, expires_at_ms) " +
      "SELECT ?1, ?2, ?3, ?4, ?5 WHERE " +
      "(SELECT COUNT(*) FROM web_handoff_tickets WHERE telegram_user_id = ?2 AND created_at_ms >= ?6) < ?7"
    ).bind(ticketHash, userId, callbackId, nowMs, nowMs + HANDOFF_TTL_MS,
      nowMs - HANDOFF_RATE_WINDOW_MS, HANDOFF_MAX_PER_WINDOW).run();
    if (!inserted || !inserted.meta || Number(inserted.meta.changes) !== 1) {
      return { ok: false, reason: "rate_limited" };
    }
  } catch {
    // Telegram may redeliver the same callback update. A duplicate callback ID
    // must not mint another usable ticket.
    return { ok: false, reason: "duplicate_request" };
  }

  await db.prepare("DELETE FROM web_handoff_tickets WHERE expires_at_ms < ?1")
    .bind(nowMs - 24 * 60 * 60 * 1000).run().catch(() => {});
  return { ok: true, token, expiresAt: nowMs + HANDOFF_TTL_MS };
}

export async function exchangeWebHandoffTicket(db, ticket, nowMs = Date.now()) {
  if (!db || typeof ticket !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) return null;
  const ticketHash = await hashToken(ticket);
  const consumed = await db.prepare(
    "UPDATE web_handoff_tickets SET consumed_at_ms = ?1 " +
    "WHERE ticket_hash = ?2 AND consumed_at_ms IS NULL AND expires_at_ms > ?1"
  ).bind(nowMs, ticketHash).run();
  if (!consumed || !consumed.meta || Number(consumed.meta.changes) !== 1) return null;
  const ticketRow = await db.prepare(
    "SELECT telegram_user_id FROM web_handoff_tickets WHERE ticket_hash = ?1 AND consumed_at_ms = ?2"
  ).bind(ticketHash, nowMs).first();
  if (!ticketRow || !/^\\d{1,20}$/.test(String(ticketRow.telegram_user_id || ""))) return null;

  const sessionToken = randomToken();
  const sessionHash = await hashToken(sessionToken);
  const expiresAt = nowMs + WEB_SESSION_TTL_MS;
  await db.prepare(
    "INSERT INTO web_sessions (session_hash, telegram_user_id, created_at_ms, expires_at_ms) VALUES (?1, ?2, ?3, ?4)"
  ).bind(sessionHash, String(ticketRow.telegram_user_id), nowMs, expiresAt).run();

  return {
    sessionToken,
    telegramUserId: String(ticketRow.telegram_user_id),
    expiresAt
  };
}

export async function resolveWebSession(db, sessionToken, nowMs = Date.now()) {
  if (!db || typeof sessionToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) return null;
  const sessionHash = await hashToken(sessionToken);
  const row = await db.prepare(
    "SELECT telegram_user_id, expires_at_ms FROM web_sessions " +
    "WHERE session_hash = ?1 AND revoked_at_ms IS NULL AND expires_at_ms > ?2"
  ).bind(sessionHash, nowMs).first();
  if (!row || !/^\d{1,20}$/.test(String(row.telegram_user_id || ""))) return null;
  return { userId: String(row.telegram_user_id), expiresAt: Number(row.expires_at_ms) };
}

export async function revokeWebSession(db, sessionToken, nowMs = Date.now()) {
  if (!db || typeof sessionToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) return false;
  const sessionHash = await hashToken(sessionToken);
  const result = await db.prepare(
    "UPDATE web_sessions SET revoked_at_ms = ?1 WHERE session_hash = ?2 AND revoked_at_ms IS NULL"
  ).bind(nowMs, sessionHash).run();
  return Boolean(result && result.meta && Number(result.meta.changes) === 1);
}

export const WEB_SESSION_MAX_AGE_SECONDS = Math.floor(WEB_SESSION_TTL_MS / 1000);
