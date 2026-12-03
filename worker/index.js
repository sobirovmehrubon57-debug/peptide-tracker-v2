import { createWebHandoffTicket, exchangeWebHandoffTicket, resolveWebSession, revokeWebSession, WEB_SESSION_MAX_AGE_SECONDS } from "./web-auth.mjs";

const TEXT_ENCODER = new TextEncoder();
const MAX_BODY_BYTES = 512 * 1024;
const MAX_REPORT_BYTES = 10 * 1024 * 1024;
const DEFAULT_INIT_DATA_MAX_AGE_SECONDS = 24 * 60 * 60;

function jsonResponse(body, status, origin, allowedOrigin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });

  if (origin && origin === allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", allowedOrigin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Vary", "Origin");
  }

  return new Response(JSON.stringify(body), { status, headers });
}

function parseHash(value) {
  if (!/^[a-f0-9]{64}$/i.test(value || "")) return null;
  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export async function verifyTelegramInitData(
  initData,
  botToken,
  nowSeconds = Math.floor(Date.now() / 1000),
  maxAgeSeconds = DEFAULT_INIT_DATA_MAX_AGE_SECONDS
) {
  if (typeof initData !== "string" || !initData || initData.length > 8192) return null;
  if (typeof botToken !== "string" || !botToken) return null;

  try {
    const params = new URLSearchParams(initData);
    const entries = [...params.entries()];
    if (entries.length === 0) return null;

    const keys = new Set();
    for (const [key] of entries) {
      if (keys.has(key)) return null;
      keys.add(key);
    }

    const hash = params.get("hash");
    const suppliedHash = parseHash(hash);
    const authDate = Number(params.get("auth_date"));
    if (!suppliedHash || !Number.isSafeInteger(authDate)) return null;
    if (authDate > nowSeconds + 60 || nowSeconds - authDate > maxAgeSeconds) return null;

    const userRaw = params.get("user");
    if (!userRaw) return null;
    const user = JSON.parse(userRaw);
    if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) return null;

    // Telegram's bot-token validation uses all received fields except "hash".
    const dataCheckString = entries
      .filter(([key]) => key !== "hash")
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([key, value]) => key + "=" + value)
      .join("\n");

    const tokenKey = await crypto.subtle.importKey(
      "raw",
      TEXT_ENCODER.encode("WebAppData"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const secretKey = await crypto.subtle.sign("HMAC", tokenKey, TEXT_ENCODER.encode(botToken));
    const validationKey = await crypto.subtle.importKey(
      "raw",
      secretKey,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      validationKey,
      suppliedHash,
      TEXT_ENCODER.encode(dataCheckString)
    );
    return valid ? { userId: String(user.id) } : null;
  } catch {
    return null;
  }
}

function validPayload(payload) {
  return Boolean(
    payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    payload.v === 4 &&
    Array.isArray(payload.peptides) &&
    Array.isArray(payload.injections) &&
    payload.settings &&
    typeof payload.settings === "object" &&
    !Array.isArray(payload.settings) &&
    Array.isArray(payload.vials) &&
    Array.isArray(payload.courses) &&
    Array.isArray(payload.templates) &&
    Array.isArray(payload.diary)
  );
}

function currentRevision(row) {
  return row ? Number(row.revision) || 0 : 0;
}

const MAX_REMINDERS_PER_TICK = 10;
const REMINDER_LEASE_MS = 2 * 60 * 1000;
const REMINDER_MAX_ATTEMPTS = 5;

export function formatReminderMessage(injection) {
  const name = typeof injection.peptideName === "string" && injection.peptideName.trim()
    ? injection.peptideName.trim()
    : "Запланированная запись";
  const dose = Number(injection.dose);
  const doseText = Number.isFinite(dose) && dose > 0
    ? String(dose) + " " + String(injection.unit || "")
    : "доза не указана";
  const rawDate = String(injection.datetimeISO || "");
  const dateText = rawDate.length >= 16
    ? rawDate.slice(8, 10) + "." + rawDate.slice(5, 7) + "." + rawDate.slice(0, 4) + " в " + rawDate.slice(11, 16)
    : "в запланированное время";
  return "⏰ Напоминание Peptide Tracker\n\nПора выполнить запланированную запись:\n" +
    name + "\nДоза: " + doseText + "\nВремя: " + dateText;
}

export function reminderQueueSyncStatements(db, userId, nowMs, acceptedRevision, acceptedPayloadJson) {
  const upsert = db.prepare(
    "INSERT INTO reminder_queue (telegram_user_id, injection_id, scheduled_at_ms, notify_at_ms, status, attempts, updated_at_ms) " +
    "SELECT state.telegram_user_id, json_extract(item.value, '$.id'), CAST(json_extract(item.value, '$.datetimeEpochMs') AS INTEGER), " +
    "CAST(json_extract(item.value, '$.datetimeEpochMs') AS INTEGER) - " +
    "(MAX(0, MIN(120, COALESCE(CAST(json_extract(state.payload_json, '$.settings.reminderMinutesBefore') AS INTEGER), 0))) * 60000), " +
    "'pending', 0, ?2 " +
    "FROM user_state AS state, json_each(state.payload_json, '$.injections') AS item " +
    "WHERE state.telegram_user_id = ?1 AND state.deleted_at IS NULL " +
    "AND state.revision = ?3 AND state.payload_json = ?4 " +
    "AND COALESCE(json_extract(state.payload_json, '$.settings.remindersEnabled'), 1) != 0 " +
    "AND json_extract(item.value, '$.status') = 'pending' " +
    "AND json_extract(item.value, '$.id') IS NOT NULL " +
    "AND json_type(item.value, '$.datetimeEpochMs') IN ('integer','real') " +
    "AND CAST(json_extract(item.value, '$.datetimeEpochMs') AS INTEGER) >= ?2 - 604800000 " +
    "AND NOT EXISTS (SELECT 1 FROM json_each(state.payload_json, '$.courses') AS course " +
    "WHERE json_extract(course.value, '$.id') = json_extract(item.value, '$.courseId') " +
    "AND json_extract(course.value, '$.paused') = 1) " +
    "ON CONFLICT(telegram_user_id, injection_id) DO UPDATE SET " +
    "scheduled_at_ms = excluded.scheduled_at_ms, notify_at_ms = excluded.notify_at_ms, " +
    "status = CASE WHEN reminder_queue.scheduled_at_ms != excluded.scheduled_at_ms THEN 'pending' ELSE reminder_queue.status END, " +
    "attempts = CASE WHEN reminder_queue.scheduled_at_ms != excluded.scheduled_at_ms THEN 0 ELSE reminder_queue.attempts END, " +
    "lease_until_ms = CASE WHEN reminder_queue.scheduled_at_ms != excluded.scheduled_at_ms THEN NULL ELSE reminder_queue.lease_until_ms END, " +
    "last_error = CASE WHEN reminder_queue.scheduled_at_ms != excluded.scheduled_at_ms THEN NULL ELSE reminder_queue.last_error END, " +
    "updated_at_ms = excluded.updated_at_ms " +
    "WHERE reminder_queue.scheduled_at_ms != excluded.scheduled_at_ms OR reminder_queue.notify_at_ms != excluded.notify_at_ms"
  ).bind(userId, nowMs, acceptedRevision, acceptedPayloadJson);

  const prune = db.prepare(
    "DELETE FROM reminder_queue WHERE telegram_user_id = ?1 AND EXISTS (" +
    "SELECT 1 FROM user_state AS accepted WHERE accepted.telegram_user_id = ?1 " +
    "AND accepted.revision = ?3 AND accepted.payload_json = ?4 AND accepted.deleted_at IS NULL) " +
    "AND NOT EXISTS (" +
    "SELECT 1 FROM user_state AS state, json_each(state.payload_json, '$.injections') AS item " +
    "WHERE state.telegram_user_id = ?1 AND state.deleted_at IS NULL " +
    "AND state.revision = ?3 AND state.payload_json = ?4 " +
    "AND COALESCE(json_extract(state.payload_json, '$.settings.remindersEnabled'), 1) != 0 " +
    "AND json_extract(item.value, '$.id') = reminder_queue.injection_id " +
    "AND json_extract(item.value, '$.status') = 'pending' " +
    "AND CAST(json_extract(item.value, '$.datetimeEpochMs') AS INTEGER) = reminder_queue.scheduled_at_ms " +
    "AND CAST(json_extract(item.value, '$.datetimeEpochMs') AS INTEGER) >= ?2 - 604800000 " +
    "AND NOT EXISTS (SELECT 1 FROM json_each(state.payload_json, '$.courses') AS course " +
    "WHERE json_extract(course.value, '$.id') = json_extract(item.value, '$.courseId') " +
    "AND json_extract(course.value, '$.paused') = 1))"
  ).bind(userId, nowMs, acceptedRevision, acceptedPayloadJson);
  return [upsert, prune];
}

export function webEntryEnabled(env) {
  return env && (env.WEB_APP_ENTRY_ENABLED === true || env.WEB_APP_ENTRY_ENABLED === "true");
}

export function buildTelegramStartKeyboard(env, chatType, appUrl) {
  const keyboard = [];
  if (webEntryEnabled(env)) {
    keyboard.push([{ text: "Открыть Peptide Tracker", web_app: { url: appUrl } }]);
    if (chatType === "private") {
      keyboard.push([{ text: "🌐 Подключить веб-версию", callback_data: "connect_web" }]);
    }
  }
  keyboard.push([{ text: "📢 Наш канал", url: "https://t.me/+HZvVvDs5bfs2NTky" }]);
  return keyboard;
}

export function buildReminderReplyMarkup(env, appUrl) {
  if (!webEntryEnabled(env)) return null;
  return {
    inline_keyboard: [[
      { text: "Открыть Peptide Tracker", web_app: { url: appUrl } }
    ]]
  };
}

export async function sendDueReminders(env, nowMs = Date.now()) {
  if (!env.DB || !env.TELEGRAM_BOT_TOKEN) {
    console.error("Reminder worker is not configured");
    return { sent: 0, failed: 0, skipped: 0 };
  }

  const due = await env.DB.prepare(
    "SELECT queue.telegram_user_id, queue.injection_id, queue.scheduled_at_ms, queue.attempts, item.value AS injection_json " +
    "FROM reminder_queue AS queue INNER JOIN user_state AS state " +
    "ON state.telegram_user_id = queue.telegram_user_id " +
    "JOIN json_each(state.payload_json, '$.injections') AS item " +
    "WHERE state.deleted_at IS NULL AND queue.notify_at_ms <= ?1 " +
    "AND COALESCE(json_extract(state.payload_json, '$.settings.remindersEnabled'), 1) != 0 " +
    "AND json_extract(item.value, '$.id') = queue.injection_id " +
    "AND json_extract(item.value, '$.status') = 'pending' " +
    "AND CAST(json_extract(item.value, '$.datetimeEpochMs') AS INTEGER) = queue.scheduled_at_ms " +
    "AND NOT EXISTS (SELECT 1 FROM json_each(state.payload_json, '$.courses') AS course " +
    "WHERE json_extract(course.value, '$.id') = json_extract(item.value, '$.courseId') " +
    "AND json_extract(course.value, '$.paused') = 1) " +
    "AND (queue.status = 'pending' OR (queue.status = 'sending' AND queue.lease_until_ms <= ?1)) " +
    "AND queue.attempts < ?2 ORDER BY queue.notify_at_ms ASC LIMIT ?3"
  ).bind(nowMs, REMINDER_MAX_ATTEMPTS, MAX_REMINDERS_PER_TICK).all();

  let sent = 0, failed = 0, skipped = 0;
  const rows = due && Array.isArray(due.results) ? due.results : [];
  for (const row of rows) {
    const claim = await env.DB.prepare(
      "UPDATE reminder_queue SET status = 'sending', lease_until_ms = ?1, attempts = attempts + 1, updated_at_ms = ?2 " +
      "WHERE telegram_user_id = ?3 AND injection_id = ?4 " +
      "AND (status = 'pending' OR (status = 'sending' AND lease_until_ms <= ?2)) AND attempts < ?5"
    ).bind(nowMs + REMINDER_LEASE_MS, nowMs, row.telegram_user_id, row.injection_id, REMINDER_MAX_ATTEMPTS).run();
    if (!claim || !claim.meta || Number(claim.meta.changes) !== 1) continue;

    let injection = null;
    try {
      injection = JSON.parse(row.injection_json);
    } catch {
      injection = null;
    }
    const stillPending = injection && injection.status === "pending" &&
      Number(injection.datetimeEpochMs) === Number(row.scheduled_at_ms);
    if (!stillPending) {
      await env.DB.prepare(
        "DELETE FROM reminder_queue WHERE telegram_user_id = ?1 AND injection_id = ?2"
      ).bind(row.telegram_user_id, row.injection_id).run();
      skipped += 1;
      continue;
    }

    const appUrl = env.MINI_APP_URL || "https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/";
    let response, result;
    try {
      response = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: row.telegram_user_id,
          text: formatReminderMessage(injection),
          ...(buildReminderReplyMarkup(env, appUrl)
            ? { reply_markup: buildReminderReplyMarkup(env, appUrl) }
            : {})
        })
      });
      result = await response.json().catch(() => null);
    } catch {
      const retryAt = nowMs + Math.min(60 * 60 * 1000, 2 ** Math.max(1, Number(row.attempts) + 1) * 60 * 1000);
      await env.DB.prepare(
        "UPDATE reminder_queue SET status = CASE WHEN attempts >= ?1 THEN 'failed' ELSE 'pending' END, " +
        "notify_at_ms = ?2, lease_until_ms = NULL, last_error = 'telegram_network_error', updated_at_ms = ?3 " +
        "WHERE telegram_user_id = ?4 AND injection_id = ?5 AND status = 'sending'"
      ).bind(REMINDER_MAX_ATTEMPTS, retryAt, nowMs, row.telegram_user_id, row.injection_id).run();
      failed += 1;
      continue;
    }

    if (response.ok && result && result.ok === true) {
      await env.DB.prepare(
        "UPDATE reminder_queue SET status = 'sent', sent_at_ms = ?1, lease_until_ms = NULL, last_error = NULL, updated_at_ms = ?1 " +
        "WHERE telegram_user_id = ?2 AND injection_id = ?3 AND status = 'sending'"
      ).bind(nowMs, row.telegram_user_id, row.injection_id).run();
      sent += 1;
      continue;
    }

    const retryAfter = result && result.parameters && Number(result.parameters.retry_after);
    const retryable = response.status === 429 || response.status >= 500;
    const retryAt = retryAfter > 0
      ? nowMs + retryAfter * 1000
      : nowMs + Math.min(60 * 60 * 1000, 2 ** Math.max(1, Number(row.attempts) + 1) * 60 * 1000);
    const errorCode = result && result.error_code ? "telegram_" + result.error_code : "telegram_http_" + response.status;
    await env.DB.prepare(
      "UPDATE reminder_queue SET status = CASE WHEN ?1 = 1 AND attempts < ?2 THEN 'pending' ELSE 'failed' END, " +
      "notify_at_ms = ?3, lease_until_ms = NULL, last_error = ?4, updated_at_ms = ?5 " +
      "WHERE telegram_user_id = ?6 AND injection_id = ?7 AND status = 'sending'"
    ).bind(retryable ? 1 : 0, REMINDER_MAX_ATTEMPTS, retryAt, errorCode, nowMs,
      row.telegram_user_id, row.injection_id).run();
    failed += 1;
  }
  return { sent, failed, skipped };
}


