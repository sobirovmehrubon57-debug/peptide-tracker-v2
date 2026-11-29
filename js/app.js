const TEXT_ENCODER = new TextEncoder();
const MAX_BODY_BYTES = 512 * 1024;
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
    headers.set("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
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

async function handleSync(request, env, origin, allowedOrigin) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^tma (.+)$/);
  if (!match) {
    return jsonResponse({ error: "telegram_auth_required" }, 401, origin, allowedOrigin);
  }

  const maxAge = Number(env.INIT_DATA_MAX_AGE_SECONDS) || DEFAULT_INIT_DATA_MAX_AGE_SECONDS;
  const identity = await verifyTelegramInitData(match[1], env.TELEGRAM_BOT_TOKEN, undefined, maxAge);
  if (!identity) {
    return jsonResponse({ error: "invalid_or_expired_telegram_init_data" }, 401, origin, allowedOrigin);
  }
  if (!env.DB) {
    return jsonResponse({ error: "database_binding_missing" }, 503, origin, allowedOrigin);
  }

  const existing = await env.DB
    .prepare("SELECT payload_json, revision, updated_at FROM user_state WHERE telegram_user_id = ?1")
    .bind(identity.userId)
    .first();

  if (request.method === "GET") {
    if (!existing) {
      return jsonResponse({ payload: null, revision: 0, updatedAt: null }, 200, origin, allowedOrigin);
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

  let result;
  if (existing) {
    result = await env.DB.prepare(
      "UPDATE user_state SET payload_json = ?1, revision = ?2, updated_at = ?3 WHERE telegram_user_id = ?4 AND revision = ?5"
    ).bind(serialized, nextRevision, now, identity.userId, actualRevision).run();
  } else {
    result = await env.DB.prepare(
      "INSERT INTO user_state (telegram_user_id, payload_json, revision, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(telegram_user_id) DO NOTHING"
    ).bind(identity.userId, serialized, nextRevision, now).run();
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

  return jsonResponse({ ok: true, revision: nextRevision, updatedAt: now }, 200, origin, allowedOrigin);
}


async function handleUsage(request, env, origin, allowedOrigin) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^tma (.+)$/);
  if (!match) return jsonResponse({ error: "telegram_auth_required" }, 401, origin, allowedOrigin);
  const maxAge = Number(env.INIT_DATA_MAX_AGE_SECONDS) || DEFAULT_INIT_DATA_MAX_AGE_SECONDS;
  const identity = await verifyTelegramInitData(match[1], env.TELEGRAM_BOT_TOKEN, undefined, maxAge);
  if (!identity) return jsonResponse({ error: "invalid_or_expired_telegram_init_data" }, 401, origin, allowedOrigin);
  const token = env.CLOUDFLARE_ANALYTICS_TOKEN;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const databaseId = env.CLOUDFLARE_D1_DATABASE_ID;
  const workerName = env.CLOUDFLARE_WORKER_NAME || "peptide-tracker-api";
  if (!token || !accountId || !databaseId) return jsonResponse({ error: "analytics_not_configured" }, 503, origin, allowedOrigin);
  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const date = dayStart.toISOString().slice(0, 10);
  const query = `query Usage($accountTag: String!, $start: Date!, $end: Date!, $datetimeStart: Time!, $datetimeEnd: Time!, $databaseId: String!, $scriptName: String!) {
    viewer { accounts(filter: { accountTag: $accountTag }) {
      d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date_geq: $start, date_leq: $end, databaseId: $databaseId }) { sum { rowsRead rowsWritten } }
      workersInvocationsAdaptive(limit: 1000, filter: { scriptName: $scriptName, datetime_geq: $datetimeStart, datetime_leq: $datetimeEnd }) { sum { requests errors } }
    } }
  }`;
  const variables = { accountTag: accountId, start: date, end: date, datetimeStart: dayStart.toISOString(), datetimeEnd: now.toISOString(), databaseId, scriptName: workerName };
  const [analyticsResponse, databaseResponse] = await Promise.all([
    fetch("https://api.cloudflare.com/client/v4/graphql", { method:"POST", headers:{ "Authorization":"Bearer "+token, "Content-Type":"application/json" }, body:JSON.stringify({query,variables}) }),
    fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(accountId)+"/d1/database/"+encodeURIComponent(databaseId), { headers:{ "Authorization":"Bearer "+token, "Accept":"application/json" } })
  ]);
  if (!analyticsResponse.ok || !databaseResponse.ok) return jsonResponse({ error:"cloudflare_analytics_unavailable" },502,origin,allowedOrigin);
  const [analytics,database]=await Promise.all([analyticsResponse.json(),databaseResponse.json()]);
  if (analytics.errors || !analytics.data || !database.success || !database.result) return jsonResponse({ error:"cloudflare_analytics_unavailable" },502,origin,allowedOrigin);
  const account=analytics.data.viewer && analytics.data.viewer.accounts && analytics.data.viewer.accounts[0];
  if (!account) return jsonResponse({ error:"cloudflare_account_metrics_unavailable" },502,origin,allowedOrigin);
  const sum=(groups,field)=>(Array.isArray(groups)?groups:[]).reduce((total,group)=>{
    const value=Number(group && group.sum && group.sum[field]);
    return total+(Number.isFinite(value)?value:0);
  },0);
  return jsonResponse({
    ok:true,plan:"free",collectedAt:now.toISOString(),resetsAt:new Date(dayStart.getTime()+86400000).toISOString(),
    workers:{requests:sum(account.workersInvocationsAdaptive,"requests"),errors:sum(account.workersInvocationsAdaptive,"errors"),dailyLimit:100000,scope:"this_worker"},
    d1:{rowsRead:sum(account.d1AnalyticsAdaptiveGroups,"rowsRead"),rowsWritten:sum(account.d1AnalyticsAdaptiveGroups,"rowsWritten"),dailyRowsReadLimit:5000000,dailyRowsWrittenLimit:100000,databaseBytes:Number(database.result.file_size)||0,databaseLimitBytes:500*1024*1024,accountStorageLimitBytes:5*1024*1024*1024},
    note:"Workers requests count is for this Worker only; other Workers on the account may use part of the shared account limit. Cloudflare analytics may be delayed."
  },200,origin,allowedOrigin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.APP_ORIGIN || "https://sobirovmehrubon57-debug.github.io";

    if (origin && origin !== allowedOrigin) {
      return jsonResponse({ error: "origin_not_allowed" }, 403, origin, allowedOrigin);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin === allowedOrigin ? allowedOrigin : "null",
          "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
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

    if (url.pathname === "/api/v1/usage" && request.method === "GET") {
      try { return await handleUsage(request, env, origin, allowedOrigin); }
      catch (error) { console.error("Usage check failed:", error); return jsonResponse({ error: "usage_check_failed" }, 502, origin, allowedOrigin); }
    }

    if (url.pathname === "/api/v1/sync") {
      if (request.method !== "GET" && request.method !== "PUT") {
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
