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
    try {
      const proxyRequest = new Request(target.toString(), request);
      const upstreamRequest = new Request(proxyRequest, { redirect: "manual" });
      const upstream = await fetch(upstreamRequest);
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