const WEB_SESSION_COOKIE = "pt_web_session";
function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator >= 0 && part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return "";
}
function webSessionCookie(token, maxAge = WEB_SESSION_MAX_AGE_SECONDS) {
  return WEB_SESSION_COOKIE + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + maxAge;
}
function clearedWebSessionCookie() {
  return WEB_SESSION_COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
}
async function authenticatedWebUser(request, env) {
  return env.DB ? resolveWebSession(env.DB, readCookie(request, WEB_SESSION_COOKIE)) : null;
}
function requireExactWebOrigin(request, allowedOrigin) {
  return Boolean(allowedOrigin && request.headers.get("Origin") === allowedOrigin);
}
async function handleWebAuthExchange(request, env, origin, allowedOrigin) {
  if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  if (!requireExactWebOrigin(request, allowedOrigin)) return jsonResponse({ error: "origin_not_allowed" }, 403, origin, allowedOrigin);
  if (!env.DB) return jsonResponse({ error: "database_binding_missing" }, 503, origin, allowedOrigin);
  if (String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase() !== "application/json")
    return jsonResponse({ error: "application_json_required" }, 415, origin, allowedOrigin);
  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > 1024) return jsonResponse({ error: "payload_too_large" }, 413, origin, allowedOrigin);
  const rawBody = await request.text();
  if (TEXT_ENCODER.encode(rawBody).byteLength > 1024) return jsonResponse({ error: "payload_too_large" }, 413, origin, allowedOrigin);
  let input;
  try { input = JSON.parse(rawBody); } catch { return jsonResponse({ error: "invalid_json" }, 400, origin, allowedOrigin); }
  const session = await exchangeWebHandoffTicket(env.DB, input && input.ticket);
  if (!session) return jsonResponse({ error: "handoff_invalid_expired_or_used" }, 401, origin, allowedOrigin);
  const response = jsonResponse({ ok: true, expiresAt: session.expiresAt }, 200, origin, allowedOrigin);
  response.headers.append("Set-Cookie", webSessionCookie(session.sessionToken));
  return response;
}
async function handleWebAuthSession(request, env, origin, allowedOrigin) {
  if (request.method !== "GET") return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  const identity = await authenticatedWebUser(request, env);
  return jsonResponse(identity ? { authenticated: true } : { authenticated: false }, 200, origin, allowedOrigin);
}
async function handleWebAuthLogout(request, env, origin, allowedOrigin) {
  if (request.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  if (!requireExactWebOrigin(request, allowedOrigin)) return jsonResponse({ error: "origin_not_allowed" }, 403, origin, allowedOrigin);
  if (env.DB) await revokeWebSession(env.DB, readCookie(request, WEB_SESSION_COOKIE));
  const response = jsonResponse({ ok: true }, 200, origin, allowedOrigin);
  response.headers.append("Set-Cookie", clearedWebSessionCookie());
  return response;
}

async function handleSync(request, env, origin, allowedOrigin) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^tma (.+)$/);
  const maxAge = Number(env.INIT_DATA_MAX_AGE_SECONDS) || DEFAULT_INIT_DATA_MAX_AGE_SECONDS;
  const identity = match
    ? await verifyTelegramInitData(match[1], env.TELEGRAM_BOT_TOKEN, undefined, maxAge)
    : await authenticatedWebUser(request, env);
  if (!identity) return jsonResponse({ error: match ? "invalid_or_expired_telegram_init_data" : "telegram_auth_required" }, 401, origin, allowedOrigin);
  if (!match && request.method !== "GET" && !requireExactWebOrigin(request, allowedOrigin)) {
    return jsonResponse({ error: "origin_not_allowed" }, 403, origin, allowedOrigin);
  }
  if (!env.DB) {
    return jsonResponse({ error: "database_binding_missing" }, 503, origin, allowedOrigin);
  }

  const existing = await env.DB
    .prepare("SELECT payload_json, revision, updated_at, deleted_at FROM user_state WHERE telegram_user_id = ?1")
    .bind(identity.userId)
    .first();

  if (request.method === "GET") {
    if (!existing) {
      return jsonResponse({ payload: null, revision: 0, updatedAt: null, deleted: false }, 200, origin, allowedOrigin);
    }
    if (existing.deleted_at != null) {
      return jsonResponse({
        payload: null,
        revision: currentRevision(existing),
        updatedAt: Number(existing.updated_at),
        deleted: true
      }, 200, origin, allowedOrigin);
    }
    try {
      return jsonResponse({
        payload: JSON.parse(existing.payload_json),
        revision: currentRevision(existing),
        updatedAt: Number(existing.updated_at)
      }, 200, origin, allowedOrigin);
    } catch {
      return jsonResponse({ error: "stored_payload_invalid" }, 500, origin, allowedOrigin);
    }
  }

  if (request.method === "DELETE") {
    const actualRevision = currentRevision(existing);
    if (existing && existing.deleted_at != null) {
      return jsonResponse({
        ok: true,
        deleted: true,
        revision: actualRevision,
        deletedAt: Number(existing.deleted_at)
      }, 200, origin, allowedOrigin);
    }

    const nextRevision = actualRevision + 1;
    const now = Math.floor(Date.now() / 1000);
    let result;
    if (existing) {
      const batch = await env.DB.batch([
        env.DB.prepare(
          "UPDATE user_state SET payload_json = '{}', revision = ?1, updated_at = ?2, deleted_at = ?2 WHERE telegram_user_id = ?3 AND revision = ?4"
        ).bind(nextRevision, now, identity.userId, actualRevision),
        env.DB.prepare(
          "DELETE FROM reminder_queue WHERE telegram_user_id = ?1 AND EXISTS (" +
          "SELECT 1 FROM user_state WHERE telegram_user_id = ?1 AND deleted_at = ?2 AND revision = ?3)"
        ).bind(identity.userId, now, nextRevision)
      ]);
      result = batch[0];
    } else {
      const batch = await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO user_state (telegram_user_id, payload_json, revision, updated_at, deleted_at) VALUES (?1, '{}', 1, ?2, ?2) ON CONFLICT(telegram_user_id) DO NOTHING"
        ).bind(identity.userId, now),
        env.DB.prepare(
          "DELETE FROM reminder_queue WHERE telegram_user_id = ?1 AND EXISTS (" +
          "SELECT 1 FROM user_state WHERE telegram_user_id = ?1 AND deleted_at = ?2 AND revision = ?3)"
        ).bind(identity.userId, now, nextRevision)
      ]);
      result = batch[0];
    }

    if (!result || !result.meta || Number(result.meta.changes) !== 1) {
      const latest = await env.DB
        .prepare("SELECT revision FROM user_state WHERE telegram_user_id = ?1")
        .bind(identity.userId)
        .first();
      return jsonResponse({
        error: "revision_conflict",
        revision: currentRevision(latest)
      }, 409, origin, allowedOrigin);
    }

    return jsonResponse({ ok: true, deleted: true, revision: nextRevision, deletedAt: now }, 200, origin, allowedOrigin);
  }

  if (request.method !== "PUT") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  }

  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "application_json_required" }, 415, origin, allowedOrigin);
  }

  const declaredLength = Number(request.headers.get("Content-Length"));
  if (declaredLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "payload_too_large" }, 413, origin, allowedOrigin);
  }

  const rawBody = await request.text();
  if (TEXT_ENCODER.encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "payload_too_large" }, 413, origin, allowedOrigin);
  }

  let input;
  try {
    input = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, origin, allowedOrigin);
  }

  const expectedRevision = Number(input && input.revision);
  const payload = input && input.payload;
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !validPayload(payload)) {
    return jsonResponse({ error: "invalid_sync_payload" }, 400, origin, allowedOrigin);
  }

  const actualRevision = currentRevision(existing);
  if (expectedRevision !== actualRevision) {
    return jsonResponse({ error: "revision_conflict", revision: actualRevision }, 409, origin, allowedOrigin);
  }

  // Never persist the local PIN hash, even if a future client accidentally includes it.
  const storedPayload = {
    ...payload,
    settings: { ...payload.settings }
  };
  delete storedPayload.settings.pinHash;

  const serialized = JSON.stringify(storedPayload);
  const nextRevision = actualRevision + 1;
  const now = Math.floor(Date.now() / 1000);

  const stateWrite = existing
    ? env.DB.prepare(
      "UPDATE user_state SET payload_json = ?1, revision = ?2, updated_at = ?3, deleted_at = NULL WHERE telegram_user_id = ?4 AND revision = ?5"
    ).bind(serialized, nextRevision, now, identity.userId, actualRevision)
    : env.DB.prepare(
      "INSERT INTO user_state (telegram_user_id, payload_json, revision, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(telegram_user_id) DO NOTHING"
    ).bind(identity.userId, serialized, nextRevision, now);
  const batch = await env.DB.batch([
    stateWrite,
    ...reminderQueueSyncStatements(env.DB, identity.userId, now * 1000, nextRevision, serialized)
  ]);
  const result = batch[0];

  if (!result || !result.meta || Number(result.meta.changes) !== 1) {
    const latest = await env.DB
      .prepare("SELECT revision FROM user_state WHERE telegram_user_id = ?1")
      .bind(identity.userId)
      .first();
    return jsonResponse({
      error: "revision_conflict",
      revision: currentRevision(latest)
    }, 409, origin, allowedOrigin);
  }

  return jsonResponse({ ok: true, revision: nextRevision, updatedAt: now }, 200, origin, allowedOrigin);
}


