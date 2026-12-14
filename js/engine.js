// ============================================================================
// Kinetiks Pro — Moteur déterministe (Persistance IDB+LS, Biomécanique,
// Fatigue 96h, Double Progression, Corrélation Auto-Apprenante, Anti-IMC)
// ============================================================================

import {
  USER_PROFILE,
  INITIAL_VISBODY_SCANS,
  MUSCLE_GROUPS,
  MUSCLE_ORDER,
  CYCLES,
  WORKOUT_PROGRAM
} from './data.js';

const LS_KEY = 'kinetiks_pro_state_v1';
const IDB_NAME = 'kinetiks_pro_db';
const IDB_VERSION = 1;
const IDB_STORE = 'kv';
const IDB_STATE_KEY = 'appState';

// ----------------------------------------------------------------------------
// Helpers dates & nombres
// ----------------------------------------------------------------------------
export function toDateKey(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateFr(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatNumberFr(val, decimals = 1) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function roundToStep(value, step = 2.5) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const s = Number(step) > 0 ? Number(step) : 2.5;
  return Math.round(num / s) * s;
}

export function calcEpley1RM(weight, reps, rir = 0) {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  const reserve = Math.max(0, Number(rir) || 0);
  if (w <= 0 || r <= 0) return 0;
  const effectiveReps = r + reserve;
  if (effectiveReps <= 1) return Math.round(w * 10) / 10;
  return Math.round(w * (1 + effectiveReps / 30) * 10) / 10;
}

export function calcLoadForRepsAndRIR(oneRM, targetReps, targetRir = 0, step = 2.5) {
  const rm = Number(oneRM) || 0;
  const r = Math.max(1, Number(targetReps) || 1);
  const reserve = Math.max(0, Number(targetRir) || 0);
  if (rm <= 0) return 0;
  const raw = rm / (1 + (r + reserve) / 30);
  return roundToStep(raw, step || 2.5);
}

export function getCycleRirFactor(cycleKey, repMin = 10) {
  const cycle = CYCLES[cycleKey] || CYCLES.calibration;
  if (cycle.key === 'deload') return cycle.weightFactor; // 0.85 exact
  const r = Math.max(4, Number(repMin) || 10);
  const baseRir = CYCLES.calibration.targetRir; // 2
  const targetRir = cycle.targetRir ?? 2;
  // Formule Epley-RIR : W_target / W_base = (30 + R + RIR_base) / (30 + R + RIR_target)
  return (30 + r + baseRir) / (30 + r + targetRir);
}

export function getSetTargetRir(cycleKey, setIndex) {
  const cycle = CYCLES[cycleKey] || CYCLES.calibration;
  const plan = cycle.setRirPlan || [2, 2, 2, 2];
  return plan[Math.min(setIndex, plan.length - 1)];
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

// ----------------------------------------------------------------------------
// État initial 100 % propre (ZÉRO donnée fictive, uniquement les 2 Visbody réels)
// ----------------------------------------------------------------------------
export function createDefaultState() {
  return {
    version: 1,
    updatedAt: Date.now(),
    profile: { ...USER_PROFILE },
    prefs: {
      activeTab: 'accueil',
      selectedSessionId: 'S1',
      cycle: 'calibration',
      readiness: 'good', // 'good' | 'medium' | 'tired'
      showPrepPhotos: true, // true: Photos trio | false: Liste rapide
      liveViewMode: 'focus', // 'focus' | 'list'
      nutritionDate: toDateKey()
    },
    selectedVariants: {},    // { [exerciseId]: 'A' | 'B' | 'C' }
    customVariants: {},      // { [exerciseId]: { A?: {...}, B?: {...}, C?: {...} } }
    referenceWeights: {},    // { [exerciseId]: { A?: number, B?: number, C?: number } } — jamais écrasé en décharge
    learnedRatios: {},       // { [exerciseId]: { 'A->B': number, ... } }
    machineNotes: {},        // { [exerciseId]: { A?: string, B?: string, C?: string } } — réglages machines
    workouts: [],            // Séances archivées réelles uniquement
    activeWorkout: null,     // Séance Live en cours (persistée en direct)
    nutritionDays: {},       // { 'YYYY-MM-DD': { items: [], waterMl: 0, modeOverride: null | 'ON' | 'OFF' } }
    nutritionFavorites: [],  // Vide au départ (ajout 1-tap favori)
    visbodyScans: INITIAL_VISBODY_SCANS.map((s) => ({ ...s }))
  };
}

function mergeStateDefaults(raw) {
  const def = createDefaultState();
  if (!raw || typeof raw !== 'object') return def;
  return {
    ...def,
    ...raw,
    profile: { ...def.profile, ...(raw.profile || {}) },
    prefs: { ...def.prefs, ...(raw.prefs || {}) },
    selectedVariants: raw.selectedVariants || {},
    customVariants: raw.customVariants || {},
    referenceWeights: raw.referenceWeights || {},
    learnedRatios: raw.learnedRatios || {},
    machineNotes: raw.machineNotes && typeof raw.machineNotes === 'object' ? raw.machineNotes : {},
    workouts: Array.isArray(raw.workouts) ? raw.workouts : [],
    activeWorkout: raw.activeWorkout || null,
    nutritionDays: raw.nutritionDays && typeof raw.nutritionDays === 'object' ? raw.nutritionDays : {},
    nutritionFavorites: Array.isArray(raw.nutritionFavorites) ? raw.nutritionFavorites : [],
    visbodyScans: Array.isArray(raw.visbodyScans) && raw.visbodyScans.length > 0
      ? raw.visbodyScans
      : def.visbodyScans
  };
}

// ----------------------------------------------------------------------------
// Persistance IndexedDB + Miroir Synchrone localStorage (rendu 0 ms garanti)
// ----------------------------------------------------------------------------
function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const StorageEngine = {
  loadSync() {
    try {
      const str = localStorage.getItem(LS_KEY);
      if (!str) return createDefaultState();
      return mergeStateDefaults(JSON.parse(str));
    } catch {
      return createDefaultState();
    }
  },

  save(state) {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('localStorage write warning:', err);
    }
    this.writeIdb(state).catch(() => {});
  },

  async writeIdb(state) {
    const db = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, IDB_STATE_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  },

  async readIdb() {
    const db = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_STATE_KEY);
      req.onsuccess = () => { db.close(); resolve(req.result || null); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  },

  async reconcileFromIdb(currentState) {
    try {
      const idbState = await this.readIdb();
      if (!idbState) {
        await this.writeIdb(currentState);
        return null;
      }
      if ((idbState.updatedAt || 0) > (currentState.updatedAt || 0)) {
        const merged = mergeStateDefaults(idbState);
        try {
          localStorage.setItem(LS_KEY, JSON.stringify(merged));
        } catch {}
        return merged;
      }
      await this.writeIdb(currentState);
      return null;
    } catch {
      return null;
    }
  }
};

// ----------------------------------------------------------------------------
// Résolution des séances, exercices & variantes personnalisées
// ----------------------------------------------------------------------------
export function getSessionById(sessionId) {
  return WORKOUT_PROGRAM.find((s) => s.id === sessionId) || WORKOUT_PROGRAM[0];
}

export function getExerciseById(exerciseId) {
  for (const s of WORKOUT_PROGRAM) {
    const ex = s.exercises.find((e) => e.id === exerciseId);
    if (ex) return { session: s, exercise: ex };
  }
  return null;
}

export function getEffectiveVariant(state, exercise, variantKey) {
  const base = exercise.variants[variantKey] || exercise.variants.A;
  const custom = state.customVariants?.[exercise.id]?.[variantKey];
  if (!custom) return { ...base };
  return { ...base, ...custom };
}

export function getSelectedVariantKey(state, exerciseId) {
  return state.selectedVariants?.[exerciseId] || 'A';
}

export function getReferenceWeight(state, exercise, variantKey) {
  const saved = state.referenceWeights?.[exercise.id]?.[variantKey];
  if (typeof saved === 'number' && Number.isFinite(saved)) return saved;
  const variant = getEffectiveVariant(state, exercise, variantKey);
  return typeof variant.defaultWeight === 'number' ? variant.defaultWeight : 0;
}

export function getEffectiveSetCount(exercise, cycleKey, readiness) {
  if (exercise.isCardio) return 1;
  const cycle = CYCLES[cycleKey] || CYCLES.calibration;
  let sets = exercise.sets;
  if (cycle.key === 'deload') {
    sets = Math.max(1, Math.round(sets * cycle.setFactor));
  }
  if (readiness === 'tired' && exercise.role === 'accessory') {
    sets = Math.max(1, sets - 1);
  }
  return sets;
}

export function getPeakWorkingWeightFromHistory(workouts = [], exerciseId, variantKey) {
  // Cherche la meilleure charge réellement validée sur Sem. 1-3 (hors décharge)
  const relevant = (workouts || []).filter((w) => w.cycle !== 'deload');
  let best = 0;
  for (const w of relevant) {
    for (const ex of w.exercises || []) {
      if (ex.exerciseId !== exerciseId || ex.variantKey !== variantKey || ex.isCardio) continue;
      for (const s of ex.sets || []) {
        if (s.done && Number(s.weight) > best) best = Number(s.weight);
      }
    }
  }
  return best;
}

export function getLastExercisePerformance(workouts = [], exerciseId, variantKey = null) {
  const sorted = [...(workouts || [])].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  for (const w of sorted) {
    const ex = (w.exercises || []).find(
      (e) => e.exerciseId === exerciseId && (!variantKey || e.variantKey === variantKey)
    );
    if (!ex) continue;
    const doneSets = (ex.sets || []).filter((s) => s.done);
    if (doneSets.length === 0) continue;
    let bestSet = doneSets[0];
    let best1RM = calcEpley1RM(bestSet.weight, bestSet.reps);
    for (const s of doneSets) {
      const rm = calcEpley1RM(s.weight, s.reps);
      if (rm > best1RM) {
        best1RM = rm;
        bestSet = s;
      }
    }
    return {
      date: w.date,
      cycle: w.cycle,
      variantKey: ex.variantKey,
      variantName: ex.variantName,
      weight: bestSet.weight,
      reps: bestSet.reps,
      doneCount: doneSets.length,
      best1RM
    };
  }
  return null;
}

export function getMesocycleDeloadStatus(workouts = []) {
  const sorted = [...(workouts || [])].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  let nonDeloadCount = 0;
  for (const w of sorted) {
    if (w.cycle === 'deload') break;
    nonDeloadCount += 1;
  }
  return {
    sessionsSinceDeload: nonDeloadCount,
    deloadRecommended: nonDeloadCount >= 12
  };
}

export function getEffectiveWeight(baseWeight, step, cycleKey, repMin = 10, realPeakWeight = 0) {
  const w = Number(baseWeight) || 0;
  const s = Number(step) || 2.5;
  const cycle = CYCLES[cycleKey] || CYCLES.calibration;

  if (cycle.key === 'deload') {
    // Sem. 4 Décharge : 85 % de la vraie charge validée en Sem. 1-3 si disponible, sinon 85 % de la référence
    const anchor = realPeakWeight > 0 ? realPeakWeight : w;
    if (anchor <= 0) return 0;
    return roundToStep(anchor * cycle.weightFactor, s);
  }

  if (w <= 0) return 0;

  if (cycle.key === 'cruise') {
    // Sem. 3 Surcharge (RIR 1->0) : ajustement Epley-RIR par rapport à la base RIR 2
    const factor = getCycleRirFactor('cruise', repMin);
    const scaled = roundToStep(w * factor, s);
    // Sur les petites charges où l'arrondi absorbe +4,5 %, garantir au moins +1 palier si w >= 12 kg
    if (scaled <= w && w >= 12) return roundToStep(w + s, s);
    return scaled;
  }

  return w;
}

// ----------------------------------------------------------------------------
// Corrélation auto-apprenante des charges au switch A / B / C
// ----------------------------------------------------------------------------
export function getCorrelatedWeight(state, exercise, fromKey, toKey, fromWeight) {
  if (fromKey === toKey) {
    return { weight: fromWeight, ratio: 1, source: 'identique' };
  }
  const fromVar = getEffectiveVariant(state, exercise, fromKey);
  const toVar = getEffectiveVariant(state, exercise, toKey);

  // Si un poids de référence réel existe déjà sur la variante cible et que fromWeight est 0
  if (!fromWeight || fromWeight <= 0) {
    const fallback = getReferenceWeight(state, exercise, toKey);
    return { weight: fallback, ratio: 1, source: 'référence' };
  }

  const pairKey = `${fromKey}->${toKey}`;
  const reverseKey = `${toKey}->${fromKey}`;
  const learnedMap = state.learnedRatios?.[exercise.id] || {};

  let ratio = null;
  let source = 'biomécanique';

  if (typeof learnedMap[pairKey] === 'number' && learnedMap[pairKey] > 0) {
    ratio = learnedMap[pairKey];
    source = 'appris';
  } else if (typeof learnedMap[reverseKey] === 'number' && learnedMap[reverseKey] > 0) {
    ratio = 1 / learnedMap[reverseKey];
    source = 'appris';
  } else {
    const rFrom = Number(fromVar.ratio) || 1;
    const rTo = Number(toVar.ratio) || 1;
    ratio = rFrom > 0 ? rTo / rFrom : 1;
  }

  const rawTarget = toVar.ratio === 0 ? 0 : fromWeight * ratio;
  const weight = roundToStep(rawTarget, toVar.step || 2.5);
  return {
    weight,
    ratio: Math.round(ratio * 100) / 100,
    source
  };
}

export function learnRatiosFromWorkout(state, completedWorkout) {
  if (!completedWorkout || completedWorkout.cycle === 'deload') return;

  for (const exLog of completedWorkout.exercises) {
    if (exLog.isCardio) continue;
    const doneSets = exLog.sets.filter((s) => s.done && Number(s.weight) > 0);
    if (doneSets.length === 0) continue;

    const found = getExerciseById(exLog.exerciseId);
    const vKey = exLog.variantKey;
    const variant = found ? getEffectiveVariant(state, found.exercise, vKey) : null;
    const step = variant?.step || 2.5;
    const repMin = exLog.repMin || found?.exercise?.repMin || 10;

    // Ramène la charge validée sur l'échelle base RIR 2 si la séance était en Sem. 3 (RIR 1->0)
    const cycleFactor = completedWorkout.cycle === 'cruise' ? getCycleRirFactor('cruise', repMin) : 1.0;
    const avgWeightRaw = doneSets.reduce((acc, s) => acc + Number(s.weight), 0) / doneSets.length;
    const avgWeightBase = roundToStep(avgWeightRaw / cycleFactor, step);

    if (!state.referenceWeights[exLog.exerciseId]) {
      state.referenceWeights[exLog.exerciseId] = {};
    }
    const existingMap = state.referenceWeights[exLog.exerciseId];

    // Mettre à jour le ratio personnel contre toute autre variante déjà validée
    for (const otherKey of ['A', 'B', 'C']) {
      if (otherKey === vKey) continue;
      const otherWeight = existingMap[otherKey];
      if (typeof otherWeight === 'number' && otherWeight > 0 && avgWeightBase > 0) {
        if (!state.learnedRatios[exLog.exerciseId]) {
          state.learnedRatios[exLog.exerciseId] = {};
        }
        const pairA = `${otherKey}->${vKey}`;
        const pairB = `${vKey}->${otherKey}`;
        const empirical = avgWeightBase / otherWeight;
        const prev = state.learnedRatios[exLog.exerciseId][pairA];
        const smoothed = prev ? prev * 0.3 + empirical * 0.7 : empirical;
        state.learnedRatios[exLog.exerciseId][pairA] = Math.round(smoothed * 1000) / 1000;
        state.learnedRatios[exLog.exerciseId][pairB] = Math.round((1 / smoothed) * 1000) / 1000;
      }
    }

    const maxWeightRaw = Math.max(...doneSets.map((s) => Number(s.weight)));
    const maxWeightBase = roundToStep(maxWeightRaw / cycleFactor, step);
    const tierHit = isProgressionTierValidated(exLog.sets, exLog.repMax);
    existingMap[vKey] = tierHit ? roundToStep(maxWeightBase + step, step) : maxWeightBase;
  }
}

export function rebuildProgressionFromHistory(state) {
  // Recalcule de zéro les charges de référence & ratios appris depuis l'historique réel
  // (garantit une vraie bidirectionnalité quand une séance est supprimée)
  state.referenceWeights = {};
  state.learnedRatios = {};
  const chronological = [...(state.workouts || [])].sort(
    (a, b) => (a.completedAt || 0) - (b.completedAt || 0)
  );
  for (const wk of chronological) {
    learnRatiosFromWorkout(state, wk);
  }
}

export function isProgressionTierValidated(sets, repMax) {
  if (!Array.isArray(sets) || sets.length === 0) return false;
  return sets.every((s) => s.done && Number(s.reps) >= Number(repMax));
}

// ----------------------------------------------------------------------------
// Logique Clinique Anti-IMC & Visbody 3D (100 % Déterministe)
// ----------------------------------------------------------------------------
export function getSortedVisbodyScans(state) {
  return [...(state.visbodyScans || [])].sort((a, b) => {
    const ka = `${a.date}T${a.time || '00:00'}`;
    const kb = `${b.date}T${b.time || '00:00'}`;
    return ka.localeCompare(kb);
  });
}

export function getLatestVisbodyPair(state) {
  const sorted = getSortedVisbodyScans(state);
  const latest = sorted[sorted.length - 1] || INITIAL_VISBODY_SCANS[INITIAL_VISBODY_SCANS.length - 1];
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  return { latest, prev, sorted };
}

export function computeVisbodyMetrics(scan, prevScan = null, profile = USER_PROFILE) {
  const h = (profile?.heightCm || 190) / 100;
  const h2 = h * h;
  const ffm = Number(scan.ffm) || (Number(scan.weight) - Number(scan.fatMass));
  const leanMass = Number(scan.leanMass) || ffm * 0.94;

  const ffmiRaw = ffm / h2;
  const ffmiNormalized = ffmiRaw + 6.1 * (1.8 - h);

  // Poids cible athlétique réaliste à 12–15 % MG (basé sur FFM réelle & Lean Mass)
  const targetFfm12 = ffm / (1 - 0.12);
  const targetFfm15 = ffm / (1 - 0.15);
  const targetLean12 = leanMass / (1 - 0.12);
  const targetLean15 = leanMass / (1 - 0.15);
  const bmi25Weight = 25 * h2; // 90.25 kg -> absurde vu 92.6 kg de FFM

  // Asymétrie segmentaire (Droite - Gauche)
  const leftArm = Number(scan.leftArm) || 0;
  const rightArm = Number(scan.rightArm) || 0;
  const armDeltaG = Math.round((rightArm - leftArm) * 1000); // négatif => bras droit plus faible
  const armDeltaPct = rightArm > 0 ? ((leftArm - rightArm) / rightArm) * 100 : 0;

  const leftLeg = Number(scan.leftLeg) || 0;
  const rightLeg = Number(scan.rightLeg) || 0;
  const legDeltaG = Math.round((rightLeg - leftLeg) * 1000);
  const legDeltaPct = leftLeg > 0 ? ((rightLeg - leftLeg) / leftLeg) * 100 : 0;

  // Alerte bruit hydrique (ECW/TBW >= 0.371 ou hausse ECW >= +0.3 kg en < 14 jours)
  let ecwJumpAlert = false;
  let daysBetween = null;
  let ecwDelta = null;
  if (prevScan) {
    const t1 = new Date(prevScan.date).getTime();
    const t2 = new Date(scan.date).getTime();
    daysBetween = Math.round((t2 - t1) / 86400000);
    ecwDelta = Math.round((Number(scan.ecw) - Number(prevScan.ecw)) * 100) / 100;
    if (daysBetween >= 0 && daysBetween < 14 && ecwDelta >= 0.3) {
      ecwJumpAlert = true;
    }
  }
  const highRatioAlert = Number(scan.ecwRatio) >= 0.371;
  const waterNoiseAlert = highRatioAlert || ecwJumpAlert;

  const reasons = [];
  if (highRatioAlert) reasons.push(`ECW/TBW = ${formatNumberFr(scan.ecwRatio, 3)} (≥ 0,371)`);
  if (ecwJumpAlert) reasons.push(`hausse ECW de +${formatNumberFr(ecwDelta, 1)} kg en ${daysBetween} j`);

  return {
    ffmiRaw: Math.round(ffmiRaw * 100) / 100,
    ffmiNormalized: Math.round(ffmiNormalized * 100) / 100,
    targetFfm12: Math.round(targetFfm12 * 10) / 10,
    targetFfm15: Math.round(targetFfm15 * 10) / 10,
    targetLean12: Math.round(targetLean12 * 10) / 10,
    targetLean15: Math.round(targetLean15 * 10) / 10,
    bmi25Weight: Math.round(bmi25Weight * 10) / 10,
    armDeltaG,
    armDeltaPct: Math.round(armDeltaPct * 10) / 10,
    legDeltaG,
    legDeltaPct: Math.round(legDeltaPct * 10) / 10,
    waterNoiseAlert,
    waterNoiseReason: reasons.join(' · ')
  };
}

// ----------------------------------------------------------------------------
// Cibles Nutritionnelles Dynamiques (recalibrées sur le dernier Visbody)
// ----------------------------------------------------------------------------
export function isTrainingDate(state, dateKey) {
  const dayData = state.nutritionDays?.[dateKey];
  if (dayData?.modeOverride === 'ON') return true;
  if (dayData?.modeOverride === 'OFF') return false;
  return (state.workouts || []).some((w) => w.date === dateKey);
}

export function computeNutritionTargets(latestScan, isTrainingDay) {
  const bmr = Number(latestScan?.bmr) || 2369.5;
  const ffm = Number(latestScan?.ffm) || 92.6;

  // Calibration déterministe :
  // Protéines : 2,25 g/kg FFM (~208 g pour 92,6 kg FFM)
  // Lipides   : 0,842 g/kg FFM (~78 g pour 92,6 kg FFM)
  // Kcal OFF  : BMR × 1,30 × 0,7745 (~2 386 kcal)
  // Kcal ON   : BMR × 1,45 × 0,7755 (~2 664 kcal)
  const proteinG = Math.round(ffm * 2.25);
  const fatG = Math.round(ffm * 0.842);
  const kcal = isTrainingDay
    ? Math.round(bmr * 1.45 * 0.7755)
    : Math.round(bmr * 1.30 * 0.7745);
  const carbsG = Math.max(50, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
  const waterMl = isTrainingDay ? 3200 : 2800;

  return {
    kcal,
    proteinG,
    carbsG,
    fatG,
    waterMl,
    mode: isTrainingDay ? 'ON' : 'OFF'
  };
}

// ----------------------------------------------------------------------------
// Modèle de Fatigue Musculaire Exponentielle sur 96h (en direct + historique)
// ----------------------------------------------------------------------------
export function getFatigueMeta(pct) {
  if (pct >= 80) return { status: 'Épuisé', color: '#EF4444', level: 'exhausted' };
  if (pct >= 50) return { status: 'En récup.', color: '#F59E0B', level: 'recovering' };
  if (pct >= 20) return { status: 'Actif', color: '#CA8A04', level: 'active' };
  return { status: 'Frais', color: '#253042', level: 'fresh' };
}

export function computeMuscleFatigue(workouts = [], activeWorkout = null, nowTs = Date.now()) {
  const rawLoad = {};
  for (const key of MUSCLE_ORDER) rawLoad[key] = 0;

  const applyExerciseSets = (exerciseId, doneSetsCount, rpe, hoursAgo) => {
    if (doneSetsCount <= 0 || hoursAgo > 96 || hoursAgo < -1) return;
    const found = getExerciseById(exerciseId);
    if (!found) return;
    const ex = found.exercise;
    if (ex.isCardio) return;

    const rpeVal = Math.min(10, Math.max(5, Number(rpe) || 8));
    const rpeFactor = 0.65 + (rpeVal / 10) * 0.55; // RPE 8 -> 1.09, RPE 10 -> 1.20

    const addTo = (muscleKey, roleWeight) => {
      const m = MUSCLE_GROUPS[muscleKey];
      if (!m) return;
      const tau = m.recoveryHours / 2.25;
      const decay = hoursAgo <= 0 ? 1 : Math.exp(-hoursAgo / tau);
      // 1 série primaire RPE 8 = ~11.5 pts de fatigue initiale (8 séries -> ~92 %)
      rawLoad[muscleKey] += doneSetsCount * roleWeight * rpeFactor * 11.2 * decay;
    };

    for (const pm of ex.primaryMuscles || []) addTo(pm, 1.0);
    for (const sm of ex.secondaryMuscles || []) addTo(sm, 0.45);
  };

  for (const w of workouts) {
    const endTs = w.completedAt || new Date(`${w.date}T18:00:00`).getTime();
    const hoursAgo = (nowTs - endTs) / 3600000;
    if (hoursAgo > 96) continue;
    for (const exLog of w.exercises || []) {
      const doneCount = (exLog.sets || []).filter((s) => s.done).length;
      applyExerciseSets(exLog.exerciseId, doneCount, w.rpe || 8, Math.max(0, hoursAgo));
    }
  }

  // Prise en compte EN TEMPS RÉEL de la séance Live en cours !
  if (activeWorkout && Array.isArray(activeWorkout.exercises)) {
    for (const exLog of activeWorkout.exercises) {
      const doneCount = (exLog.sets || []).filter((s) => s.done).length;
      applyExerciseSets(exLog.exerciseId, doneCount, activeWorkout.rpe || 8, 0);
    }
  }

  const result = {};
  for (const key of MUSCLE_ORDER) {
    const pct = Math.min(100, Math.round(rawLoad[key]));
    const meta = getFatigueMeta(pct);
    const m = MUSCLE_GROUPS[key];
    // Temps estimé pour retomber sous 15 %
    let hoursToFresh = 0;
    if (pct > 15) {
      const tau = m.recoveryHours / 2.25;
      hoursToFresh = Math.ceil(tau * Math.log(pct / 15));
    }
    result[key] = {
      key,
      label: m.label,
      pct,
      recoveryHours: m.recoveryHours,
      hoursToFresh,
      ...meta
    };
  }
  return result;
}

export function recommendNextSession(workouts = [], fatigueMap = {}) {
  const sortedWorkouts = [...workouts].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  const lastSessionId = sortedWorkouts[0]?.sessionId || null;

  const candidates = WORKOUT_PROGRAM.map((session) => {
    const muscles = session.targetMuscles || [];
    const avgFatigue = muscles.length
      ? muscles.reduce((acc, m) => acc + (fatigueMap[m]?.pct || 0), 0) / muscles.length
      : 0;
    return {
      session,
      avgFatigue: Math.round(avgFatigue),
      isLast: session.id === lastSessionId
    };
  });

  const nonRepeat = candidates.filter((c) => !c.isLast);
  const pool = nonRepeat.length > 0 ? nonRepeat : candidates;
  pool.sort((a, b) => a.avgFatigue - b.avgFatigue);
  const best = pool[0];

  return {
    session: best.session,
    avgFatigue: best.avgFatigue,
    lastSessionId,
    reason: lastSessionId
      ? `Fatigue moyenne la plus basse (${best.avgFatigue} %) hors dernière séance (${lastSessionId}).`
      : `Première séance recommandée · groupes cibles frais (${best.avgFatigue} % de fatigue).`
  };
}

// ----------------------------------------------------------------------------
// Statistiques hebdomadaires, Volume MEV/MAV/MRV & PRs (1RM Epley)
// ----------------------------------------------------------------------------
export function getCurrentWeekDays(refDate = new Date()) {
  const d = new Date(refDate);
  d.setHours(12, 0, 0, 0);
  const dayOfWeek = (d.getDay() + 6) % 7; // Lundi = 0 ... Dimanche = 6
  const monday = new Date(d);
  monday.setDate(d.getDate() - dayOfWeek);
  const labels = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const todayKey = toDateKey(new Date());

  return labels.map((label, idx) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + idx);
    const key = toDateKey(cur);
    return {
      label,
      dayNum: cur.getDate(),
      dateKey: key,
      isToday: key === todayKey
    };
  });
}

