import { OPEN_MEDIA, CACHE_TTL } from "./config.js";
import { readLocalCache, writeLocalCache } from "./api.js";
import { findLocalExercise } from "./exercises-db.js";

// 1. Photos séquentielles Départ (0.jpg) & Contraction (1.jpg) depuis free-exercise-db (GitHub CDN, 0 clé)
export function getFreeExercisePhotoUrls(exercise) {
  const local = findLocalExercise(exercise?.id) || findLocalExercise(exercise?.name);
  const folder = exercise?.freeDbId || local?.freeDbId || "";
  if (!folder) return [];
  return [
    `${OPEN_MEDIA.freeExerciseDbBase}/${folder}/0.jpg`,
    `${OPEN_MEDIA.freeExerciseDbBase}/${folder}/1.jpg`,
  ];
}

// 2. GIF animé depuis ExerciseDB V1 Open Source (oss.exercisedb.dev, 0 clé, cache 14j)
export async function fetchOpenExerciseGif(queryText) {
  const q = String(queryText || "").trim().toLowerCase();
  if (!q) return null;

  const cacheKey = `oss_gif_${q}`;
  const cached = readLocalCache(cacheKey, CACHE_TTL.mediaMs);
  if (cached) return cached;

  const urls = [
    `${OPEN_MEDIA.exerciseDbApiBase}/exercises/search?q=${encodeURIComponent(q)}&limit=3`,
    `${OPEN_MEDIA.exerciseDbApiBase}/exercises?search=${encodeURIComponent(q)}&limit=3`,
  ];

  for (const url of urls) {
    try {
      const resp = await fetch(url, { headers: { Accept: "application/json" } });
      if (!resp.ok) continue;
      const json = await resp.json();
      const arr = Array.isArray(json) ? json : json.data?.exercises || json.data || json.exercises || [];
      const hit = arr.find((x) => x.gifUrl || x.gif_url || x.imageUrl);
      if (hit) {
        const result = {
          gifUrl: hit.gifUrl || hit.gif_url || hit.imageUrl,
          title: hit.name || q,
          source: "ExerciseDB Open Source",
        };
        writeLocalCache(cacheKey, result);
        return result;
      }
    } catch {}
  }

  return null;
}

// Sécurisation basique d'un SVG renvoyé par un serveur tiers
export function sanitizeSvg(svgText) {
  if (!svgText || !svgText.includes("<svg")) return "";
  return svgText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "");
}
