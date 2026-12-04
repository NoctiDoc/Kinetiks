import { WORKER_URL, CACHE_TTL } from "./config.js";
import { getState } from "./store.js";
import { normalizeMuscleKey } from "./exercises-db.js";

const CACHE_PREFIX = "kinetiks_cache_v2_";
const inflight = new Map();

export function getWorkerBaseUrl() {
  const custom = (getState().settings?.workerUrl || "").trim().replace(/\/+$/, "");
  return custom || WORKER_URL;
}

function buildHeaders(extra = {}) {
  const crewCode = (getState().crew?.code || "").trim();
  const headers = {
    "X-Kinetiks-Client": "pwa-v2",
    ...extra,
  };
  if (crewCode) headers["X-Crew-Code"] = crewCode;
  return headers;
}

export function readLocalCache(key, ttlMs) {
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

export function writeLocalCache(key, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ ts: Date.now(), data }));
  } catch {}
}

function extractArray(json) {
  if (Array.isArray(json)) return json;
  if (!json || typeof json !== "object") return [];
  return json.data || json.exercises || json.results || json.items || json.alternatives || [];
}

export function normalizeGymFitItem(it) {
  const rawPrimary = Array.isArray(it.primary_muscles)
    ? it.primary_muscles
    : [it.primary_muscle || it.target || it.muscle || it.bodyPart].filter(Boolean);
  const rawSecondary = Array.isArray(it.secondary_muscles)
    ? it.secondary_muscles
    : Array.isArray(it.secondaryMuscles)
    ? it.secondaryMuscles
    : [];

  const primary = [...new Set(rawPrimary.map(normalizeMuscleKey).filter(Boolean))];
  const secondary = [...new Set(rawSecondary.map(normalizeMuscleKey).filter(Boolean))];

  return {
    id: String(it.slug || it.id || it.name || Date.now()),
    slug: String(it.slug || it.id || ""),
    name: it.name || it.title || "Exercice",
    gymfitQuery: it.name || it.slug || "",
    equipment: String(it.equipment || it.equipment_type || "").toLowerCase(),
    difficulty: it.difficulty || it.level || "",
    rawMuscle: rawPrimary.join(", "),
    primary: primary.length ? primary : ["chest"],
    secondary,
    instructions: Array.isArray(it.instructions)
      ? it.instructions
      : Array.isArray(it.steps)
      ? it.steps
      : [],
    tips: Array.isArray(it.tips) ? it.tips : Array.isArray(it.form_tips) ? it.form_tips : [],
    mistakes: Array.isArray(it.common_mistakes)
      ? it.common_mistakes
      : Array.isArray(it.mistakes)
      ? it.mistakes
      : [],
    alternatives: Array.isArray(it.alternatives) ? it.alternatives : [],
  };
}

export async function testWorkerConnection() {
  const resp = await fetch(`${getWorkerBaseUrl()}/test`, {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({}),
  });
  const data = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
  if (!resp.ok) throw new Error(data.error || `Erreur Worker HTTP ${resp.status}`);
  return data;
}

export async function askGemini(
  promptText,
  { systemPrompt = "", inlineFile = null, model = "gemini-flash-lite-latest" } = {}
) {
  const parts = [];
  if (systemPrompt) parts.push({ text: systemPrompt + "\n\n" + promptText });
  else parts.push({ text: promptText });

  if (inlineFile?.base64 && inlineFile?.mimeType) {
    parts.push({ inlineData: { mimeType: inlineFile.mimeType, data: inlineFile.base64 } });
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

  return { text, model: resp.headers.get("X-Gemini-Model") || model };
}

// Recherche GymFit API v2 (utilise ?query= officiellement validé + filtres muscle/équipement)
export async function searchGymFitExercises(query = "", { muscle = "", equipment = "", limit = 16 } = {}) {
  const cleanQ = String(query || "").trim();
  const cacheKey = `gf_s_${cleanQ.toLowerCase()}_${muscle}_${equipment}_${limit}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.gymfitMs);
  if (cached) return { items: cached, source: "Cache local (14j)" };

  if (inflight.has(cacheKey)) return inflight.get(cacheKey);

  const req = (async () => {
    const base = getWorkerBaseUrl();
    const urls = [];

    if (cleanQ) {
      const p = new URLSearchParams({ query: cleanQ });
      if (muscle) p.set("muscle", muscle);
      if (equipment) p.set("equipment", equipment);
      urls.push(`${base}/gymfit/exercises/search?${p.toString()}`);
      urls.push(`${base}/gymfit/exercises/search?query=${encodeURIComponent(cleanQ)}`);
    } else {
      const p = new URLSearchParams({ limit: String(limit) });
      if (muscle) p.set("muscle", muscle);
      if (equipment) p.set("equipment", equipment);
      urls.push(`${base}/gymfit/exercises?${p.toString()}`);
      if (muscle) urls.push(`${base}/gymfit/exercises/search?query=${encodeURIComponent(muscle)}`);
    }

    let lastErr = null;
    for (const url of urls) {
      try {
        const resp = await fetch(url, { headers: buildHeaders({ Accept: "application/json" }) });
        if (!resp.ok) {
          lastErr = new Error(`GymFit HTTP ${resp.status}`);
          continue;
        }
        const json = await resp.json();
        let items = extractArray(json).map(normalizeGymFitItem);
        if (equipment) {
          const filtered = items.filter((x) => x.equipment.includes(equipment.toLowerCase()));
          if (filtered.length) items = filtered;
        }
        items = items.slice(0, limit);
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

export async function fetchGymFitExerciseDetails(slugOrId) {
  if (!slugOrId) return null;
  const cacheKey = `gf_det_${slugOrId}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.gymfitMs);
  if (cached) return cached;

  try {
    const resp = await fetch(
      `${getWorkerBaseUrl()}/gymfit/exercises/${encodeURIComponent(slugOrId)}`,
      { headers: buildHeaders({ Accept: "application/json" }) }
    );
    if (!resp.ok) return null;
    const json = await resp.json();
    const raw = json.data || json.exercise || json;
    if (!raw || typeof raw !== "object") return null;
    const norm = normalizeGymFitItem(raw);
    writeLocalCache(cacheKey, norm);
    return norm;
  } catch {
    return null;
  }
}