export function computeWeeklyStats(workouts = [], nowTs = Date.now()) {
  const sevenDaysAgo = nowTs - 7 * 86400000;
  const weekDays = getCurrentWeekDays(new Date(nowTs));
  const weekKeys = new Set(weekDays.map((d) => d.dateKey));

  const thisWeekWorkouts = workouts.filter((w) => weekKeys.has(w.date));
  const last7dWorkouts = workouts.filter((w) => {
    const ts = w.completedAt || new Date(`${w.date}T12:00:00`).getTime();
    return ts >= sevenDaysAgo;
  });

  const tonnage7dKg = last7dWorkouts.reduce((acc, w) => acc + (Number(w.tonnageKg) || 0), 0);

  return {
    weekDays,
    sessionsThisWeek: thisWeekWorkouts.length,
    completedDateKeys: new Set(thisWeekWorkouts.map((w) => w.date)),
    tonnage7dKg: Math.round(tonnage7dKg),
    tonnage7dTons: Math.round((tonnage7dKg / 1000) * 10) / 10,
    thisWeekWorkouts: [...thisWeekWorkouts].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))
  };
}

export function computeWeeklyVolumeByMuscle(workouts = [], nowTs = Date.now()) {
  const sevenDaysAgo = nowTs - 7 * 86400000;
  const volume = {};
  for (const key of MUSCLE_ORDER) volume[key] = 0;

  for (const w of workouts) {
    const ts = w.completedAt || new Date(`${w.date}T12:00:00`).getTime();
    if (ts < sevenDaysAgo) continue;
    for (const exLog of w.exercises || []) {
      const found = getExerciseById(exLog.exerciseId);
      if (!found || found.exercise.isCardio) continue;
      const doneCount = (exLog.sets || []).filter((s) => s.done).length;
      for (const pm of found.exercise.primaryMuscles || []) {
        if (volume[pm] !== undefined) volume[pm] += doneCount;
      }
      for (const sm of found.exercise.secondaryMuscles || []) {
        if (volume[sm] !== undefined) volume[sm] += doneCount * 0.5;
      }
    }
  }

  return MUSCLE_ORDER.map((key) => {
    const m = MUSCLE_GROUPS[key];
    const sets = Math.round(volume[key] * 10) / 10;
    let zone = 'Sous MEV';
    if (sets > m.mrv) zone = 'Au-dessus MRV';
    else if (sets >= m.mav) zone = 'Zone MAV–MRV';
    else if (sets >= m.mev) zone = 'Zone MEV–MAV';
    return { key, label: m.label, sets, mev: m.mev, mav: m.mav, mrv: m.mrv, zone };
  });
}