async function secretFingerprint(value) {
  if (typeof value !== "string") return null;
  const digest = await crypto.subtle.digest("SHA-256", TEXT_ENCODER.encode(value));
  return [...new Uint8Array(digest)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function handleTelegramSetup(request, env) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: { "Allow": "POST" } });
  }
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("Telegram setup is not configured", { status: 503 });
  }
  const suppliedSecret = request.headers.get("X-Telegram-Setup-Secret");
  if (!suppliedSecret || suppliedSecret !== env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }

  console.info("Telegram webhook setup secret fingerprint:", {
    configuredLength: env.TELEGRAM_WEBHOOK_SECRET.length,
    configuredFingerprint: await secretFingerprint(env.TELEGRAM_WEBHOOK_SECRET)
  });
  const webhookUrl = new URL("/telegram/webhook", request.url).toString();
  const telegramResponse = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/setWebhook", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: env.TELEGRAM_WEBHOOK_SECRET,
      allowed_updates: ["message", "callback_query"]
    })
  });

  let result;
  try {
    result = await telegramResponse.json();
  } catch {
    return new Response("Invalid Telegram API response", { status: 502 });
  }
  if (!telegramResponse.ok || !result || result.ok !== true) {
    console.error("Telegram setWebhook failed:", telegramResponse.status);
    return new Response("Telegram webhook registration failed", { status: 502 });
  }
  return new Response(JSON.stringify({ ok: true, webhook: webhookUrl }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

async function handleTelegramWebhook(request, env) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: { "Allow": "POST" } });
  }

  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("Telegram webhook is not configured", { status: 503 });
  }

  const suppliedSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!suppliedSecret || suppliedSecret !== env.TELEGRAM_WEBHOOK_SECRET) {
    console.warn("Telegram webhook secret mismatch:", {
      suppliedLength: suppliedSecret ? suppliedSecret.length : 0,
      configuredLength: env.TELEGRAM_WEBHOOK_SECRET.length,
      suppliedFingerprint: suppliedSecret ? await secretFingerprint(suppliedSecret) : null,
      configuredFingerprint: await secretFingerprint(env.TELEGRAM_WEBHOOK_SECRET)
    });
    return new Response("Unauthorized", { status: 401 });
  }
  console.info("Telegram webhook secret accepted:", {
    suppliedLength: suppliedSecret.length,
    fingerprint: await secretFingerprint(suppliedSecret)
  });

  let update;
  try {
    update = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const callback = update && update.callback_query;
  if (callback) {
    const callbackMessage = callback.message;
    const senderId = callback.from && callback.from.id;
    const chat = callbackMessage && callbackMessage.chat;
    if (!webEntryEnabled(env) || callback.data !== "connect_web" || !senderId || !chat || chat.type !== "private" || String(chat.id) !== String(senderId)) {
      return new Response("OK", { status: 200 });
    }
    await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/answerCallbackQuery", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callback_query_id: callback.id, text: "Готовим защищённую ссылку…" })
    }).catch(() => {});
    const ticket = await createWebHandoffTicket(env.DB, senderId, callback.id);
    if (!ticket.ok) {
      const reason = ticket.reason === "rate_limited"
        ? "Слишком много запросов. Попробуйте через 15 минут."
        : "Не удалось создать ссылку. Нажмите кнопку ещё раз.";
      await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat.id, text: reason })
      });
      return new Response("OK", { status: 200 });
    }
    const configuredWebUrl = env.WEB_APP_URL || env.MINI_APP_URL || "https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/";
    let handoffUrl;
    try {
      const parsed = new URL(configuredWebUrl);
      if (parsed.protocol !== "https:") throw new Error("https_required");
      parsed.hash = "pt_ticket=" + encodeURIComponent(ticket.token);
      handoffUrl = parsed.toString();
    } catch {
      console.error("Web handoff URL is not configured as a valid HTTPS URL");
      return new Response("Web handoff URL is not configured", { status: 503 });
    }
    await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chat.id,
        text: "🔐 Ссылка для подключения готова. Она действует 3 минуты и работает только один раз. Откройте приложение, затем нажмите «Открыть в браузере», чтобы продолжить в Safari или Chrome.",
        reply_markup: { inline_keyboard: [[{ text: "Продолжить подключение", web_app: { url: handoffUrl } }]] }
      })
    });
    return new Response("OK", { status: 200 });
  }

  const message = update && update.message;
  const text = message && typeof message.text === "string" ? message.text.trim() : "";
  const command = text.split(/\s+/, 1)[0];
  if (!message || !message.chat || !message.chat.id || !/^\/start(?:@[^\s]+)?$/.test(command)) {
    return new Response("OK", { status: 200 });
  }

  const appUrl = env.MINI_APP_URL || "https://sobirovmehrubon57-debug.github.io/peptide-tracker-v2/";
  const keyboard = buildTelegramStartKeyboard(env, message.chat.type, appUrl);
  const startInstruction = webEntryEnabled(env)
    ? "" + startInstruction + ""
    : "Веб-версия временно отключена. Бот и твои данные продолжают работать.";
  const telegramResponse = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: message.chat.id,
      text: "👋 Добро пожаловать в Peptide Tracker!\n\nТвой персональный помощник для учёта приёма, самочувствия и отслеживания динамики.\n\n💉 Записи и история\n📅 Планирование и напоминания\n📊 Графики и статистика\n📚 Справочник с научными источниками\n\nНажми кнопку ниже, чтобы начать работу.\n\n📢 Новости и обновления: https://t.me/+HZvVvDs5bfs2NTky\n\n⚠️ Приложение предназначено для учёта информации и не заменяет медицинскую консультацию.",
      reply_markup: { inline_keyboard: keyboard }
    })
  });
  if (!telegramResponse.ok) {
    console.error("Telegram sendMessage failed:", telegramResponse.status);
    return new Response("Telegram API error", { status: 502 });
  }

  return new Response("OK", { status: 200 });
}


