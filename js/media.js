// ============================================================================
// Kinetiks Pro — Moteur Médias 100 % Open Source (0 clé API)
// - free-exercise-db via jsDelivr (catalogue 873 exos mis en cache 30j + boucle 0.jpg <-> 1.jpg)
// - Mode optionnel GIFs dessin via oss.exercisedb.dev (filtrage strict + repli instantané)
// - 1 seul timer global pour la boucle synchronisée + repli SVG muscle garanti
// ============================================================================

import { MUSCLE_GROUPS, WORKOUT_PROGRAM } from './data.js';

const FREE_DB_CATALOG_URL = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json';
const FREE_DB_IMG_BASE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises';
const OSS_GIF_API_BASE = 'https://oss.exercisedb.dev/api/v1/exercises/search';

const CATALOG_LS_KEY = 'kinetiks_freedb_catalog_v1';
const GIF_CACHE_LS_KEY = 'kinetiks_gif_cache_v1';
const CATALOG_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours

let catalogList = null;
let catalogById = null;
let catalogPromise = null;
let gifCache = {};
let globalFrame = 0;
let loopTimer = null;

try {
  const savedGifs = localStorage.getItem(GIF_CACHE_LS_KEY);
  if (savedGifs) gifCache = JSON.parse(savedGifs) || {};
} catch {
  gifCache = {};
}

// ----------------------------------------------------------------------------
// 1 seul timer global pour toutes les boucles 0.jpg <-> 1.jpg de la page
// ----------------------------------------------------------------------------
export function startGlobalMediaLoop() {
  if (loopTimer) return;
  loopTimer = setInterval(() => {
    globalFrame = globalFrame === 0 ? 1 : 0;
    const boxes = document.querySelectorAll('.media-loop-box[data-loop="oss"]');
    for (let i = 0; i < boxes.length; i++) {
      boxes[i].setAttribute('data-frame', String(globalFrame));
    }
  }, 1150);
}

// ----------------------------------------------------------------------------
// Chargement & cache 30 jours du catalogue open source (873 exercices)
// ----------------------------------------------------------------------------
function buildOfflineCatalogFallback() {
  const items = [];
  const seen = new Set();
  for (const session of WORKOUT_PROGRAM) {
    for (const ex of session.exercises) {
      for (const k of ['A', 'B', 'C']) {
        const v = ex.variants[k];
        if (!v || seen.has(v.freeDbId)) continue;
        seen.add(v.freeDbId);
        const primaryFreeDb = [];
        for (const mk of ex.primaryMuscles || []) {
          const mg = MUSCLE_GROUPS[mk];
          if (mg) primaryFreeDb.push(...mg.freeDbMuscles);
        }
        items.push({
          id: v.freeDbId,
          name: v.name,
          equipment: v.equipment,
          primaryMuscles: primaryFreeDb.length ? primaryFreeDb : ['chest'],
          images: [`${v.freeDbId}/0.jpg`, `${v.freeDbId}/1.jpg`]
        });
      }
    }
  }
  return items;
}

function indexCatalog(list) {
  catalogList = list;
  catalogById = new Map();
  for (const item of list) {
    if (item && item.id) catalogById.set(item.id, item);
  }
}

export function getCatalogSync() {
  if (catalogList) return catalogList;
  try {
    const raw = localStorage.getItem(CATALOG_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.data) && parsed.data.length > 0) {
        indexCatalog(parsed.data);
        return catalogList;
      }
    }
  } catch {}
  return buildOfflineCatalogFallback();
}

export async function ensureCatalogLoaded() {
  if (catalogList && catalogList.length > 200) return catalogList;
  if (catalogPromise) return catalogPromise;

  // Vérifie cache localStorage (30j)
  try {
    const raw = localStorage.getItem(CATALOG_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.data) && (Date.now() - parsed.ts) < CATALOG_TTL_MS) {
        indexCatalog(parsed.data);
        return catalogList;
      }
    }
  } catch {}

  catalogPromise = fetch(FREE_DB_CATALOG_URL)
    .then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then((json) => {
      if (!Array.isArray(json)) throw new Error('Catalogue invalide');
      const compact = json.map((item) => ({
        id: item.id,
        name: item.name,
        equipment: item.equipment || 'body only',
        primaryMuscles: Array.isArray(item.primaryMuscles) ? item.primaryMuscles : [],
        secondaryMuscles: Array.isArray(item.secondaryMuscles) ? item.secondaryMuscles : [],
        images: Array.isArray(item.images) ? item.images : [`${item.id}/0.jpg`, `${item.id}/1.jpg`]
      }));
      indexCatalog(compact);
      try {
        localStorage.setItem(CATALOG_LS_KEY, JSON.stringify({ ts: Date.now(), data: compact }));
      } catch {}
      return catalogList;
    })
    .catch(() => {
      const fb = getCatalogSync();
      indexCatalog(fb);
      return catalogList;
    })
    .finally(() => {
      catalogPromise = null;
    });

  return catalogPromise;
}

