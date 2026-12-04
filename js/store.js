const STORAGE_KEY = "kinetiks_v2_state";

export const MUSCLE_LABELS = {
  chest: "Pectoraux",
  back: "Dos & Dorsaux",
  shoulders: "Épaules",
  biceps: "Biceps",
  triceps: "Triceps",
  quads: "Quadriceps",
  hamstrings: "Ischios",
  glutes: "Fessiers",
  calves: "Mollets",
  abs: "Abdominaux",
};

export const DEFAULT_PROGRAMS = [
  {
    id: "push-a",
    name: "Push · Haut du corps",
    focus: "Pectoraux, Épaules, Triceps",
    exercises: [
      {
        id: "incline-db-press",
        name: "Développé incliné haltères",
        gymfitQuery: "incline dumbbell press",
        primary: ["chest"],
        secondary: ["shoulders", "triceps"],
        restSec: 120,
        cue: "Omoplates serrées dans le banc, coudes à 45°, contrôle de 2s en descente.",
        sets: [
          { weight: 28, reps: 10, done: false },
          { weight: 28, reps: 10, done: false },
          { weight: 28, reps: 9, done: false },
          { weight: 26, reps: 10, done: false },
        ],
      },
      {
        id: "chest-press-machine",
        name: "Chest Press convergente",
        gymfitQuery: "chest press machine",
        primary: ["chest"],
        secondary: ["triceps"],
        restSec: 90,
        cue: "Poignées alignées au milieu de la poitrine, ne décolle pas les épaules en fin de poussée.",
        sets: [
          { weight: 65, reps: 12, done: false },
          { weight: 65, reps: 11, done: false },
          { weight: 65, reps: 10, done: false },
        ],
      },
      {
        id: "lateral-raise-cable",
        name: "Élévations latérales poulie",
        gymfitQuery: "cable lateral raise",
        primary: ["shoulders"],
        secondary: [],
        restSec: 75,
        cue: "Pousse par les coudes vers les murs latéraux sans hausser les trapèzes.",
        sets: [
          { weight: 10, reps: 15, done: false },
          { weight: 10, reps: 15, done: false },
          { weight: 10, reps: 14, done: false },
          { weight: 10, reps: 13, done: false },
        ],
      },
      {
        id: "triceps-rope",
        name: "Extension triceps corde",
        gymfitQuery: "triceps rope pushdown",
        primary: ["triceps"],
        secondary: [],
        restSec: 75,
        cue: "Coudes verrouillés le long des côtes, écarte la corde en bas pour la contraction complète.",
        sets: [
          { weight: 25, reps: 12, done: false },
          { weight: 25, reps: 12, done: false },
          { weight: 25, reps: 11, done: false },
        ],
      },
    ],
  },
  {
    id: "pull-a",
    name: "Pull · Dos & Bras",
    focus: "Dorsaux, Arrière d'épaule, Biceps",
    exercises: [
      {
        id: "lat-pulldown",
        name: "Tirage vertical poitrine",
        gymfitQuery: "lat pulldown",
        primary: ["back"],
        secondary: ["biceps"],
        restSec: 105,
        cue: "Abaisse d'abord les épaules puis tire les coudes vers les hanches.",
        sets: [
          { weight: 60, reps: 10, done: false },
          { weight: 60, reps: 10, done: false },
          { weight: 60, reps: 9, done: false },
          { weight: 55, reps: 10, done: false },
        ],
      },
      {
        id: "seated-row",
        name: "Rowing assis prise neutre",
        gymfitQuery: "seated cable row",
        primary: ["back"],
        secondary: ["biceps", "shoulders"],
        restSec: 90,
        cue: "Buste fixe, tire vers le nombril en marquant 1s de contraction dorsale.",
        sets: [
          { weight: 65, reps: 12, done: false },
          { weight: 65, reps: 11, done: false },
          { weight: 65, reps: 10, done: false },
        ],
      },
      {
        id: "incline-curl",
        name: "Curl incliné haltères",
        gymfitQuery: "incline dumbbell curl",
        primary: ["biceps"],
        secondary: [],
        restSec: 75,
        cue: "Bras légèrement en arrière du buste, supination franche sans balancer les coudes.",
        sets: [
          { weight: 14, reps: 12, done: false },
          { weight: 14, reps: 11, done: false },
          { weight: 14, reps: 10, done: false },
        ],
      },
    ],
  },
  {
    id: "legs-a",
    name: "Legs · Bas du corps",
    focus: "Quadriceps, Ischios, Fessiers, Mollets",
    exercises: [
      {
        id: "hack-squat",
        name: "Hack Squat machine",
        gymfitQuery: "hack squat",
        primary: ["quads", "glutes"],
        secondary: ["hamstrings"],
        restSec: 150,
        cue: "Pieds bas/milieu de plateau, descends sous la parallèle en gardant les talons collés.",
        sets: [
          { weight: 100, reps: 10, done: false },
          { weight: 100, reps: 10, done: false },
          { weight: 100, reps: 9, done: false },
        ],
      },
      {
        id: "rdl-db",
        name: "Soulevé de terre jambes tendues",
        gymfitQuery: "romanian deadlift",
        primary: ["hamstrings", "glutes"],
        secondary: ["back"],
        restSec: 120,
        cue: "Pousse les hanches vers l'arrière, barre/haltères collés aux cuisses, dos neutre.",
        sets: [
          { weight: 70, reps: 10, done: false },
          { weight: 70, reps: 10, done: false },
          { weight: 70, reps: 10, done: false },
        ],
      },
      {
        id: "standing-calf",
        name: "Mollets debout",
        gymfitQuery: "standing calf raise",
        primary: ["calves"],
        secondary: [],
        restSec: 60,
        cue: "Étirement complet 2s en bas, montée explosive et pause 1s en haut.",
        sets: [
          { weight: 60, reps: 15, done: false },
          { weight: 60, reps: 15, done: false },
          { weight: 60, reps: 14, done: false },
        ],
      },
    ],
  },
];