export function computeWorkoutTonnage(workout) {
  let total = 0;
  for (const ex of workout.exercises || []) {
    if (ex.isCardio) continue;
    for (const s of ex.sets || []) {
      if (s.done) {
        total += (Number(s.weight) || 0) * (Number(s.reps) || 0);
      }
    }
  }
  return Math.round(total);
}

export function computeExercisePRs(workouts = []) {
  const prs = {}; // { [exerciseId]: { best1RM, bestWeight, bestReps, date, variantName } }
  for (const w of workouts) {
    for (const ex of w.exercises || []) {
      if (ex.isCardio) continue;
      for (const s of ex.sets || []) {
        if (!s.done) continue;
        const est = calcEpley1RM(s.weight, s.reps);
        if (est <= 0) continue;
        if (!prs[ex.exerciseId] || est > prs[ex.exerciseId].best1RM) {
          prs[ex.exerciseId] = {
            best1RM: est,
            bestWeight: Number(s.weight),
            bestReps: Number(s.reps),
            date: w.date,
            variantName: ex.variantName || ex.name
          };
        }
      }
    }
  }
  return prs;
}

export function detectNewPRs(priorWorkouts, candidateWorkout) {
  const priorPRs = computeExercisePRs(priorWorkouts);
  const newPRs = [];
  for (const ex of candidateWorkout.exercises || []) {
    if (ex.isCardio) continue;
    let sessionBest = 0;
    let bestSet = null;
    for (const s of ex.sets || []) {
      if (!s.done) continue;
      const est = calcEpley1RM(s.weight, s.reps);
      if (est > sessionBest) {
        sessionBest = est;
        bestSet = s;
      }
    }
    if (sessionBest > 0) {
      const prevBest = priorPRs[ex.exerciseId]?.best1RM || 0;
      if (sessionBest > prevBest) {
        newPRs.push({
          exerciseId: ex.exerciseId,
          name: ex.name,
          variantName: ex.variantName,
          new1RM: sessionBest,
          prev1RM: prevBest,
          weight: bestSet.weight,
          reps: bestSet.reps
        });
      }
    }
  }
  return newPRs;
}