const ANALYTICS_EVENTS = new Set([
  "app_open", "screen_today", "screen_history", "screen_catalog",
  "screen_chart", "screen_inventory", "screen_schedule", "screen_diary",
  "screen_stats", "screen_settings"
]);

async function analyticsUserHash(userId, secret) {
  if (typeof secret !== "string" || secret.length < 32) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    TEXT_ENCODER.encode(secret + ":" + userId)
  );
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function authenticatedTelegramUser(request, env, maxAgeSeconds = 300) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^tma (.+)$/);
  if (!match || !env.TELEGRAM_BOT_TOKEN) return null;
  return verifyTelegramInitData(match[1], env.TELEGRAM_BOT_TOKEN, undefined, maxAgeSeconds);
}

async function handleAnalyticsEvent(request, env, origin, allowedOrigin) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  }
  const identity = await authenticatedTelegramUser(request, env, 24 * 60 * 60);
  if (!identity) return jsonResponse({ error: "invalid_or_expired_telegram_init_data" }, 401, origin, allowedOrigin);
  if (!env.DB) return jsonResponse({ error: "database_binding_missing" }, 503, origin, allowedOrigin);
  const userHash = await analyticsUserHash(identity.userId, env.ANALYTICS_HASH_SECRET);
  if (!userHash) return jsonResponse({ error: "analytics_not_configured" }, 503, origin, allowedOrigin);
  let input;
  try { input = await request.json(); } catch {
    return jsonResponse({ error: "invalid_json" }, 400, origin, allowedOrigin);
  }
  const event = input && input.event;
  if (typeof event !== "string" || !ANALYTICS_EVENTS.has(event)) {
    return jsonResponse({ error: "unsupported_analytics_event" }, 400, origin, allowedOrigin);
  }
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO analytics_users (user_hash, first_seen, last_seen) VALUES (?1, ?2, ?2) ON CONFLICT(user_hash) DO UPDATE SET last_seen = excluded.last_seen"
    ).bind(userHash, now),
    env.DB.prepare(
      "INSERT INTO analytics_events (user_hash, event_name, created_at) VALUES (?1, ?2, ?3)"
    ).bind(userHash, event, now)
  ]);
  return jsonResponse({ ok: true }, 202, origin, allowedOrigin);
}


