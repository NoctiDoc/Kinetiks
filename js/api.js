import { WORKER_URL, CACHE_TTL } from "./config.js";
import { getState } from "./store.js";

const CACHE_PREFIX = "kinetiks_cache_v1_";
const inflight = new Map();

export function getWorkerBaseUrl() {
  const custom = (getState().settings?.workerUrl || "").trim().replace(/\/+$/, "");
  return custom || WORKER_URL;
}

function buildHeaders(extra = {}) {
  const crewCode = (getState().crew?.code || "").trim();
  const headers = {
    "X-Kinetiks-Client": "pwa-v1",
    ...extra,
  };
  if (crewCode) headers["X-Crew-Code"] = crewCode;
  return headers;
}

function readLocalCache(key, ttlMs) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const item = JSON.parse(raw);
    if (Date.now() - item.ts > ttlMs) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return item.data;
  } catch {
    return null;
  }
}

function writeLocalCache(key, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Quota localStorage plein : on ignore sans bloquer
  }
}

export async function testWorkerConnection() {
  const resp = await fetch(`${getWorkerBaseUrl()}/test`, {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  const data = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
  if (!resp.ok) {
    throw new Error(data.error || `Erreur Worker HTTP ${resp.status}`);
  }
  return data;
}

export async function askGemini(promptText, { systemPrompt = "", inlineFile = null, model = "gemini-flash-lite-latest" } = {}) {
  const parts = [];
  if (systemPrompt) parts.push({ text: systemPrompt + "\n\n" + promptText });
  else parts.push({ text: promptText });

  if (inlineFile?.base64 && inlineFile?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: inlineFile.mimeType,
        data: inlineFile.base64,
      },
    });
  }

  const resp = await fetch(`${getWorkerBaseUrl()}/gemini`, {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      model,
      payload: {
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 1200 },
      },
    }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error?.message || data.error || `Gemini indisponible (HTTP ${resp.status})`);
  }

  const text =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("\n").trim() ||
    "Aucune réponse reçue.";

  return {
    text,
    model: resp.headers.get("X-Gemini-Model") || model,
  };
}

export async function searchGymFitExercises(query, limit = 8) {
  const cleanQ = String(query || "").trim();
  if (!cleanQ) return { items: [], source: "empty" };

  const cacheKey = `gf_search_${cleanQ.toLowerCase()}_${limit}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.gymfitMs);
  if (cached) return { items: cached, source: "Cache local (14j)" };

  if (inflight.has(cacheKey)) return inflight.get(cacheKey);

  const req = (async () => {
    const urls = [
      `${getWorkerBaseUrl()}/gymfit/exercises/search?q=${encodeURIComponent(cleanQ)}&limit=${limit}`,
      `${getWorkerBaseUrl()}/gymfit/exercises?search=${encodeURIComponent(cleanQ)}&limit=${limit}`,
    ];
    let lastErr = null;
    for (const url of urls) {
      try {
        const resp = await fetch(url, { headers: buildHeaders({ Accept: "application/json" }) });
        if (!resp.ok) {
          lastErr = new Error(`GymFit HTTP ${resp.status}`);
          continue;
        }
        const json = await resp.json();
        const items = Array.isArray(json) ? json : json.data || json.exercises || json.results || [];
        writeLocalCache(cacheKey, items);
        return {
          items,
          source: resp.headers.get("X-Cache") === "HIT" ? "Cloudflare Cache" : "GymFit v2 Live",
        };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("Recherche GymFit indisponible");
  })().finally(() => inflight.delete(cacheKey));

  inflight.set(cacheKey, req);
  return req;
}

export async function fetchGymFitHeatmapSvg(exerciseIdOrSlug) {
  if (!exerciseIdOrSlug) return null;
  const cacheKey = `gf_hm_${exerciseIdOrSlug}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.gymfitMs);
  if (cached) return { svg: cached, source: "Cache local (14j)" };

  const url = `${getWorkerBaseUrl()}/gymfit/exercises/${encodeURIComponent(
    exerciseIdOrSlug
  )}/heatmap?target=F59E0B&secondary=78350F&view=both`;

  const resp = await fetch(url, { headers: buildHeaders({ Accept: "image/svg+xml, text/plain" }) });
  if (!resp.ok) return null;
  const svg = await resp.text();
  if (!svg.includes("<svg")) return null;
  writeLocalCache(cacheKey, svg);
  return {
    svg,
    source: resp.headers.get("X-Cache") === "HIT" ? "Cloudflare Cache" : "GymFit v2 Live",
  };
}

export async function fetchAnatomeSvg(musclesQuery) {
  const cacheKey = `anatome_${musclesQuery}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.anatomyMs);
  if (cached) return { svg: cached, source: "Cache local (30j)" };

  try {
    const url = `${getWorkerBaseUrl()}/anatomy/svg?${musclesQuery}`;
    const resp = await fetch(url, { headers: buildHeaders({ Accept: "image/svg+xml" }) });
    if (!resp.ok) return null;
    const svg = await resp.text();
    if (!svg.includes("<svg")) return null;
    writeLocalCache(cacheKey, svg);
    return { svg, source: "Anatome Open Source" };
  } catch {
    return null;
  }
}