export function getExercise1RMHistory(workouts = [], exerciseId) {
  const sorted = [...workouts].sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));
  const points = [];
  for (const w of sorted) {
    const ex = (w.exercises || []).find((e) => e.exerciseId === exerciseId);
    if (!ex) continue;
    let best = 0;
    for (const s of ex.sets || []) {
      if (s.done) {
        const est = calcEpley1RM(s.weight, s.reps);
        if (est > best) best = est;
      }
    }
    if (best > 0) {
      points.push({ date: w.date, value: best, variantName: ex.variantName });
    }
  }
  return points;
}

// ----------------------------------------------------------------------------
// Calculateur de disques par côté (20 kg Oly / 10 kg EZ / 0 kg Machine)
// ----------------------------------------------------------------------------
export function computePlateBreakdown(totalWeight, barWeight = 20) {
  const total = Number(totalWeight) || 0;
  const bar = Number(barWeight) || 0;
  const loadable = Math.max(0, total - bar);
  const perSideTarget = loadable / 2;

  const available = [25, 20, 15, 10, 5, 2.5, 1.25];
  const platesPerSide = [];
  let remaining = Math.round(perSideTarget * 100) / 100;

  for (const p of available) {
    while (remaining + 0.001 >= p) {
      platesPerSide.push(p);
      remaining = Math.round((remaining - p) * 100) / 100;
    }
  }

  const achievedPerSide = platesPerSide.reduce((a, b) => a + b, 0);
  const achievedTotal = bar + achievedPerSide * 2;

  return {
    total,
    bar,
    perSideTarget: Math.round(perSideTarget * 100) / 100,
    platesPerSide,
    achievedTotal: Math.round(achievedTotal * 100) / 100,
    remainderPerSide: Math.max(0, remaining)
  };
}