async function readLimitedRequestBody(request, maxBytes) {
  const reader = request.body && request.body.getReader ? request.body.getReader() : null;
  if (!reader) return new Uint8Array();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try { await reader.cancel(); } catch { /* stream already closed */ }
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function handleReportSend(request, env, origin, allowedOrigin) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  }
  const identity = await authenticatedTelegramUser(request, env, DEFAULT_INIT_DATA_MAX_AGE_SECONDS);
  if (!identity) {
    return jsonResponse({ error: "invalid_or_expired_telegram_init_data" }, 401, origin, allowedOrigin);
  }
  if (!env.TELEGRAM_BOT_TOKEN) {
    return jsonResponse({ error: "telegram_not_configured" }, 503, origin, allowedOrigin);
  }
  const contentType = String(request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (contentType !== "application/pdf") {
    return jsonResponse({ error: "pdf_content_type_required" }, 415, origin, allowedOrigin);
  }
  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REPORT_BYTES) {
    return jsonResponse({ error: "report_too_large" }, 413, origin, allowedOrigin);
  }
  const bytes = await readLimitedRequestBody(request, MAX_REPORT_BYTES);
  if (!bytes) return jsonResponse({ error: "report_too_large" }, 413, origin, allowedOrigin);
  if (bytes.length < 5 || String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") {
    return jsonResponse({ error: "invalid_pdf_file" }, 415, origin, allowedOrigin);
  }

  const form = new FormData();
  form.set("chat_id", identity.userId);
  form.set("document", new Blob([bytes], { type: "application/pdf" }), "peptide-tracker-report.pdf");
  let telegramResponse;
  try {
    telegramResponse = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendDocument", {
      method: "POST",
      body: form
    });
  } catch {
    return jsonResponse({ error: "telegram_send_failed" }, 502, origin, allowedOrigin);
  }
  let telegramResult = null;
  try { telegramResult = await telegramResponse.json(); } catch { telegramResult = null; }
  if (!telegramResponse.ok || !telegramResult || telegramResult.ok !== true) {
    return jsonResponse({ error: "telegram_send_failed" }, 502, origin, allowedOrigin);
  }
  return jsonResponse({ ok: true }, 200, origin, allowedOrigin);
}


const CLOUDFLARE_GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const CLOUDFLARE_FREE_LIMITS = Object.freeze({
  workerRequestsPerDay: 100000,
  d1RowsReadPerDay: 5000000,
  d1RowsWrittenPerDay: 100000,
  d1AccountStorageBytes: 5 * 1024 * 1024 * 1024,
  d1DatabaseStorageBytes: 500 * 1024 * 1024
});
const CLOUDFLARE_WORKER_USAGE_QUERY = [
  "query AdminWorkerUsage($accountTag: string!, $start: string!, $end: string!) {",
  " viewer { accounts(filter: { accountTag: $accountTag }) {",
  "  workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: $start, datetime_leq: $end }) {",
  "   sum { requests errors subrequests } dimensions { datetime scriptName status }",
  "  }",
  " } }",
  "}"
].join("\n");
const CLOUDFLARE_D1_ANALYTICS_QUERY = [
  "query AdminD1Analytics($accountTag: string!, $dateStart: Date!, $dateEnd: Date!) {",
  " viewer { accounts(filter: { accountTag: $accountTag }) {",
  "  d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date_geq: $dateStart, date_leq: $dateEnd }, orderBy: [date_DESC]) {",
  "   sum { rowsRead rowsWritten readQueries writeQueries } dimensions { date databaseId }",
  "  }",
  " } }",
  "}"
].join("\n");

const CLOUDFLARE_D1_INTRADAY_QUERY = [
  "query AdminD1Intraday($accountTag: string!, $start: Time!, $end: Time!) {",
  " viewer { accounts(filter: { accountTag: $accountTag }) {",
  "  d1AnalyticsAdaptiveGroups(limit: 10000, filter: { datetime_geq: $start, datetime_leq: $end }, orderBy: [datetime_DESC]) {",
  "   sum { rowsRead rowsWritten } dimensions { datetime databaseId }",
  "  }",
  " } }",
  "}"
].join("\n");

const CLOUDFLARE_D1_STORAGE_QUERY = [
  "query AdminD1Storage($accountTag: string!) {",
  " viewer { accounts(filter: { accountTag: $accountTag }) {",
  "  d1StorageAdaptiveGroups(limit: 10000, orderBy: [datetime_DESC]) {",
  "   max { databaseSizeBytes } dimensions { datetime databaseId }",
  "  }",
  " } }",
  "}"
].join("\n");

function finiteMetric(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function buildUsageThreshold(used, limit) {
  const actual = Number(used);
  const ceiling = Number(limit);
  if (used === null || used === undefined || !Number.isFinite(actual) || !Number.isFinite(ceiling) || ceiling <= 0) {
    return { status: "unavailable", used: null, limit: ceiling > 0 ? ceiling : null, percent: null };
  }
  const percent = Math.max(0, actual / ceiling * 100);
  return {
    status: actual >= ceiling ? "exceeded" : percent >= 90 ? "critical" : percent >= 70 ? "warning" : "normal",
    used: Math.max(0, actual),
    limit: ceiling,
    percent: Math.round(percent * 10) / 10
  };
}

function buildDailyUsageForecast(used, limit, nowSeconds, latestSampleAt, maxSampleAgeSeconds) {
  const threshold = buildUsageThreshold(used, limit);
  if (threshold.status === "unavailable") return { status: "unavailable", reason: "no_usage_data" };
  if (threshold.status === "exceeded") {
    return { status: "already_reached", projectedAtDayEnd: threshold.used, projectedPercent: threshold.percent, estimatedLimitAt: null };
  }
  const sampleSeconds = typeof latestSampleAt === "number"
    ? latestSampleAt
    : Math.floor(Date.parse(latestSampleAt) / 1000);
  if (!Number.isFinite(sampleSeconds)) return { status: "insufficient_data", reason: "no_recent_time_samples" };
  const dayStart = Math.floor(nowSeconds / 86400) * 86400;
  const elapsedSeconds = sampleSeconds - dayStart;
  const sampleAgeSeconds = nowSeconds - sampleSeconds;
  if (elapsedSeconds < 1800 || sampleAgeSeconds < 0 || sampleAgeSeconds > maxSampleAgeSeconds || threshold.used <= 0) {
    return {
      status: "insufficient_data",
      reason: "insufficient_or_stale_samples",
      sampleAgeSeconds: Number.isFinite(sampleAgeSeconds) ? Math.max(0, sampleAgeSeconds) : null
    };
  }
  const perSecond = threshold.used / elapsedSeconds;
  const projectedAtDayEnd = perSecond * 86400;
  const projectedPercent = projectedAtDayEnd / threshold.limit * 100;
  const remaining = Math.max(0, threshold.limit - threshold.used);
  const estimatedLimitAt = sampleSeconds + remaining / perSecond;
  const dayEnd = dayStart + 86400;
  return {
    status: estimatedLimitAt <= dayEnd ? "projected_to_reach" : "not_projected",
    projectedAtDayEnd: Math.round(projectedAtDayEnd),
    projectedPercent: Math.round(projectedPercent * 10) / 10,
    estimatedLimitAt: estimatedLimitAt <= dayEnd ? Math.round(estimatedLimitAt) : null,
    sampleAgeSeconds: Math.round(sampleAgeSeconds),
    observedThrough: new Date(sampleSeconds * 1000).toISOString(),
    method: "observed_average_rate_since_utc_midnight"
  };
}

async function cloudflareGraphql(query, variables, token) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  let response;
  try {
    response = await fetch(CLOUDFLARE_GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal
    });
  } catch {
    throw new Error("cloudflare_network_error");
  } finally {
    clearTimeout(timeout);
  }
  if (!response || !response.ok) {
    throw new Error("cloudflare_http_" + (response ? response.status : "no_response"));
  }
  let payload;
  try { payload = await response.json(); } catch { throw new Error("cloudflare_invalid_response"); }
  if (!payload || (Array.isArray(payload.errors) && payload.errors.length)) {
    // GraphQL error messages are returned only to the single authenticated admin.
    // Keep them bounded and strip control characters; never include request headers or secrets.
    const messages = payload && Array.isArray(payload.errors)
      ? payload.errors.slice(0, 2).map(item =>
          String(item && item.message || "unknown_graphql_error")
            .replace(/[\u0000-\u001f\u007f]/g, " ")
            .replace(/\s+/g, " ")
            .slice(0, 160)
        )
      : [];
    throw new Error("cloudflare_graphql_error" + (messages.length ? ":" + messages.join(" | ") : ""));
  }
  const accounts = payload.data && payload.data.viewer && payload.data.viewer.accounts;
  if (!Array.isArray(accounts) || !accounts[0]) throw new Error("cloudflare_account_unavailable");
  return accounts[0];
}

