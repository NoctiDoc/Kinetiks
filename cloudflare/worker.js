export default {
  async fetch(request, env, ctx) {
    const allowedOrigins = [
      "https://noctidoc.github.io",
      "http://localhost:5500",
      "http://127.0.0.1:5500",
      "http://localhost:8080",
    ];
    const origin = request.headers.get("Origin") || "";
    const isAllowed = allowedOrigins.includes(origin);

    const corsHeaders = {
      "Access-Control-Allow-Origin": isAllowed ? origin : "",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Crew-Code, X-Kinetiks-Client",
      "Access-Control-Expose-Headers": "X-Gemini-Model, X-Cache, X-Anatomy-Source",
      "Vary": "Origin",
    };

    const jsonResp = (obj, status = 200, extraHeaders = {}) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json", ...extraHeaders },
      });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!isAllowed) {
      return jsonResp(
        { error: "Origine non autorisée", receivedOrigin: origin || "aucune" },
        403
      );
    }

    const requireCrewAuth = String(env.REQUIRE_CREW_AUTH || "").toLowerCase() === "true";
    if (requireCrewAuth) {
      const expectedCrew = (env.CREW_CODE || "").trim();
      const sentCrew = (request.headers.get("X-Crew-Code") || "").trim();
      if (expectedCrew && sentCrew !== expectedCrew) {
        return jsonResp({ error: "Code Crew invalide" }, 401);
      }
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // 1. DIAGNOSTIC : POST /test
    if (path === "/test" && request.method === "POST") {
      const report = {
        origin: "OK",
        accessMode: requireCrewAuth ? "Crew verrouillé" : "Ouvert (Solo & Crew)",
        gemini: { configured: Boolean((env.GEMINI_API_KEY || "").trim()) },
        gymfit: { configured: Boolean((env.GYMFIT_API_KEY || "").trim()) },
        anatomy: { ok: true, provider: "api.anatome.dev (Open Source)" },
      };

      if (report.gemini.configured) {
        const gTest = await callGeminiWithFallback(
          env.GEMINI_API_KEY.trim(),
          "gemini-flash-lite-latest",
          { contents: [{ parts: [{ text: "Réponds uniquement OK" }] }] }
        );
        report.gemini.ok = gTest.ok;
        report.gemini.status = gTest.status;
        report.gemini.model = gTest.model;
        if (!gTest.ok) report.gemini.error = gTest.errorText;
      }

      if (report.gymfit.configured) {
        const gfKey = env.GYMFIT_API_KEY.trim();
        const testUrls = [
          "https://api.gymfit-api.com/v2/exercises/search?query=squat",
          "https://api.gymfit-api.com/v2/exercises?limit=1",
        ];
        for (const testUrl of testUrls) {
          try {
            const gfResp = await fetch(testUrl, {
              headers: { "X-API-Key": gfKey, Accept: "application/json" },
            });
            const bodyTxt = await gfResp.text();
            report.gymfit.ok = gfResp.ok;
            report.gymfit.status = gfResp.status;
            report.gymfit.endpoint = testUrl.replace("https://api.gymfit-api.com", "");
            if (gfResp.ok) {
              delete report.gymfit.error;
              break;
            }
            report.gymfit.error = bodyTxt.slice(0, 220);
          } catch (err) {
            report.gymfit.ok = false;
            report.gymfit.error = err.message;
          }
        }
      }

      return jsonResp(report, 200);
    }

    // 2. GYMFIT API V2 : GET /gymfit/* (normalisation auto q -> query + cache 14 jours)
    if (path.startsWith("/gymfit/") && request.method === "GET") {
      const gymfitKey = (env.GYMFIT_API_KEY || "").trim();
      if (!gymfitKey) {
        return jsonResp({ error: "Secret GYMFIT_API_KEY manquant dans Cloudflare" }, 500);
      }

      const subPath = path.replace(/^\/gymfit/, "");
      if (subPath.includes("..")) return jsonResp({ error: "Chemin invalide" }, 400);

      const params = new URLSearchParams(url.search);
      if (subPath === "/exercises/search" && params.has("q") && !params.has("query")) {
        params.set("query", params.get("q"));
        params.delete("q");
      }

      const buildTarget = (p) => {
        const qs = p.toString();
        return `https://api.gymfit-api.com/v2${subPath}${qs ? `?${qs}` : ""}`;
      };

      const gfHeaders = {
        "X-API-Key": gymfitKey,
        Accept: "application/json, image/svg+xml, text/plain",
      };

      let resp = await proxyWithCache(buildTarget(params), {
        headers: gfHeaders,
        ttlSeconds: 1209600,
        corsHeaders,
        ctx,
      });

      if (resp.status === 400 && (params.has("limit") || params.has("view"))) {
        const fallbackParams = new URLSearchParams(params);
        if (subPath === "/exercises/search") fallbackParams.delete("limit");
        if (subPath.endsWith("/heatmap")) fallbackParams.delete("view");
        resp = await proxyWithCache(buildTarget(fallbackParams), {
          headers: gfHeaders,
          ttlSeconds: 1209600,
          corsHeaders,
          ctx,
        });
      }

      return resp;
    }

    // 3. ANATOME (Open Source, 0 clé) : GET /anatomy/* (cache 30 jours)
    if (path.startsWith("/anatomy/") && request.method === "GET") {
      const subPath = path.replace(/^\/anatomy/, "");
      if (subPath.includes("..")) return jsonResp({ error: "Chemin invalide" }, 400);

      const targetUrl = `https://api.anatome.dev${subPath}${url.search}`;
      return proxyWithCache(targetUrl, {
        headers: {
          Accept: "image/svg+xml, application/json, text/plain",
          "User-Agent": "Kinetiks-PWA/2.0",
        },
        ttlSeconds: 2592000,
        corsHeaders: { ...corsHeaders, "X-Anatomy-Source": "anatome" },
        ctx,
      });
    }

    // 4. GEMINI IA : POST / ou POST /gemini
    if ((path === "/" || path === "/gemini") && request.method === "POST") {
      const geminiKey = (env.GEMINI_API_KEY || "").trim();
      if (!geminiKey) {
        return jsonResp({ error: "Secret GEMINI_API_KEY manquant dans Cloudflare" }, 500);
      }
      try {
        const rawBody = await request.text();
        if (rawBody.length > 8_500_000) {
          return jsonResp({ error: "Fichier trop volumineux (max ~6 Mo)" }, 413);
        }
        const body = JSON.parse(rawBody);
        const requestedModel = body.model || "gemini-flash-lite-latest";
        const payload = body.payload || body;

        const result = await callGeminiWithFallback(geminiKey, requestedModel, payload);
        return new Response(result.rawText, {
          status: result.status,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "X-Gemini-Model": result.model,
          },
        });
      } catch (err) {
        return jsonResp({ error: `Erreur Worker Gemini: ${err.message}` }, 500);
      }
    }

    return jsonResp({ error: "Route inconnue" }, 404);
  },
};