// ----------------------------------------------------------------------------
// Export / Import JSON + Export CSV (séparateur ';', UTF-8 BOM pour Excel)
// ----------------------------------------------------------------------------
export function buildExportJSON(state) {
  return JSON.stringify(state, null, 2);
}

export function parseImportJSON(rawText) {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Fichier JSON invalide.');
  }
  if (!Array.isArray(parsed.visbodyScans) && !Array.isArray(parsed.workouts)) {
    throw new Error('Structure Kinetiks Pro non reconnue.');
  }
  return mergeStateDefaults(parsed);
}

export function buildExportCSV(state) {
  const BOM = '\uFEFF';
  const rows = [
    ['Type', 'Date', 'Seance_ou_Source', 'Cycle', 'Exercice_ou_Metrique', 'Variante', 'Serie', 'Charge_kg', 'Reps', '1RM_Epley_kg', 'RPE', 'Tonnage_Seance_kg', 'Notes']
  ];

  const esc = (v) => {
    const str = String(v ?? '').replace(/"/g, '""');
    return /[;\n"]/.test(str) ? `"${str}"` : str;
  };

  for (const w of state.workouts || []) {
    for (const ex of w.exercises || []) {
      (ex.sets || []).forEach((s, idx) => {
        if (!s.done) return;
        rows.push([
          'SEANCE',
          w.date,
          w.sessionName || w.sessionId,
          w.cycle || '',
          ex.name,
          ex.variantName || ex.variantKey,
          idx + 1,
          String(s.weight ?? 0).replace('.', ','),
          s.reps ?? 0,
          String(calcEpley1RM(s.weight, s.reps)).replace('.', ','),
          w.rpe || '',
          w.tonnageKg || 0,
          w.notes || ''
        ]);
      });
    }
  }

  for (const scan of getSortedVisbodyScans(state)) {
    rows.push([
      'VISBODY',
      `${scan.date} ${scan.time || ''}`.trim(),
      scan.source || 'Visbody 3D',
      `Score ${scan.score ?? ''}`,
      `Poids ${scan.weight} / FFM ${scan.ffm} / SMM ${scan.smm} / MG ${scan.fatMass} (${scan.bfp}%)`,
      `Bras G:${scan.leftArm} D:${scan.rightArm} | Jambes G:${scan.leftLeg} D:${scan.rightLeg}`,
      '',
      String(scan.weight).replace('.', ','),
      '',
      '',
      '',
      '',
      `BMR:${scan.bmr} | Visc:${scan.visceralFat} | ECW/TBW:${scan.ecwRatio}`
    ]);
  }

  return BOM + rows.map((r) => r.map(esc).join(';')).join('\r\n');
}
// ----------------------------------------------------------------------------
// Vue unifiée "Mon corps 3D" — 3 Modes (Récupération / Volume / Force)
// Palette fluide style studio (émeraude frais -> jaune -> rouge épuisé)
// ----------------------------------------------------------------------------
function findSessionForMuscle(muscleKey) {
  for (const s of WORKOUT_PROGRAM) {
    if ((s.targetMuscles || []).includes(muscleKey)) return s.id;
  }
  return 'S1';
}

export function computeBodyHeatmapMetrics(state, mode = 'recovery', nowTs = Date.now()) {
  const fatigueMap = computeMuscleFatigue(state.workouts, state.activeWorkout, nowTs);
  const volumeList = computeWeeklyVolumeByMuscle(state.workouts, nowTs);
  const volumeByKey = Object.fromEntries(volumeList.map((v) => [v.key, v]));
  const prs = computeExercisePRs(state.workouts);

  const strengthByMuscle = {};
  for (const k of MUSCLE_ORDER) strengthByMuscle[k] = { best1RM: 0, prCount: 0, topEx: '' };

  for (const session of WORKOUT_PROGRAM) {
    for (const ex of session.exercises) {
      if (ex.isCardio) continue;
      const pr = prs[ex.id];
      if (!pr) continue;
      for (const mk of ex.primaryMuscles || []) {
        const entry = strengthByMuscle[mk];
        if (!entry) continue;
        entry.prCount += 1;
        if (pr.best1RM > entry.best1RM) {
          entry.best1RM = pr.best1RM;
          entry.topEx = `${ex.name} (${pr.bestWeight}×${pr.bestReps})`;
        }
      }
    }
  }

  const muscles = {};

  if (mode === 'recovery') {
    let freshnessSum = 0;
    for (const k of MUSCLE_ORDER) {
      const f = fatigueMap[k];
      const freshness = Math.max(0, Math.min(100, 100 - f.pct));
      freshnessSum += freshness;

      let color = '#10B981';
      let status = 'Frais';
      let glowIntensity = 0.24;
      if (freshness <= 25) {
        color = '#EF4444';
        status = 'Épuisé';
        glowIntensity = 0.44;
      } else if (freshness <= 55) {
        color = '#F59E0B';
        status = 'En récup.';
        glowIntensity = 0.34;
      } else if (freshness <= 80) {
        color = '#A3E635';
        status = 'Actif';
        glowIntensity = 0.28;
      }

      const detail = f.hoursToFresh > 0
        ? `Fatigue ${f.pct} % · frais dans ~${f.hoursToFresh}h (récup. ${f.recoveryHours}h)`
        : `Fatigue ${f.pct} % · prêt pour la charge`;

      muscles[k] = {
        key: k,
        label: f.label,
        color,
        glowIntensity,
        valueText: `${freshness} %`,
        barPct: freshness,
        status,
        detail,
        targetSessionId: findSessionForMuscle(k)
      };
    }

    const globalScore = Math.round(freshnessSum / MUSCLE_ORDER.length);
    const accentColor = globalScore >= 75 ? '#10B981' : globalScore >= 45 ? '#F59E0B' : '#EF4444';
    const accentKey = globalScore >= 75 ? 'green' : globalScore >= 45 ? 'amber' : 'red';
    return {
      mode: 'recovery',
      title: 'Mon corps',
      subtitle: state.activeWorkout ? 'en direct · séance Live' : 'à l’instant',
      globalScore,
      accentColor,
      accentKey,
      legendLeft: 'ÉPUISÉ',
      legendRight: 'FRAIS',
      legendGradient: 'linear-gradient(90deg, #EF4444 0%, #F59E0B 40%, #A3E635 72%, #10B981 100%)',
      muscles
    };
  }

  if (mode === 'volume') {
    let scoreSum = 0;
    for (const k of MUSCLE_ORDER) {
      const v = volumeByKey[k];
      let color = '#CA8A04';
      let glowIntensity = 0.26;
      let status = 'Manque (< MEV)';
      let mScore = 0;

      if (v.sets > v.mrv) {
        color = '#EF4444';
        glowIntensity = 0.44;
        status = 'Trop (> MRV)';
        mScore = 45;
      } else if (v.sets >= v.mev) {
        color = '#22C55E';
        glowIntensity = 0.30;
        status = v.sets >= v.mav ? 'Zone MAV–MRV' : 'Zone MEV–MAV';
        mScore = Math.min(100, Math.round(75 + ((v.sets - v.mev) / Math.max(1, v.mav - v.mev)) * 25));
      } else if (v.sets > 0) {
        color = '#A3E635';
        glowIntensity = 0.26;
        status = 'En cours';
        mScore = Math.round((v.sets / Math.max(1, v.mev)) * 70);
      } else {
        color = '#858E22';
        glowIntensity = 0.18;
        status = 'À stimuler';
        mScore = 20;
      }
      scoreSum += mScore;

      const barPct = Math.min(100, Math.round((v.sets / Math.max(1, v.mrv)) * 100));
      muscles[k] = {
        key: k,
        label: v.label,
        color,
        glowIntensity,
        valueText: `${v.sets} / ${v.mav} s.`,
        barPct,
        status,
        detail: `${v.sets} séries sur 7j · Repères MEV ${v.mev} / MAV ${v.mav} / MRV ${v.mrv}`,
        targetSessionId: findSessionForMuscle(k)
      };
    }

    const globalScore = Math.round(scoreSum / MUSCLE_ORDER.length);
    const accentColor = globalScore >= 70 ? '#22C55E' : '#EAB308';
    const accentKey = globalScore >= 70 ? 'green' : 'amber';
    return {
      mode: 'volume',
      title: 'Mon corps',
      subtitle: 'Cette semaine · MEV/MAV/MRV',
      globalScore,
      accentColor,
      accentKey,
      legendLeft: 'MANQUE',
      legendRight: 'TROP',
      legendGradient: 'linear-gradient(90deg, #EAB308 0%, #22C55E 52%, #EF4444 100%)',
      muscles
    };
  }

  let covered = 0;
  for (const k of MUSCLE_ORDER) {
    const st = strengthByMuscle[k];
    const hasPR = st.best1RM > 0;
    if (hasPR) covered += 1;
    const color = !hasPR ? '#2B3A4E' : st.best1RM >= 90 ? '#F59E0B' : '#38BDF8';
    const glowIntensity = !hasPR ? 0.14 : st.best1RM >= 90 ? 0.36 : 0.30;

    muscles[k] = {
      key: k,
      label: MUSCLE_GROUPS[k].label,
      color,
      glowIntensity,
      valueText: hasPR ? `${formatNumberFr(st.best1RM, 0)} kg` : '—',
      barPct: hasPR ? Math.min(100, Math.round((st.best1RM / 150) * 100)) : 0,
      status: hasPR ? `${st.prCount} repère(s) 1RM` : 'En attente de séance',
      detail: hasPR ? `Meilleur 1RM Epley : ${formatNumberFr(st.best1RM, 1)} kg · ${st.topEx}` : 'Archivez une séance pour calibrer votre 1RM Epley.',
      targetSessionId: findSessionForMuscle(k)
    };
  }

  const globalScore = Math.round((covered / MUSCLE_ORDER.length) * 100);
  return {
    mode: 'strength',
    title: 'Mon corps',
    subtitle: 'Force · Records 1RM Epley',
    globalScore,
    accentColor: '#38BDF8',
    accentKey: 'blue',
    legendLeft: 'BASE',
    legendRight: 'PR MAX',
    legendGradient: 'linear-gradient(90deg, #2B3A4E 0%, #38BDF8 55%, #F59E0B 100%)',
    muscles
  };
}
// ----------------------------------------------------------------------------
// V7 · Notes persistantes de réglages machine par variante (A / B / C)
// ----------------------------------------------------------------------------
export function getMachineNote(state, exerciseId, variantKey) {
  return String(state?.machineNotes?.[exerciseId]?.[variantKey] || '').trim();
}

export function setMachineNote(state, exerciseId, variantKey, text) {
  if (!state.machineNotes || typeof state.machineNotes !== 'object') {
    state.machineNotes = {};
  }
  if (!state.machineNotes[exerciseId]) {
    state.machineNotes[exerciseId] = {};
  }
  const clean = String(text || '').trim().slice(0, 140);
  if (clean) {
    state.machineNotes[exerciseId][variantKey] = clean;
  } else {
    delete state.machineNotes[exerciseId][variantKey];
  }
}

// ----------------------------------------------------------------------------
// V7 · Gammes montantes d'échauffement calculées en direct (50 / 75 / 90 %)
// Arrondies au palier matériel exact de la variante sélectionnée
// ----------------------------------------------------------------------------
export function computeWarmupRamp(targetWeight, step = 2.5) {
  const w = Number(targetWeight) || 0;
  const s = Number(step) > 0 ? Number(step) : 2.5;

  if (w <= 0) {
    return [
      { pct: 50, weight: 0, label: 'PDC', reps: 10, cue: 'mobilité' },
      { pct: 75, weight: 0, label: 'PDC', reps: 6, cue: 'contrôle' },
      { pct: 90, weight: 0, label: 'PDC', reps: 3, cue: 'activation' }
    ];
  }

  let w50 = roundToStep(w * 0.5, s);
  let w75 = roundToStep(w * 0.75, s);
  let w90 = roundToStep(w * 0.9, s);

  // Garantit une progression lisible même sur des charges haltères modérées
  if (w50 <= 0) w50 = s;
  if (w75 < w50) w75 = w50;
  if (w90 < w75) w90 = w75;
  if (w90 >= w && w > s) w90 = roundToStep(w - s, s);

  const fmtW = (val) => `${formatNumberFr(val, val % 1 ? 1 : 0)} kg`;

  return [
    { pct: 50, weight: w50, label: fmtW(w50), reps: 8, cue: 'tempo lent' },
    { pct: 75, weight: w75, label: fmtW(w75), reps: 4, cue: 'trajectoire' },
    { pct: 90, weight: w90, label: fmtW(w90), reps: 2, cue: 'activation' }
  ];
}

// ----------------------------------------------------------------------------
// V7 · Bilan comparatif de séance (vs dernière occurrence S1–S4)
// ----------------------------------------------------------------------------
export function computeWorkoutComparison(priorWorkouts = [], currentWorkout) {
  const curTonnage = computeWorkoutTonnage(currentWorkout);
  const curDoneSets = (currentWorkout.exercises || []).reduce(
    (acc, ex) => acc + (ex.sets || []).filter((s) => s.done).length,
    0
  );

  const sameSessionPrior = (priorWorkouts || [])
    .filter((w) => w.sessionId === currentWorkout.sessionId && w.id !== currentWorkout.id)
    .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

  const prev = sameSessionPrior[0] || null;
  const prevTonnage = prev ? (Number(prev.tonnageKg) || computeWorkoutTonnage(prev)) : null;
  const prevDoneSets = prev
    ? (Number(prev.doneSets) || (prev.exercises || []).reduce((a, e) => a + (e.sets || []).filter((s) => s.done).length, 0))
    : null;

  const tonnageDeltaKg = prevTonnage !== null ? Math.round(curTonnage - prevTonnage) : null;
  const tonnageDeltaPct = prevTonnage && prevTonnage > 0
    ? Math.round(((curTonnage - prevTonnage) / prevTonnage) * 1000) / 10
    : null;
  const setsDelta = prevDoneSets !== null ? curDoneSets - prevDoneSets : null;

  const evalExercise = (ex) => {
    const doneSets = (ex.sets || []).filter((s) => s.done);
    let tonnage = 0;
    let best1RM = 0;
    let bestSet = null;
    for (const s of doneSets) {
      const w = Number(s.weight) || 0;
      const r = Number(s.reps) || 0;
      if (!ex.isCardio) tonnage += w * r;
      const rm = ex.isCardio ? r : calcEpley1RM(w, r);
      if (rm >= best1RM) {
        best1RM = rm;
        bestSet = { weight: w, reps: r };
      }
    }
    return { doneCount: doneSets.length, tonnage: Math.round(tonnage), best1RM, bestSet };
  };

  const exercises = (currentWorkout.exercises || []).map((ex) => {
    const curStats = evalExercise(ex);
    const prevEx = prev
      ? (prev.exercises || []).find((pe) => pe.exerciseId === ex.exerciseId)
      : null;
    const prevStats = prevEx ? evalExercise(prevEx) : null;

    const sameVariant = Boolean(prevEx && prevEx.variantKey === ex.variantKey);
    const tierHit = !ex.isCardio && isProgressionTierValidated(ex.sets, ex.repMax);

    let statusKey = 'first';
    let statusLabel = 'Repère';
    let badgeClass = 'badge';

    if (curStats.doneCount === 0) {
      statusKey = 'skipped';
      statusLabel = 'Non fait';
      badgeClass = 'badge';
    } else if (currentWorkout.cycle === 'deload') {
      statusKey = 'deload';
      statusLabel = 'Décharge';
      badgeClass = 'badge badge-blue';
    } else if (tierHit) {
      statusKey = 'tier';
      statusLabel = 'Palier validé';
      badgeClass = 'badge badge-green';
    } else if (!prevStats || prevStats.doneCount === 0 || !sameVariant) {
      statusKey = 'first';
      statusLabel = prevStats && !sameVariant ? `Var. ${ex.variantKey}` : 'Repère';
      badgeClass = 'badge badge-blue';
    } else if (curStats.best1RM > prevStats.best1RM + 0.1 || curStats.tonnage > prevStats.tonnage) {
      statusKey = 'up';
      statusLabel = 'Progression';
      badgeClass = 'badge badge-green';
    } else if (Math.abs(curStats.best1RM - prevStats.best1RM) <= 0.1 && curStats.tonnage === prevStats.tonnage) {
      statusKey = 'hold';
      statusLabel = 'Maintien';
      badgeClass = 'badge badge-amber';
    } else {
      statusKey = 'down';
      statusLabel = 'Sous cible';
      badgeClass = 'badge badge-red';
    }

    const rmDelta = (prevStats && sameVariant && prevStats.best1RM > 0 && !ex.isCardio)
      ? Math.round((curStats.best1RM - prevStats.best1RM) * 10) / 10
      : null;
    const tonDelta = (prevStats && sameVariant && !ex.isCardio)
      ? curStats.tonnage - prevStats.tonnage
      : null;

    return {
      exerciseId: ex.exerciseId,
      name: ex.name,
      variantKey: ex.variantKey,
      variantName: ex.variantName,
      isCardio: Boolean(ex.isCardio),
      curStats,
      prevStats,
      sameVariant,
      rmDelta,
      tonDelta,
      statusKey,
      statusLabel,
      badgeClass
    };
  });

  return {
    hasPrev: Boolean(prev),
    prevDate: prev?.date || null,
    prevCycle: prev?.cycle || null,
    curTonnage,
    prevTonnage,
    tonnageDeltaKg,
    tonnageDeltaPct,
    curDoneSets,
    prevDoneSets,
    setsDelta,
    exercises
  };
}