export async function fetchGymFitHeatmapSvg(slugOrId) {
  if (!slugOrId) return null;
  const cacheKey = `gf_hm_${slugOrId}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.gymfitMs);
  if (cached) return { svg: cached, source: "Cache local (14j)" };

  const urls = [
    `${getWorkerBaseUrl()}/gymfit/exercises/${encodeURIComponent(slugOrId)}/heatmap?target=F59E0B&secondary=92400E&view=both`,
    `${getWorkerBaseUrl()}/gymfit/exercises/${encodeURIComponent(slugOrId)}/heatmap?target=F59E0B&secondary=92400E`,
    `${getWorkerBaseUrl()}/gymfit/exercises/${encodeURIComponent(slugOrId)}/heatmap`,
  ];

  for (const url of urls) {
    try {
      const resp = await fetch(url, { headers: buildHeaders({ Accept: "image/svg+xml, text/plain" }) });
      if (!resp.ok) continue;
      const svg = await resp.text();
      if (svg.includes("<svg")) {
        writeLocalCache(cacheKey, svg);
        return {
          svg,
          source: resp.headers.get("X-Cache") === "HIT" ? "Cloudflare Cache" : "GymFit v2 Live",
        };
      }
    } catch {}
  }
  return null;
}

// Bouton « Machine occupée ? » : alternatives GymFit v2 par slug ou par muscle cible
export async function fetchGymFitAlternatives(slugOrId, muscleQuery = "") {
  const results = [];

  if (slugOrId) {
    const cacheKey = `gf_alt_${slugOrId}`;
    const cached = readLocalCache(cacheKey, CACHE_TTL.gymfitMs);
    if (cached) return { items: cached, source: "Cache local (14j)" };

    try {
      const resp = await fetch(
        `${getWorkerBaseUrl()}/gymfit/exercises/${encodeURIComponent(slugOrId)}/alternatives`,
        { headers: buildHeaders({ Accept: "application/json" }) }
      );
      if (resp.ok) {
        const json = await resp.json();
        const items = extractArray(json).map(normalizeGymFitItem);
        if (items.length) {
          writeLocalCache(cacheKey, items);
          return { items, source: "GymFit v2 Alternatives" };
        }
      }
    } catch {}
  }

  if (muscleQuery) {
    try {
      const search = await searchGymFitExercises(muscleQuery, { limit: 8 });
      if (search.items.length) return { items: search.items, source: search.source };
    } catch {}
  }

  return { items: results, source: "Local" };
}

// Anatome Open Source (via Cloudflare /anatomy/*) pour la carte globale multi-couleurs
export async function fetchAnatomeRecoverySvg(scores) {
  const high = [];
  const med = [];
  const low = [];
  const mapAnatome = {
    chest: "chest",
    back: "lats",
    traps: "traps",
    shoulders: "shoulders",
    biceps: "biceps",
    triceps: "triceps",
    forearms: "forearms",
    abs: "abs",
    quads: "quads",
    hamstrings: "hamstrings",
    glutes: "glutes",
    calves: "calves",
  };

  Object.entries(scores || {}).forEach(([k, v]) => {
    const m = mapAnatome[k];
    if (!m) return;
    if (v >= 70) high.push(m);
    else if (v >= 35) med.push(m);
    else if (v >= 12) low.push(m);
  });

  const primaryList = high.length ? high : med.length ? med : ["chest", "back"];
  const secondaryList = high.length ? med : low;

  const qs = new URLSearchParams({
    primary: primaryList.join(","),
    secondary: secondaryList.join(","),
    primaryColor: "EF4444",
    secondaryColor: "F59E0B",
    theme: "dark",
  }).toString();

  const cacheKey = `anatome_${qs}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.anatomyMs);
  if (cached) return { svg: cached, source: "Anatome (Cache 30j)" };

  const endpoints = [
    `${getWorkerBaseUrl()}/anatomy/v1/body?${qs}`,
    `${getWorkerBaseUrl()}/anatomy/svg?${qs}`,
  ];

  for (const url of endpoints) {
    try {
      const resp = await fetch(url, { headers: buildHeaders({ Accept: "image/svg+xml" }) });
      if (!resp.ok) continue;
      const text = await resp.text();
      if (text.includes("<svg")) {
        writeLocalCache(cacheKey, text);
        return { svg: text, source: "Anatome Open Source" };
      }
    } catch {}
  }
  return null;
}