function normalizeStr(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Résout un ID free-exercise-db contre le catalogue live (zéro doublon avec siblingIds)
export function resolveFreeDbEntry(variant, primaryMuscleKey = 'chest', excludeIds = new Set()) {
  const id = variant?.freeDbId;
  if (catalogById && id && catalogById.has(id)) {
    return catalogById.get(id);
  }
  if (catalogList && catalogList.length > 200) {
    const queryTokens = normalizeStr(variant?.searchKey || variant?.name || id).split(' ').filter((w) => w.length > 2);
    const allowedMuscles = new Set(MUSCLE_GROUPS[primaryMuscleKey]?.freeDbMuscles || []);
    let best = null;
    let bestScore = -1;

    for (const item of catalogList) {
      if (excludeIds.has(item.id)) continue;
      const hay = normalizeStr(`${item.name} ${item.id} ${item.equipment}`);
      let score = 0;
      for (const tok of queryTokens) {
        if (hay.includes(tok)) score += 3;
      }
      if (item.primaryMuscles?.some((m) => allowedMuscles.has(m))) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    if (best && bestScore >= 4) return best;
  }

  return {
    id: id || 'Incline_Dumbbell_Press',
    images: [`${id || 'Incline_Dumbbell_Press'}/0.jpg`, `${id || 'Incline_Dumbbell_Press'}/1.jpg`]
  };
}

export function getFreeDbImageUrls(variant, primaryMuscleKey = 'chest', excludeIds = new Set()) {
  const entry = resolveFreeDbEntry(variant, primaryMuscleKey, excludeIds);
  const img0 = entry.images?.[0] || `${entry.id}/0.jpg`;
  const img1 = entry.images?.[1] || img0;
  return {
    id: entry.id,
    url0: `${FREE_DB_IMG_BASE}/${img0}`,
    url1: `${FREE_DB_IMG_BASE}/${img1}`
  };
}

// ----------------------------------------------------------------------------
// Mode optionnel GIFs Dessin via oss.exercisedb.dev (filtrage strict, 0 clé)
// ----------------------------------------------------------------------------
const STOP_WORDS = new Set(['the', 'and', 'with', 'for', 'one', 'arm', 'machine', 'seated', 'standing']);

function isStrictGifMatch(query, candidateName) {
  const qTokens = normalizeStr(query).split(' ').filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  const cNorm = normalizeStr(candidateName);
  if (!qTokens.length) return true;
  let hits = 0;
  for (const tok of qTokens) {
    if (cNorm.includes(tok)) hits++;
  }
  return hits >= Math.max(1, Math.ceil(qTokens.length * 0.5));
}

export async function fetchOssGifUrl(variant) {
  const query = variant?.gifQuery || variant?.searchKey || variant?.name || '';
  const cacheKey = normalizeStr(query);
  if (!cacheKey) return null;

  if (gifCache[cacheKey] !== undefined) {
    return gifCache[cacheKey];
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${OSS_GIF_API_BASE}?q=${encodeURIComponent(query)}&limit=8`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const payload = await res.json();
    const list = payload?.data?.exercises || payload?.data || payload?.exercises || [];
    const match = Array.isArray(list)
      ? list.find((item) => item?.gifUrl && isStrictGifMatch(query, item.name || ''))
      : null;

    const gifUrl = match?.gifUrl || null;
    gifCache[cacheKey] = gifUrl;
    try {
      localStorage.setItem(GIF_CACHE_LS_KEY, JSON.stringify(gifCache));
    } catch {}
    return gifUrl;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// Vignette SVG de repli par muscle (garantit zéro icône [?] cassée)
// ----------------------------------------------------------------------------
export function renderMuscleFallbackHTML(muscleKey = 'chest', label = '') {
  const mg = MUSCLE_GROUPS[muscleKey] || MUSCLE_GROUPS.chest;
  return `
    <div class="media-fallback">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6.5 6.5v11"/><path d="M17.5 6.5v11"/><path d="M3.5 9v6"/><path d="M20.5 9v6"/><path d="M6.5 12h11"/>
      </svg>
      <span>${label || mg.label}</span>
    </div>
  `;
}

// Génère le markup d'aperçu média (Boucle OSS ou GIF Dessin + repli automatique)
export function renderExerciseMediaHTML(variant, primaryMuscleKey = 'chest', mediaMode = 'oss-loop', excludeIds = new Set()) {
  const { url0, url1 } = getFreeDbImageUrls(variant, primaryMuscleKey, excludeIds);
  const mgLabel = MUSCLE_GROUPS[primaryMuscleKey]?.label || 'Exercice';
  const gifQuery = variant?.gifQuery || variant?.searchKey || variant?.name || '';
  const cachedGif = mediaMode === 'gif-draw' ? gifCache[normalizeStr(gifQuery)] : null;

  if (mediaMode === 'gif-draw' && cachedGif) {
    return `
      <div class="media-loop-box" data-loop="gif" data-gif-query="${escapeAttr(gifQuery)}" data-fallback0="${escapeAttr(url0)}" data-fallback1="${escapeAttr(url1)}" data-muscle="${escapeAttr(primaryMuscleKey)}">
        <img class="frame-0" src="${escapeAttr(cachedGif)}" alt="${escapeAttr(variant.name)}" loading="lazy" decoding="async" data-media-img="gif">
      </div>
    `;
  }

  return `
    <div class="media-loop-box" data-loop="oss" data-frame="${globalFrame}" data-want-gif="${mediaMode === 'gif-draw' ? '1' : '0'}" data-gif-query="${escapeAttr(gifQuery)}" data-muscle="${escapeAttr(primaryMuscleKey)}">
      <img class="frame-0" src="${escapeAttr(url0)}" alt="${escapeAttr(variant.name)}" loading="lazy" decoding="async" data-media-img="0">
      <img class="frame-1" src="${escapeAttr(url1)}" alt="" loading="lazy" decoding="async" data-media-img="1">
    </div>
  `;
}

// Attache les replis propres sur erreur image & charge les GIFs dessin si mode actif
export function hydrateMediaBoxes(rootEl, mediaMode = 'oss-loop') {
  if (!rootEl) return;
  const boxes = rootEl.querySelectorAll('.media-loop-box');

  boxes.forEach((box) => {
    const muscleKey = box.dataset.muscle || 'chest';
    const imgs = box.querySelectorAll('img');

    imgs.forEach((img) => {
      if (img.dataset.bound) return;
      img.dataset.bound = '1';
      img.addEventListener('error', () => {
        if (img.dataset.mediaImg === 'gif' && box.dataset.fallback0) {
          // Repli immédiat GIF -> free-exercise-db
          box.dataset.loop = 'oss';
          box.dataset.frame = String(globalFrame);
          box.innerHTML = `
            <img class="frame-0" src="${escapeAttr(box.dataset.fallback0)}" alt="" loading="lazy" data-media-img="0">
            <img class="frame-1" src="${escapeAttr(box.dataset.fallback1 || box.dataset.fallback0)}" alt="" loading="lazy" data-media-img="1">
          `;
          hydrateMediaBoxes(box.parentElement, 'oss-loop');
          return;
        }
        if (img.dataset.mediaImg === '1') {
          img.style.display = 'none';
          return;
        }
        // Repli final : vignette SVG muscle propre
        box.innerHTML = renderMuscleFallbackHTML(muscleKey);
      });
    });

    if (mediaMode === 'gif-draw' && box.dataset.wantGif === '1' && !box.dataset.gifRequested) {
      box.dataset.gifRequested = '1';
      const q = box.dataset.gifQuery || '';
      const f0 = box.querySelector('img.frame-0')?.src || '';
      const f1 = box.querySelector('img.frame-1')?.src || f0;
      fetchOssGifUrl({ gifQuery: q }).then((gifUrl) => {
        if (!gifUrl || !document.body.contains(box)) return;
        box.dataset.loop = 'gif';
        box.dataset.fallback0 = f0;
        box.dataset.fallback1 = f1;
        box.innerHTML = `<img class="frame-0" src="${escapeAttr(gifUrl)}" alt="" loading="lazy" data-media-img="gif">`;
        hydrateMediaBoxes(box.parentElement, 'gif-draw');
      });
    }
  });
}

// ----------------------------------------------------------------------------
// Recherche dans le catalogue 873 exercices pour la modale d'édition ✎
// ----------------------------------------------------------------------------
export function searchCatalogByMuscle(muscleKey, query = '', excludeIds = new Set(), limit = 40) {
  const list = getCatalogSync();
  const allowedMuscles = new Set(MUSCLE_GROUPS[muscleKey]?.freeDbMuscles || []);
  const qNorm = normalizeStr(query);
  const qTokens = qNorm ? qNorm.split(' ').filter(Boolean) : [];

  const results = [];
  for (const item of list) {
    if (!item || !item.id || excludeIds.has(item.id)) continue;

    const matchesMuscle =
      muscleKey === 'all' ||
      (item.primaryMuscles || []).some((m) => allowedMuscles.has(m)) ||
      (item.secondaryMuscles || []).some((m) => allowedMuscles.has(m));

    if (!matchesMuscle) continue;

    if (qTokens.length > 0) {
      const hay = normalizeStr(`${item.name} ${item.equipment} ${(item.primaryMuscles || []).join(' ')}`);
      const allHit = qTokens.every((t) => hay.includes(t));
      if (!allHit) continue;
    }

    const isPrimary = (item.primaryMuscles || []).some((m) => allowedMuscles.has(m));
    results.push({ ...item, _priority: isPrimary ? 2 : 1 });
  }

  results.sort((a, b) => b._priority - a._priority || a.name.localeCompare(b.name));
  return results.slice(0, limit);
}

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