async function readCloudflareResourceUsage(env, nowSeconds) {
  const result = {
    status: "not_configured",
    source: "Cloudflare GraphQL Analytics API",
    plan: "Workers Free",
    period: null,
    queriedAt: nowSeconds,
    limits: CLOUDFLARE_FREE_LIMITS,
    workers: { status: "not_configured" },
    d1: {
      status: "not_configured",
      analyticsStatus: "not_configured",
      storageStatus: "not_configured",
      intradayStatus: "not_configured",
      intradayRowsRead: null,
      intradayRowsWritten: null,
      intradayLatestSampleAt: null,
      rowsRead: null,
      rowsWritten: null,
      readQueries: null,
      writeQueries: null,
      accountStorageBytes: null,
      targetDatabaseStorageBytes: null
    }
  };
  const token = env.CLOUDFLARE_READONLY_API_TOKEN;
  const accountTag = String(env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  if (typeof token !== "string" || !token || !accountTag) return result;

  const nowMs = nowSeconds * 1000;
  const now = new Date(nowMs);
  const dayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dateEnd = now.toISOString().slice(0, 10);
  const dateStart = dateEnd;
  result.period = {
    start: dateStart,
    end: dateEnd,
    timezone: "UTC",
    label: "Текущие сутки UTC"
  };

  // Keep the datasets in separate GraphQL requests. Cloudflare cancels the entire
  // multi-dataset query when any one dataset fails, which used to hide valid D1
  // row metrics whenever the storage dataset returned an error (or vice versa).
  const [workersResult, d1AnalyticsResult, d1StorageResult, d1IntradayResult] = await Promise.allSettled([
    cloudflareGraphql(CLOUDFLARE_WORKER_USAGE_QUERY, {
      accountTag,
      start: new Date(dayStartMs).toISOString(),
      end: now.toISOString()
    }, token),
    cloudflareGraphql(CLOUDFLARE_D1_ANALYTICS_QUERY, {
      accountTag,
      dateStart,
      dateEnd
    }, token),
    cloudflareGraphql(CLOUDFLARE_D1_STORAGE_QUERY, {
      accountTag
    }, token),
    cloudflareGraphql(CLOUDFLARE_D1_INTRADAY_QUERY, {
      accountTag,
      start: new Date(dayStartMs).toISOString(),
      end: now.toISOString()
    }, token)
  ]);

  if (workersResult.status === "fulfilled") {
    try {
      const rows = workersResult.value.workersInvocationsAdaptive;
      if (!Array.isArray(rows)) throw new Error("worker_dataset_missing");
      const totals = rows.reduce((aggregate, row) => {
        const sum = row && row.sum ? row.sum : {};
        aggregate.requests += finiteMetric(sum.requests);
        aggregate.errors += finiteMetric(sum.errors);
        aggregate.subrequests += finiteMetric(sum.subrequests);
        const dimensions = row && row.dimensions ? row.dimensions : {};
        if (dimensions.datetime && (!aggregate.latestSampleAt || dimensions.datetime > aggregate.latestSampleAt)) {
          aggregate.latestSampleAt = dimensions.datetime;
        }
        if (dimensions.scriptName === (env.CLOUDFLARE_WORKER_SCRIPT_NAME || "peptide-tracker-api")) {
          aggregate.trackedWorker.requests += finiteMetric(sum.requests);
          aggregate.trackedWorker.errors += finiteMetric(sum.errors);
        }
        return aggregate;
      }, {
        requests: 0,
        errors: 0,
        subrequests: 0,
        latestSampleAt: null,
        trackedWorker: { requests: 0, errors: 0 }
      });
      result.workers = { status: "available", ...totals };
    } catch {
      result.workers = { status: "unavailable", reason: "invalid_analytics_response" };
    }
  } else {
    result.workers = { status: "unavailable", reason: "cloudflare_api_unavailable" };
  }

  if (d1AnalyticsResult.status === "fulfilled") {
    try {
      const analyticsRows = d1AnalyticsResult.value.d1AnalyticsAdaptiveGroups;
      if (!Array.isArray(analyticsRows)) throw new Error("d1_analytics_dataset_missing");
      const d1Totals = analyticsRows.reduce((aggregate, row) => {
        const sum = row && row.sum ? row.sum : {};
        aggregate.rowsRead += finiteMetric(sum.rowsRead);
        aggregate.rowsWritten += finiteMetric(sum.rowsWritten);
        aggregate.readQueries += finiteMetric(sum.readQueries);
        aggregate.writeQueries += finiteMetric(sum.writeQueries);
        const date = row && row.dimensions && row.dimensions.date;
        if (date && (!aggregate.latestAnalyticsDate || date > aggregate.latestAnalyticsDate)) {
          aggregate.latestAnalyticsDate = date;
        }
        return aggregate;
      }, {
        rowsRead: 0,
        rowsWritten: 0,
        readQueries: 0,
        writeQueries: 0,
        latestAnalyticsDate: null
      });
      Object.assign(result.d1, d1Totals, { analyticsStatus: "available" });
    } catch {
      result.d1.analyticsStatus = "unavailable";
      result.d1.analyticsReason = "invalid_analytics_response";
    }
  } else {
    result.d1.analyticsStatus = "unavailable";
    result.d1.analyticsReason = "cloudflare_api_unavailable";
  }

  if (d1StorageResult.status === "fulfilled") {
    try {
      const storageRows = d1StorageResult.value.d1StorageAdaptiveGroups;
      if (!Array.isArray(storageRows)) throw new Error("d1_storage_dataset_missing");
      const latestStorageByDatabase = new Map();
      for (const row of storageRows) {
        const dimensions = row && row.dimensions ? row.dimensions : {};
        const databaseId = dimensions.databaseId;
        const timestamp = dimensions.datetime || dimensions.date;
        const rawBytes = row && row.max ? Number(row.max.databaseSizeBytes) : NaN;
        if (!databaseId || !timestamp || !Number.isFinite(rawBytes) || rawBytes < 0) continue;
        const previous = latestStorageByDatabase.get(databaseId);
        if (!previous || timestamp > previous.timestamp) {
          latestStorageByDatabase.set(databaseId, { timestamp, bytes: rawBytes });
        }
      }
      let accountStorageBytes = 0;
      let latestStorageDate = null;
      for (const value of latestStorageByDatabase.values()) {
        accountStorageBytes += value.bytes;
        if (!latestStorageDate || value.timestamp > latestStorageDate) latestStorageDate = value.timestamp;
      }
      const targetDatabaseId = String(env.CLOUDFLARE_D1_DATABASE_ID || "");
      const targetDatabase = targetDatabaseId ? latestStorageByDatabase.get(targetDatabaseId) : null;
      result.d1.storageStatus = latestStorageByDatabase.size > 0 ? "available" : "no_data";
      result.d1.accountStorageBytes = latestStorageByDatabase.size > 0 ? accountStorageBytes : null;
      result.d1.targetDatabaseStorageBytes = targetDatabase ? targetDatabase.bytes : null;
      result.d1.storageDatabasesObserved = latestStorageByDatabase.size;
      result.d1.latestStorageDate = latestStorageDate;
    } catch {
      result.d1.storageStatus = "unavailable";
      result.d1.storageReason = "invalid_analytics_response";
    }
  } else {
    result.d1.storageStatus = "unavailable";
    const failure = d1StorageResult.reason;
    result.d1.storageReason = failure instanceof Error
      ? String(failure.message || "cloudflare_api_unavailable").slice(0, 360)
      : "cloudflare_api_unavailable";
  }

  if (d1IntradayResult.status === "fulfilled") {
    try {
      const intradayRows = d1IntradayResult.value.d1AnalyticsAdaptiveGroups;
      if (!Array.isArray(intradayRows)) throw new Error("d1_intraday_dataset_missing");
      const intraday = intradayRows.reduce((aggregate, row) => {
        const sum = row && row.sum ? row.sum : {};
        aggregate.rowsRead += finiteMetric(sum.rowsRead);
        aggregate.rowsWritten += finiteMetric(sum.rowsWritten);
        const timestamp = row && row.dimensions && row.dimensions.datetime;
        if (timestamp && (!aggregate.latestSampleAt || timestamp > aggregate.latestSampleAt)) {
          aggregate.latestSampleAt = timestamp;
        }
        aggregate.sampleCount += 1;
        return aggregate;
      }, { rowsRead: 0, rowsWritten: 0, latestSampleAt: null, sampleCount: 0 });
      result.d1.intradayStatus = intraday.sampleCount > 0 ? "available" : "no_data";
      result.d1.intradayRowsRead = intraday.sampleCount > 0 ? intraday.rowsRead : null;
      result.d1.intradayRowsWritten = intraday.sampleCount > 0 ? intraday.rowsWritten : null;
      result.d1.intradayLatestSampleAt = intraday.latestSampleAt;
      result.d1.intradaySampleCount = intraday.sampleCount;
    } catch {
      result.d1.intradayStatus = "unavailable";
      result.d1.intradayReason = "invalid_analytics_response";
    }
  } else {
    result.d1.intradayStatus = "unavailable";
    result.d1.intradayReason = "cloudflare_api_unavailable";
  }

  result.workers.threshold = buildUsageThreshold(
    result.workers.status === "available" ? result.workers.requests : null,
    CLOUDFLARE_FREE_LIMITS.workerRequestsPerDay
  );
  result.workers.forecast = buildDailyUsageForecast(
    result.workers.status === "available" ? result.workers.requests : null,
    CLOUDFLARE_FREE_LIMITS.workerRequestsPerDay,
    nowSeconds,
    result.workers.latestSampleAt,
    3600
  );
  result.d1.rowsReadThreshold = buildUsageThreshold(
    result.d1.analyticsStatus === "available" ? result.d1.rowsRead : null,
    CLOUDFLARE_FREE_LIMITS.d1RowsReadPerDay
  );
  result.d1.rowsWrittenThreshold = buildUsageThreshold(
    result.d1.analyticsStatus === "available" ? result.d1.rowsWritten : null,
    CLOUDFLARE_FREE_LIMITS.d1RowsWrittenPerDay
  );
  result.d1.rowsReadForecast = buildDailyUsageForecast(
    result.d1.intradayStatus === "available" ? result.d1.intradayRowsRead : null,
    CLOUDFLARE_FREE_LIMITS.d1RowsReadPerDay,
    nowSeconds,
    result.d1.intradayLatestSampleAt,
    7200
  );
  result.d1.rowsWrittenForecast = buildDailyUsageForecast(
    result.d1.intradayStatus === "available" ? result.d1.intradayRowsWritten : null,
    CLOUDFLARE_FREE_LIMITS.d1RowsWrittenPerDay,
    nowSeconds,
    result.d1.intradayLatestSampleAt,
    7200
  );
  result.d1.accountStorageThreshold = buildUsageThreshold(
    result.d1.storageStatus === "available" ? result.d1.accountStorageBytes : null,
    CLOUDFLARE_FREE_LIMITS.d1AccountStorageBytes
  );
  result.d1.databaseStorageThreshold = buildUsageThreshold(
    result.d1.storageStatus === "available" ? result.d1.targetDatabaseStorageBytes : null,
    CLOUDFLARE_FREE_LIMITS.d1DatabaseStorageBytes
  );

  const analyticsAvailable = result.d1.analyticsStatus === "available";
  const storageAvailable = result.d1.storageStatus === "available";
  result.d1.status = analyticsAvailable && storageAvailable
    ? "available"
    : analyticsAvailable || storageAvailable
      ? "partial"
      : "unavailable";
  const workersAvailable = result.workers.status === "available";
  const d1Available = analyticsAvailable || storageAvailable;
  result.status = workersAvailable && analyticsAvailable && storageAvailable
    ? "available"
    : workersAvailable || d1Available
      ? "partial"
      : "unavailable";
  return result;
}
async function handleAdminOverview(request, env, origin, allowedOrigin) {
  if (request.method !== "GET") {
    return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
  }
  // Telegram initData is signed and checked on every request. This installation is
  // intentionally single-owner: a comma-separated list with multiple IDs fails closed.
  const identity = await authenticatedTelegramUser(request, env, DEFAULT_INIT_DATA_MAX_AGE_SECONDS);
  if (!identity) return jsonResponse({ error: "invalid_or_expired_telegram_init_data" }, 401, origin, allowedOrigin);
  const adminIds = String(env.ADMIN_TELEGRAM_IDS || "").split(",").map(value => value.trim()).filter(Boolean);
  if (adminIds.length !== 1 || adminIds[0] !== identity.userId) {
    return jsonResponse({ error: "admin_access_required" }, 403, origin, allowedOrigin);
  }
  if (!env.DB || !env.ANALYTICS_HASH_SECRET || env.ANALYTICS_HASH_SECRET.length < 32) {
    return jsonResponse({ error: "admin_analytics_not_configured" }, 503, origin, allowedOrigin);
  }

  const now = Math.floor(Date.now() / 1000);
  const todayStart = Math.floor(now / 86400) * 86400;
  const seriesStart = todayStart - 29 * 86400;
  const retentionQuery = (startOffset, endOffset) => env.DB.prepare(
    "SELECT COUNT(*) AS eligible, COALESCE(SUM(CASE WHEN EXISTS (" +
    "SELECT 1 FROM analytics_events e WHERE e.user_hash = u.user_hash AND e.event_name = 'app_open' " +
    "AND e.created_at >= u.first_seen + ?1 AND e.created_at < u.first_seen + ?2" +
    ") THEN 1 ELSE 0 END), 0) AS retained FROM analytics_users u WHERE u.first_seen <= ?3"
  ).bind(startOffset, endOffset, now - endOffset);
  const returningVisitsQuery = (windowStart, windowEnd) => env.DB.prepare(
    "SELECT COUNT(DISTINCT current.user_hash) AS returning_users, " +
    "(SELECT COUNT(DISTINCT active.user_hash) FROM analytics_events active " +
    "WHERE active.event_name = 'app_open' AND active.created_at >= ?1 AND active.created_at < ?2) AS active_users " +
    "FROM analytics_events current WHERE current.event_name = 'app_open' " +
    "AND current.created_at >= ?1 AND current.created_at < ?2 " +
    "AND EXISTS (SELECT 1 FROM analytics_events prior WHERE prior.user_hash = current.user_hash " +
    "AND prior.event_name = 'app_open' AND date(prior.created_at, 'unixepoch') < date(current.created_at, 'unixepoch'))"
  ).bind(windowStart, windowEnd);

  const [
    total, day, week, month, newWeek, newMonth, sectionDailyUsage,
    activeDays, newDays, day1, day7, returning7, returning30, system
  ] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS count FROM analytics_users").first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM analytics_users WHERE last_seen >= ?1").bind(now - 86400).first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM analytics_users WHERE last_seen >= ?1").bind(now - 7 * 86400).first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM analytics_users WHERE last_seen >= ?1").bind(now - 30 * 86400).first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM analytics_users WHERE first_seen >= ?1").bind(now - 7 * 86400).first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM analytics_users WHERE first_seen >= ?1").bind(now - 30 * 86400).first(),
    env.DB.prepare("SELECT date(created_at, 'unixepoch') AS day, event_name, COUNT(*) AS count, COUNT(DISTINCT user_hash) AS users FROM analytics_events WHERE created_at >= ?1 AND event_name LIKE 'screen_%' GROUP BY date(created_at, 'unixepoch'), event_name ORDER BY day DESC, count DESC").bind(seriesStart).all(),
    env.DB.prepare("SELECT date(created_at, 'unixepoch') AS day, COUNT(DISTINCT user_hash) AS active_users FROM analytics_events WHERE event_name = 'app_open' AND created_at >= ?1 GROUP BY date(created_at, 'unixepoch') ORDER BY day ASC").bind(seriesStart).all(),
    env.DB.prepare("SELECT date(first_seen, 'unixepoch') AS day, COUNT(*) AS new_users FROM analytics_users WHERE first_seen >= ?1 GROUP BY date(first_seen, 'unixepoch') ORDER BY day ASC").bind(seriesStart).all(),
    retentionQuery(86400, 2 * 86400).first(),
    retentionQuery(7 * 86400, 8 * 86400).first(),
    returningVisitsQuery(now - 7 * 86400, now + 1).first(),
    returningVisitsQuery(now - 30 * 86400, now + 1).first(),
    env.DB.prepare("SELECT COUNT(*) AS event_count, MAX(created_at) AS latest_event FROM analytics_events").first()
  ]);

  const activeByDay = new Map((activeDays && Array.isArray(activeDays.results) ? activeDays.results : [])
    .map(row => [String(row.day), Number(row.active_users) || 0]));
  const newByDay = new Map((newDays && Array.isArray(newDays.results) ? newDays.results : [])
    .map(row => [String(row.day), Number(row.new_users) || 0]));
  const dailySeries = [];
  for (let offset = 0; offset < 30; offset += 1) {
    const day = new Date((seriesStart + offset * 86400) * 1000).toISOString().slice(0, 10);
    dailySeries.push({
      day,
      activeUsers: activeByDay.get(day) || 0,
      newUsers: newByDay.get(day) || 0
    });
  }
  const formatRetention = row => {
    const eligible = Number(row && row.eligible) || 0;
    const retained = Number(row && row.retained) || 0;
    return {
      eligible,
      retained,
      rate: eligible > 0 ? Math.round((retained / eligible) * 1000) / 10 : null
    };
  };
  const formatReturningVisits = row => {
    const returningUsers = Number(row && row.returning_users) || 0;
    const activeUsers = Number(row && row.active_users) || 0;
    return {
      returningUsers,
      activeUsers,
      rate: activeUsers > 0 ? Math.round((returningUsers / activeUsers) * 1000) / 10 : null
    };
  };

  return jsonResponse({
    users: {
      total: Number(total && total.count) || 0,
      activeDay: Number(day && day.count) || 0,
      activeWeek: Number(week && week.count) || 0,
      activeMonth: Number(month && month.count) || 0,
      newLast7Days: Number(newWeek && newWeek.count) || 0,
      newLast30Days: Number(newMonth && newMonth.count) || 0
    },
    sectionDailySeries: sectionDailyUsage && Array.isArray(sectionDailyUsage.results) ? sectionDailyUsage.results : [],
    dailySeries,
    retention: {
      day1: formatRetention(day1),
      day7: formatRetention(day7)
    },
    returningVisits: {
      last7Days: formatReturningVisits(returning7),
      last30Days: formatReturningVisits(returning30)
    },
    system: {
      worker: "responding",
      database: "connected",
      analyticsEvents: Number(system && system.event_count) || 0,
      latestEventAt: Number(system && system.latest_event) || null
    },
    cloudflareUsage: await readCloudflareResourceUsage(env, now),
    generatedAt: now
  }, 200, origin, allowedOrigin);
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(sendDueReminders(env).catch(error => {
      console.error("Scheduled Telegram reminders failed:", error);
    }));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.APP_ORIGIN || "https://sobirovmehrubon57-debug.github.io";

    if (url.pathname === "/telegram/setup") {
      try {
        return await handleTelegramSetup(request, env);
      } catch (error) {
        console.error("Telegram setup failed:", error);
        return new Response("Internal Server Error", { status: 500 });
      }
    }

    if (url.pathname === "/telegram/webhook") {
      try {
        return await handleTelegramWebhook(request, env);
      } catch (error) {
        console.error("Telegram webhook failed:", error);
        return new Response("Internal Server Error", { status: 500 });
      }
    }

    if (origin && origin !== allowedOrigin) {
      return jsonResponse({ error: "origin_not_allowed" }, 403, origin, allowedOrigin);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin === allowedOrigin ? allowedOrigin : "null",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return jsonResponse({ ok: true, service: "peptide-tracker-api", database: "connected" }, 200, origin, allowedOrigin);
      } catch {
        return jsonResponse({ ok: false, error: "database_unavailable" }, 503, origin, allowedOrigin);
      }
    }

    if (url.pathname === "/api/v1/web-auth/exchange") {
      try { return await handleWebAuthExchange(request, env, origin, allowedOrigin); }
      catch (error) {
        console.error("Web handoff exchange failed:", error);
        return jsonResponse({ error: "web_auth_exchange_failed" }, 500, origin, allowedOrigin);
      }
    }
    if (url.pathname === "/api/v1/web-auth/session") {
      try { return await handleWebAuthSession(request, env, origin, allowedOrigin); }
      catch (error) {
        console.error("Web session check failed:", error);
        return jsonResponse({ error: "web_auth_session_failed" }, 500, origin, allowedOrigin);
      }
    }
    if (url.pathname === "/api/v1/web-auth/logout") {
      try { return await handleWebAuthLogout(request, env, origin, allowedOrigin); }
      catch (error) {
        console.error("Web logout failed:", error);
        return jsonResponse({ error: "web_auth_logout_failed" }, 500, origin, allowedOrigin);
      }
    }

    if (url.pathname === "/api/v1/analytics/event") {
      try { return await handleAnalyticsEvent(request, env, origin, allowedOrigin); }
      catch (error) {
        console.error("Analytics event failed:", error);
        return jsonResponse({ error: "internal_error" }, 500, origin, allowedOrigin);
      }
    }

    if (url.pathname === "/api/v1/report/send") {
      try { return await handleReportSend(request, env, origin, allowedOrigin); }
      catch {
        return jsonResponse({ error: "report_send_failed" }, 502, origin, allowedOrigin);
      }
    }

    if (url.pathname === "/api/v1/admin/overview") {
      try { return await handleAdminOverview(request, env, origin, allowedOrigin); }
      catch (error) {
        console.error("Admin overview failed:", error);
        return jsonResponse({ error: "internal_error" }, 500, origin, allowedOrigin);
      }
    }

    if (url.pathname === "/api/v1/sync") {
      if (request.method !== "GET" && request.method !== "PUT" && request.method !== "DELETE") {
        return jsonResponse({ error: "method_not_allowed" }, 405, origin, allowedOrigin);
      }
      try {
        return await handleSync(request, env, origin, allowedOrigin);
      } catch (error) {
        console.error("Sync request failed:", error);
        return jsonResponse({ error: "internal_error" }, 500, origin, allowedOrigin);
      }
    }

    return jsonResponse({ error: "not_found" }, 404, origin, allowedOrigin);
  }
};
