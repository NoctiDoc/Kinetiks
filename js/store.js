import { MUSCLE_LABELS, findLocalExercise } from "./exercises-db.js";
export { MUSCLE_LABELS };

const STORAGE_KEY = "kinetiks_v2_state";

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
        freeDbId: "Incline_Dumbbell_Press",
        equipment: "dumbbell",
        primary: ["chest"],
        secondary: ["shoulders", "triceps"],
        restSec: 120,
        cue: "Banc à 30°, omoplates serrées dans le banc, coudes à 45°, contrôle de 2s en descente.",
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
        gymfitQuery: "machine chest press",
        freeDbId: "Machine_Bench_Press",
        equipment: "machine",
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
        freeDbId: "Cable_Seated_Lateral_Raise",
        equipment: "cable",
        primary: ["shoulders"],
        secondary: ["traps"],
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
        freeDbId: "Triceps_Pushdown_-_Rope_Attachment",
        equipment: "cable",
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
        freeDbId: "Wide-Grip_Lat_Pulldown",
        equipment: "cable",
        primary: ["back"],
        secondary: ["biceps", "forearms"],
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
        freeDbId: "Seated_Cable_Rows",
        equipment: "cable",
        primary: ["back", "traps"],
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
        freeDbId: "Alternate_Incline_Dumbbell_Curl",
        equipment: "dumbbell",
        primary: ["biceps"],
        secondary: ["forearms"],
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
        freeDbId: "Hack_Squat",
        equipment: "machine",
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
        freeDbId: "Romanian_Deadlift",
        equipment: "barbell",
        primary: ["hamstrings", "glutes"],
        secondary: ["back"],
        restSec: 120,
        cue: "Pousse les hanches vers l'arrière, charge collée aux cuisses, dos neutre.",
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
        freeDbId: "Standing_Calf_Raises",
        equipment: "machine",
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
      code: "",
      inGym: false,
      schedule: {},
    },
    settings: {
      workerUrl: "",
    },
    activeProgramId: "push-a",
    programs: structuredClone(DEFAULT_PROGRAMS),
    history: [],
    lastPerfs: {},
    coachMessages: [],
    scans: [],
  };
}

let state = loadState();
const listeners = new Set();

function hydrateExercises(programs) {
  return programs.map((p) => ({
    ...p,
    exercises: (p.exercises || []).map((ex) => {
      const ref = findLocalExercise(ex.id) || findLocalExercise(ex.name);
      return {
        ...ex,
        freeDbId: ex.freeDbId || ref?.freeDbId || "",
        equipment: ex.equipment || ref?.equipment || "",
        trajectory: ex.trajectory || ref?.trajectory || "",
        mistakes: ex.mistakes || ref?.mistakes || [],
      };
    }),
  }));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    const programs =
      Array.isArray(parsed.programs) && parsed.programs.length
        ? hydrateExercises(parsed.programs)
        : base.programs;
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      crew: { ...base.crew, ...(parsed.crew || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
      programs,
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

export function computeMuscleLoad7d() {
  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const scores = Object.fromEntries(Object.keys(MUSCLE_LABELS).map((k) => [k, 0]));

  for (const session of state.history) {
    const ageMs = now - new Date(session.date).getTime();
    if (ageMs < 0 || ageMs > weekMs) continue;
    const recency = Math.max(0.2, 1 - ageMs / weekMs);
    for (const m of session.muscles?.primary || []) {
      if (m in scores) scores[m] += 44 * recency;
    }
    for (const m of session.muscles?.secondary || []) {
      if (m in scores) scores[m] += 20 * recency;
    }
  }

  Object.keys(scores).forEach((k) => {
    scores[k] = Math.min(100, Math.round(scores[k]));
  });
  return scores;
}

export function getWeeklySessionCount() {
  const now = new Date();
  const day = (now.getDay() + 6) % 7;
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