function createDefaultState() {
  return {
    onboarded: false,
    profile: {
      name: "",
      gym: "Fitness Park",
      weightKg: 80,
      heightCm: 178,
      bodyFatPct: 17,
      goal: "Hypertrophie",
      weeklyTarget: 4,
    },
    crew: {
      code: "", // Vide par défaut = Mode Solo (API actives sans Crew)
      inGym: false,
      schedule: {}, // { Lun: "Soir", Mer: "Soir" }
    },
    settings: {
      workerUrl: "", // Vide = utilise WORKER_URL par défaut dans config.js
    },
    activeProgramId: "push-a",
    programs: structuredClone(DEFAULT_PROGRAMS),
    history: [], // [{ id, date, programId, programName, durationMin, volumeKg, setsCount, muscles, exercises }]
    lastPerfs: {}, // { exerciseId: { weight, reps, date } }
    coachMessages: [],
    scans: [],
  };
}

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      crew: { ...base.crew, ...(parsed.crew || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
      programs: Array.isArray(parsed.programs) && parsed.programs.length ? parsed.programs : base.programs,
    };
  } catch {
    return createDefaultState();
  }
}

export function getState() {
  return state;
}

export function setState(updater, { silent = false } = {}) {
  const next = typeof updater === "function" ? updater(state) : { ...state, ...updater };
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn("Impossible de sauvegarder localStorage:", err);
  }
  if (!silent) {
    listeners.forEach((fn) => fn(state));
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getActiveProgram() {
  return state.programs.find((p) => p.id === state.activeProgramId) || state.programs[0];
}

export function computeMetrics(profile = state.profile) {
  const w = Number(profile.weightKg) || 80;
  const hM = (Number(profile.heightCm) || 178) / 100;
  const bf = Math.min(50, Math.max(4, Number(profile.bodyFatPct) || 17));
  const leanKg = w * (1 - bf / 100);
  const ffmi = leanKg / (hM * hM);
  const ffmiAdj = ffmi + 6.1 * (1.8 - hM);
  return {
    leanKg: Math.round(leanKg * 10) / 10,
    ffmi: Math.round(ffmiAdj * 10) / 10,
  };
}

// Calcule la charge musculaire sur les 7 derniers jours (0 = frais, 100 = très sollicité)
export function computeMuscleLoad7d() {
  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const scores = Object.fromEntries(Object.keys(MUSCLE_LABELS).map((k) => [k, 0]));

  for (const session of state.history) {
    const ageMs = now - new Date(session.date).getTime();
    if (ageMs < 0 || ageMs > weekMs) continue;
    // Décroissance linéaire de la fatigue sur 7 jours
    const recency = Math.max(0.2, 1 - ageMs / weekMs);
    for (const m of session.muscles?.primary || []) {
      if (m in scores) scores[m] += 42 * recency;
    }
    for (const m of session.muscles?.secondary || []) {
      if (m in scores) scores[m] += 20 * recency;
    }
  }

  // Si aucune séance enregistrée récemment, prévisualise la sollicitation de la séance du jour à 0 (tout frais)
  Object.keys(scores).forEach((k) => {
    scores[k] = Math.min(100, Math.round(scores[k]));
  });
  return scores;
}

export function getWeeklySessionCount() {
  const now = new Date();
  const day = (now.getDay() + 6) % 7; // Lundi = 0
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day).getTime();
  return state.history.filter((s) => new Date(s.date).getTime() >= monday).length;
}

export function exportStateJson() {
  return JSON.stringify(state, null, 2);
}

export function importStateJson(raw) {
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || !parsed.profile) {
    throw new Error("Fichier de sauvegarde Kinetiks invalide.");
  }
  setState(() => ({ ...createDefaultState(), ...parsed }));
}
