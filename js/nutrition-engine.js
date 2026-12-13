// ============================================================================
// Kinetiks Pro — Moteur Nutritionnel 100 % Open Source (0 clé API)
// - Parseur déterministe français hors-ligne contre 60 aliments CIQUAL
// - Open Food Facts (code-barres + recherche texte, 0 clé)
// - Scanner caméra html5-qrcode chargé à la demande
// - Calculs macros & adhérence 7 jours
// ============================================================================

import { CIQUAL_FOODS } from './data.js';
import {
  toDateKey,
  getLatestVisbodyPair,
  isTrainingDate,
  computeNutritionTargets
} from './engine.js';

const HTML5_QRCODE_CDN = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
const OFF_PRODUCT_API = 'https://world.openfoodfacts.org/api/v2/product/';
const OFF_SEARCH_API = 'https://world.openfoodfacts.org/cgi/search.pl';

let activeQrScanner = null;
let qrScriptPromise = null;

function normFr(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9.,%\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scaleFoodMacros(foodPer100g, grams) {
  const g = Math.max(0, Number(grams) || 0);
  const f = g / 100;
  const p = Math.round((Number(foodPer100g.p) || 0) * f * 10) / 10;
  const c = Math.round((Number(foodPer100g.c) || 0) * f * 10) / 10;
  const fat = Math.round((Number(foodPer100g.f) || 0) * f * 10) / 10;
  const kcal = foodPer100g.kcal != null
    ? Math.round(Number(foodPer100g.kcal) * f)
    : Math.round(p * 4 + c * 4 + fat * 9);
  return { grams: Math.round(g), kcal, p, c, f: fat };
}

export function computeKcalFromMacros(p, c, f) {
  return Math.round((Number(p) || 0) * 4 + (Number(c) || 0) * 4 + (Number(f) || 0) * 9);
}

// ----------------------------------------------------------------------------
// Recherche locale dans la base CIQUAL (60 aliments)
// ----------------------------------------------------------------------------
export function searchCiqualFoods(query = '') {
  const q = normFr(query);
  if (!q) return CIQUAL_FOODS;
  const tokens = q.split(' ').filter(Boolean);
  return CIQUAL_FOODS.filter((food) => {
    const hay = normFr(`${food.name} ${food.category} ${(food.aliases || []).join(' ')}`);
    return tokens.every((t) => hay.includes(t));
  });
}

// ----------------------------------------------------------------------------
// Parseur Déterministe Français (Regex + CIQUAL) — 100 % hors-ligne
// Ex: "200g poulet, 150g riz basmati, 1 cas huile olive, 3 oeufs"
// ----------------------------------------------------------------------------
function matchCiqualFood(cleanFragment) {
  let bestFood = null;
  let bestScore = 0;

  for (const food of CIQUAL_FOODS) {
    const candidates = [normFr(food.name), ...(food.aliases || []).map(normFr)];
    for (const alias of candidates) {
      if (!alias) continue;
      if (cleanFragment === alias) {
        return food;
      }
      if (cleanFragment.includes(alias)) {
        // Privilégier l'alias le plus long/spécifique (ex: "riz basmati cru" > "riz")
        const score = alias.length * 10 + alias.split(' ').length * 5;
        if (score > bestScore) {
          bestScore = score;
          bestFood = food;
        }
      } else {
        // Match par tokens si plusieurs mots
        const aTokens = alias.split(' ').filter((w) => w.length > 2);
        if (aTokens.length >= 2 && aTokens.every((t) => cleanFragment.includes(t))) {
          const score = alias.length * 6;
          if (score > bestScore) {
            bestScore = score;
            bestFood = food;
          }
        }
      }
    }
  }
  return bestFood;
}

export function parseFrenchFoodText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { parsed: [], unmatched: [] };

  const segments = text
    .split(/(?:[,;+\n]|(?:\s+et\s+)|(?:\s+avec\s+))/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed = [];
  const unmatched = [];

  for (const seg of segments) {
    const norm = normFr(seg);
    if (!norm) continue;

    let qty = null;
    let unit = null;
    let remainder = norm;

    // 1. Poids / volume explicite : 200g, 200 g, 0.2kg, 250ml, 20cl
    const weightMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|grammes?|ml|cl|l)\b/i);
    // 2. Mesures ménagères : 1 cas, 2 cac, 2 tranches, 1 scoop, 1 pot, 1 verre, 1 poignee, 2 carres
    const measureMatch = !weightMatch && norm.match(
      /(\d+(?:[.,]\d+)?|un|une|demi|1\/2)\s*(cas|c\.?\s*a\.?\s*s\.?|cuilleres?\s+a\s+soupe|cac|c\.?\s*a\.?\s*c\.?|cuilleres?\s+a\s+cafe|tranches?|scoops?|doses?|pots?|verres?|poignees?|carres?|boites?|filets?|steaks?|boules?|gourdes?)\b/i
    );
    // 3. Nombre d'unités en début de segment : "3 oeufs", "2 bananes"
    const countMatch = !weightMatch && !measureMatch && norm.match(/^(\d+(?:[.,]\d+)?|un|une|demi|1\/2)\s+(.+)$/i);

    const parseNum = (tok) => {
      const t = String(tok || '').toLowerCase();
      if (t === 'un' || t === 'une') return 1;
      if (t === 'demi' || t === '1/2') return 0.5;
      return parseFloat(t.replace(',', '.')) || 1;
    };

    if (weightMatch) {
      qty = parseNum(weightMatch[1]);
      unit = weightMatch[2].toLowerCase();
      remainder = norm.replace(weightMatch[0], ' ').replace(/\b(de|d|du|des)\b/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (measureMatch) {
      qty = parseNum(measureMatch[1]);
      const uRaw = measureMatch[2].toLowerCase();
      if (uRaw.startsWith('cas') || uRaw.includes('soupe') || uRaw.includes('a s')) unit = 'cas';
      else if (uRaw.startsWith('cac') || uRaw.includes('cafe') || uRaw.includes('a c')) unit = 'cac';
      else if (uRaw.startsWith('tranche')) unit = 'tranche';
      else if (uRaw.startsWith('scoop') || uRaw.startsWith('dose')) unit = 'scoop';
      else if (uRaw.startsWith('pot')) unit = 'pot';
      else if (uRaw.startsWith('verre')) unit = 'verre';
      else if (uRaw.startsWith('poignee')) unit = 'poignee';
      else if (uRaw.startsWith('carre')) unit = 'carre';
      else if (uRaw.startsWith('boite')) unit = 'boite';
      else if (uRaw.startsWith('filet')) unit = 'filet';
      else if (uRaw.startsWith('steak')) unit = 'steak';
      else if (uRaw.startsWith('boule')) unit = 'boule';
      else if (uRaw.startsWith('gourde')) unit = 'gourde';
      else unit = 'unit';
      remainder = norm.replace(measureMatch[0], ' ').replace(/\b(de|d|du|des)\b/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (countMatch) {
      qty = parseNum(countMatch[1]);
      unit = 'unit';
      remainder = countMatch[2].trim();
    }

    const food = matchCiqualFood(remainder || norm);
    if (!food) {
      unmatched.push(seg);
      continue;
    }

    // Conversion quantité -> grammes
    let grams = 100;
    if (weightMatch) {
      if (unit === 'kg' || unit === 'l') grams = qty * 1000;
      else if (unit === 'cl') grams = qty * 10;
      else grams = qty; // g, gr, ml
    } else if (measureMatch || countMatch) {
      const uw = food.unitWeights || {};
      const perUnit = uw[unit] || (unit === 'cas' ? 15 : unit === 'cac' ? 5 : uw.unit || 100);
      grams = qty * perUnit;
    } else {
      grams = food.unitWeights?.unit || 100;
    }

    const scaled = scaleFoodMacros(food, grams);
    parsed.push({
      foodId: food.id,
      name: food.name,
      per100g: { kcal: food.kcal, p: food.p, c: food.c, f: food.f },
      grams: scaled.grams,
      kcal: scaled.kcal,
      p: scaled.p,
      c: scaled.c,
      f: scaled.f,
      source: 'CIQUAL',
      rawSegment: seg
    });
  }

  return { parsed, unmatched };
}

// ----------------------------------------------------------------------------
// Open Food Facts — API publique sans clé (Code-barres & Recherche texte)
// ----------------------------------------------------------------------------
function extractOffProduct(prod) {
  if (!prod) return null;
  const n = prod.nutriments || {};
  const kcal =
    Number(n['energy-kcal_100g']) ||
    Number(n['energy-kcal']) ||
    (Number(n['energy_100g']) ? Math.round(Number(n['energy_100g']) / 4.184) : 0);
  const p = Number(n.proteins_100g) || 0;
  const c = Number(n.carbohydrates_100g) || 0;
  const f = Number(n.fat_100g) || 0;

  const brand = prod.brands ? ` (${prod.brands.split(',')[0].trim()})` : '';
  const name = (prod.product_name_fr || prod.product_name || prod.generic_name_fr || 'Produit Open Food Facts').trim();

  return {
    code: prod.code || '',
    name: `${name}${brand}`,
    kcal: Math.round(kcal || (p * 4 + c * 4 + f * 9)),
    p: Math.round(p * 10) / 10,
    c: Math.round(c * 10) / 10,
    f: Math.round(f * 10) / 10,
    servingSize: prod.serving_quantity ? Number(prod.serving_quantity) : 100,
    imageUrl: prod.image_front_small_url || prod.image_small_url || ''
  };
}

export async function fetchOpenFoodFactsBarcode(barcode) {
  const clean = String(barcode || '').replace(/\D/g, '');
  if (clean.length < 6) throw new Error('Code-barres trop court.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${OFF_PRODUCT_API}${encodeURIComponent(clean)}.json`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Open Food Facts indisponible.');
    const data = await res.json();
    if (data.status !== 1 || !data.product) {
      throw new Error(`Produit ${clean} introuvable sur Open Food Facts.`);
    }
    return extractOffProduct(data.product);
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

export async function searchOpenFoodFacts(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `${OFF_SEARCH_API}?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=12&lc=fr&cc=fr&fields=code,product_name,product_name_fr,brands,nutriments,serving_quantity,image_front_small_url`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Erreur réseau Open Food Facts.');
    const data = await res.json();
    const list = Array.isArray(data.products) ? data.products : [];
    return list
      .map(extractOffProduct)
      .filter((item) => item && item.name && (item.kcal > 0 || item.p > 0 || item.c > 0 || item.f > 0));
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

// ----------------------------------------------------------------------------
// Lecteur Code-Barres Caméra html5-qrcode (lazy-load CDN open source)
// ----------------------------------------------------------------------------
function loadHtml5QrScript() {
  if (window.Html5Qrcode) return Promise.resolve();
  if (qrScriptPromise) return qrScriptPromise;
  qrScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HTML5_QRCODE_CDN;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Impossible de charger html5-qrcode (vérifiez votre connexion).'));
    document.head.appendChild(s);
  }).finally(() => {
    qrScriptPromise = null;
  });
  return qrScriptPromise;
}

export async function startBarcodeScanner(containerId, onDecoded) {
  await loadHtml5QrScript();
  await stopBarcodeScanner();

  const scanner = new window.Html5Qrcode(containerId);
  activeQrScanner = scanner;

  await scanner.start(
    { facingMode: 'environment' },
    {
      fps: 10,
      qrbox: { width: 250, height: 130 },
      aspectRatio: 1.5
    },
    async (decodedText) => {
      if (navigator.vibrate) navigator.vibrate(60);
      await stopBarcodeScanner();
      onDecoded(decodedText);
    },
    () => {}
  );
}

export async function stopBarcodeScanner() {
  if (!activeQrScanner) return;
  const inst = activeQrScanner;
  activeQrScanner = null;
  try {
    if (inst.isScanning) {
      await inst.stop();
    }
    inst.clear();
  } catch {}
}

// ----------------------------------------------------------------------------
// Totaux journaliers & Adhérence 7 jours
// ----------------------------------------------------------------------------
export function getDayNutrition(state, dateKey) {
  const day = state.nutritionDays?.[dateKey];
  if (!day) return { items: [], waterMl: 0, modeOverride: null };
  return {
    items: Array.isArray(day.items) ? day.items : [],
    waterMl: Number(day.waterMl) || 0,
    modeOverride: day.modeOverride || null
  };
}

export function computeDayTotals(dayData) {
  const items = dayData?.items || [];
  let kcal = 0;
  let p = 0;
  let c = 0;
  let f = 0;
  for (const it of items) {
    kcal += Number(it.kcal) || 0;
    p += Number(it.p) || 0;
    c += Number(it.c) || 0;
    f += Number(it.f) || 0;
  }
  return {
    kcal: Math.round(kcal),
    p: Math.round(p * 10) / 10,
    c: Math.round(c * 10) / 10,
    f: Math.round(f * 10) / 10,
    waterMl: Number(dayData?.waterMl) || 0
  };
}

export function computeAdherence7d(state, refDateKey = toDateKey()) {
  const { latest } = getLatestVisbodyPair(state);
  const baseDate = new Date(`${refDateKey}T12:00:00`);
  const days = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - offset);
    const key = toDateKey(d);
    const dayData = getDayNutrition(state, key);
    const totals = computeDayTotals(dayData);
    const training = isTrainingDate(state, key);
    const targets = computeNutritionTargets(latest, training);
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

    days.push({
      dateKey: key,
      label,
      mode: targets.mode,
      kcal: totals.kcal,
      targetKcal: targets.kcal,
      proteinG: totals.p,
      targetProteinG: targets.proteinG,
      kcalPct: targets.kcal > 0 ? Math.round((totals.kcal / targets.kcal) * 100) : 0,
      proteinPct: targets.proteinG > 0 ? Math.round((totals.p / targets.proteinG) * 100) : 0
    });
  }
  return days;
}