async function proxyWithCache(targetUrl, { headers, ttlSeconds, corsHeaders, ctx }) {
  const cacheKey = new Request(targetUrl, { method: "GET" });
  try {
    const cached = await caches.default.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      Object.entries(corsHeaders).forEach(([k, v]) => hitHeaders.set(k, v));
      hitHeaders.set("X-Cache", "HIT");
      return new Response(cached.body, { status: cached.status, headers: hitHeaders });
    }
  } catch (_) {}

  try {
    const upstream = await fetch(targetUrl, { method: "GET", headers });
    const contentType = upstream.headers.get("Content-Type") || "application/json";
    const bodyText = await upstream.text();
    const outHeaders = {
      ...corsHeaders,
      "Content-Type": contentType,
      "Cache-Control": upstream.ok ? `public, max-age=${ttlSeconds}` : "no-store",
      "X-Cache": "MISS",
    };

    if (upstream.ok) {
      try {
        const toCache = new Response(bodyText, {
          status: upstream.status,
          headers: {
            "Content-Type": contentType,
            "Cache-Control": `public, max-age=${ttlSeconds}`,
          },
        });
        ctx.waitUntil(caches.default.put(cacheKey, toCache));
      } catch (_) {}
    }

    return new Response(bodyText, { status: upstream.status, headers: outHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: `Erreur proxy: ${err.message}` }), {
      status: 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

async function callGeminiWithFallback(apiKey, requestedModel, payload) {
  const baseChain = ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash"];
  const models = baseChain.includes(requestedModel)
    ? [requestedModel, ...baseChain.filter((m) => m !== requestedModel)]
    : baseChain;

  let lastResult = {
    ok: false,
    status: 500,
    model: models[0],
    rawText: '{"error":"Échec Gemini"}',
    errorText: "Échec Gemini",
  };

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const resp = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(payload),
        });
        const rawText = await resp.text();
        lastResult = {
          ok: resp.ok,
          status: resp.status,
          model,
          rawText,
          errorText: rawText.slice(0, 300),
        };
        if (resp.ok) return lastResult;
        if (resp.status === 400 || resp.status === 401 || resp.status === 403) return lastResult;
        if (resp.status === 503 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 850));
          continue;
        }
        break;
      } catch (err) {
        lastResult = {
          ok: false,
          status: 502,
          model,
          rawText: JSON.stringify({ error: err.message }),
          errorText: err.message,
        };
        break;
      }
    }
  }
  return lastResult;
}
