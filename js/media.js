// ============================================================================
// Kinetiks Pro — Moteur Médias 100 % Open Source (0 clé API, 0 erreur CORS)
// - free-exercise-db via jsDelivr (catalogue 873 exos mis en cache 30j + boucle 0.jpg <-> 1.jpg)
// - 1 seul timer global pour la boucle synchronisée
// - Shimmer de chargement propre (zéro vignette noire) + repli SVG muscle garanti
// ============================================================================

import { MUSCLE_GROUPS, WORKOUT_PROGRAM } from './data.js';

const FREE_DB_CATALOG_URL = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json';
const FREE_DB_IMG_BASE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises';

const CATALOG_LS_KEY = 'kinetiks_freedb_catalog_v1';
const CATALOG_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours

let catalogList = null;
let catalogById = null;
let catalogPromise = null;
let globalFrame = 0;
let loopTimer = null;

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

export function renderExerciseMediaHTML(variant, primaryMuscleKey = 'chest', _mode = 'oss-loop', excludeIds = new Set()) {
  const { url0, url1 } = getFreeDbImageUrls(variant, primaryMuscleKey, excludeIds);
  const searchKey = variant?.searchKey || variant?.name || '';
  return `
    <div class="media-loop-box is-loading" data-loop="oss" data-frame="${globalFrame}" data-muscle="${escapeAttr(primaryMuscleKey)}" data-search="${escapeAttr(searchKey)}">
      <img class="frame-0" src="${escapeAttr(url0)}" alt="${escapeAttr(variant.name)}" loading="lazy" decoding="async" data-media-img="0">
      <img class="frame-1" src="${escapeAttr(url1)}" alt="" loading="lazy" decoding="async" data-media-img="1">
    </div>
  `;
}

export function hydrateMediaBoxes(rootEl) {
  if (!rootEl) return;
  const boxes = rootEl.querySelectorAll('.media-loop-box');

  boxes.forEach((box) => {
    const muscleKey = box.dataset.muscle || 'chest';
    const img0 = box.querySelector('img.frame-0');
    const img1 = box.querySelector('img.frame-1');

    if (img0 && img0.complete && img0.naturalWidth > 0) {
      box.classList.remove('is-loading');
    }

    [img0, img1].forEach((img) => {
      if (!img || img.dataset.bound) return;
      img.dataset.bound = '1';

      img.addEventListener('load', () => {
        if (img.dataset.mediaImg === '0') {
          box.classList.remove('is-loading');
        }
      });

      img.addEventListener('error', () => {
        if (img.dataset.mediaImg === '1') {
          img.style.display = 'none';
          return;
        }
        // Tentative de secours via recherche catalogue live si non déjà tenté
        if (!box.dataset.retried && catalogList && catalogList.length > 200) {
          box.dataset.retried = '1';
          const fallbackEntry = resolveFreeDbEntry({ searchKey: box.dataset.search || '' }, muscleKey);
          if (fallbackEntry && fallbackEntry.images?.[0]) {
            const newUrl0 = `${FREE_DB_IMG_BASE}/${fallbackEntry.images[0]}`;
            if (newUrl0 !== img.src) {
              img.src = newUrl0;
              if (img1 && fallbackEntry.images[1]) {
                img1.src = `${FREE_DB_IMG_BASE}/${fallbackEntry.images[1]}`;
              }
              return;
            }
          }
        }
        box.classList.remove('is-loading');
        box.innerHTML = renderMuscleFallbackHTML(muscleKey);
      });
    });
  });
}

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
