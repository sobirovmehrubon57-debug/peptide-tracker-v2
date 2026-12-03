function isApiRequest(pathname) {
  return pathname === "/health" || pathname.startsWith("/api/");
}

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (!isApiRequest(incoming.pathname)) {
      return env.ASSETS.fetch(request);
    }

    const configuredApiOrigin = String(env.API_ORIGIN || "");
    let apiOrigin;
    try {
      apiOrigin = new URL(configuredApiOrigin);
      if (apiOrigin.protocol !== "https:" || apiOrigin.origin !== configuredApiOrigin.replace(/\/$/, "")) {
        return new Response("API proxy is not configured", { status: 503 });
      }
    } catch {
      return new Response("API proxy is not configured", { status: 503 });
    }

    const target = new URL(incoming.pathname + incoming.search, apiOrigin);
    const headers = new Headers(request.headers);
    headers.set("Host", apiOrigin.host);
    const init = {
      method: request.method,
      headers,
      redirect: "manual"
    };
    if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;

    try {
      const upstream = await fetch(new Request(target.toString(), init));
      // Forward Set-Cookie unchanged. Since this response is served from the
      // frontend origin, the browser stores the HttpOnly session cookie there.
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: new Headers(upstream.headers)
      });
    } catch {
      return new Response(JSON.stringify({ error: "api_upstream_unavailable" }), {
        status: 502,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }
  }
};
