// ============================================================================
// Kinetiks Pro — Données réelles utilisateur, Programme 4J (72 variantes) & CIQUAL (60)
// 100 % déterministe, zéro donnée fictive, zéro clé API
// ============================================================================

export const USER_PROFILE = {
  sex: 'M',
  age: 31,
  heightCm: 190,
  heightM: 1.9,
  activityLabel: 'Bureau BTP + marche sur chantiers',
  postureNotes: [
    'Enroulement épaules (travail écran) : priorité tirages horizontaux, Face Pull & ouverture thoracique.',
    'Antéversion du bassin & protection lombaire : privilégier presses guidées, Hack Squat et tirages buste appuyé plutôt que charges axiales lourdes.',
    'Protection genoux (130+ kg) : Leg Curl systématique avant les presses jambes en S2.'
  ]
};

export const INITIAL_VISBODY_SCANS = [
  {
    id: 'visbody-2026-11-28',
    date: '2026-11-28',
    time: '17:21',
    score: 77,
    weight: 130.7,
    ffm: 91.9,
    leanMass: 86.5,
    smm: 53.3,
    fatMass: 38.8,
    bfp: 29.7,
    bmi: 36.2,
    whr: 1.03,
    visceralFat: 17.0,
    bmr: 2354,
    tbw: 67.3,
    icw: 42.5,
    ecw: 24.8,
    ecwRatio: 0.368,
    leftArm: 6.21,
    rightArm: 5.67,
    leftLeg: 12.84,
    rightLeg: 13.15,
    source: 'Visbody 3D #1'
  },
  {
    id: 'visbody-2026-12-05',
    date: '2026-12-05',
    time: '16:04',
    score: 76,
    weight: 133.1,
    ffm: 92.6,
    leanMass: 87.2,
    smm: 53.8,
    fatMass: 40.6,
    bfp: 30.5,
    bmi: 36.9,
    whr: 1.06,
    visceralFat: 18.0,
    bmr: 2369.5,
    tbw: 67.8,
    icw: 42.5,
    ecw: 25.2,
    ecwRatio: 0.372,
    leftArm: 6.03,
    rightArm: 5.72,
    leftLeg: 12.84,
    rightLeg: 13.06,
    source: 'Visbody 3D #2'
  }
];

export const MUSCLE_GROUPS = {
  chest: {
    key: 'chest',
    label: 'Pectoraux',
    recoveryHours: 72,
    mev: 8,
    mav: 14,
    mrv: 20,
    freeDbMuscles: ['chest']
  },
  back: {
    key: 'back',
    label: 'Dos / Dorsaux',
    recoveryHours: 72,
    mev: 10,
    mav: 16,
    mrv: 22,
    freeDbMuscles: ['lats', 'middle back', 'lower back']
  },
  shoulders: {
    key: 'shoulders',
    label: 'Épaules',
    recoveryHours: 48,
    mev: 8,
    mav: 14,
    mrv: 20,
    freeDbMuscles: ['shoulders']
  },
  quads: {
    key: 'quads',
    label: 'Quadriceps',
    recoveryHours: 84,
    mev: 8,
    mav: 14,
    mrv: 20,
    freeDbMuscles: ['quadriceps']
  },
  hamstrings: {
    key: 'hamstrings',
    label: 'Ischio-jambiers',
    recoveryHours: 72,
    mev: 6,
    mav: 12,
    mrv: 18,
    freeDbMuscles: ['hamstrings']
  },
  glutes: {
    key: 'glutes',
    label: 'Fessiers',
    recoveryHours: 72,
    mev: 4,
    mav: 10,
    mrv: 16,
    freeDbMuscles: ['glutes', 'abductors', 'adductors']
  },
  biceps: {
    key: 'biceps',
    label: 'Biceps',
    recoveryHours: 48,
    mev: 6,
    mav: 12,
    mrv: 18,
    freeDbMuscles: ['biceps']
  },
  triceps: {
    key: 'triceps',
    label: 'Triceps',
    recoveryHours: 48,
    mev: 6,
    mav: 12,
    mrv: 18,
    freeDbMuscles: ['triceps']
  },
  traps: {
    key: 'traps',
    label: 'Trapèzes',
    recoveryHours: 48,
    mev: 4,
    mav: 10,
    mrv: 16,
    freeDbMuscles: ['traps', 'neck']
  },
  abs: {
    key: 'abs',
    label: 'Abdominaux / Core',
    recoveryHours: 36,
    mev: 6,
    mav: 12,
    mrv: 18,
    freeDbMuscles: ['abdominals']
  },
  calves: {
    key: 'calves',
    label: 'Mollets',
    recoveryHours: 36,
    mev: 6,
    mav: 12,
    mrv: 16,
    freeDbMuscles: ['calves']
  },
  forearms: {
    key: 'forearms',
    label: 'Avant-bras',
    recoveryHours: 36,
    mev: 4,
    mav: 8,
    mrv: 14,
    freeDbMuscles: ['forearms']
  }
};

export const MUSCLE_ORDER = [
  'chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes',
  'biceps', 'triceps', 'traps', 'abs', 'calves', 'forearms'
];

export const CYCLES = {
  calibration: {
    key: 'calibration',
    shortLabel: 'Sem. 1–2 · Calib.',
    subLabel: '100 % · RIR 2',
    weightFactor: 1.0,
    setFactor: 1.0,
    targetRir: 2,
    setRirPlan: [2, 2, 2, 2],
    rir: 'RIR 2',
    description: 'Semaines 1–2 : prise de repères propre à 2 répétitions en réserve (RIR 2). Base 100 %.'
  },
  cruise: {
    key: 'cruise',
    shortLabel: 'Sem. 3 · Surcharge',
    subLabel: 'Auto RIR 1→0 (+4–5 %)',
    weightFactor: 1.045,
    setFactor: 1.0,
    targetRir: 0.5,
    setRirPlan: [1, 1, 0, 0],
    rir: 'RIR 1 / 1 / 0',
    description: 'Semaine 3 : charge majorée automatiquement selon la formule Epley-RIR (+4 à +5 % arrondi au palier) pour pousser à RIR 1→0.'
  },
  deload: {
    key: 'deload',
    shortLabel: 'Sem. 4 · Décharge',
    subLabel: '85 % S1–S3 · −45 % séries',
    weightFactor: 0.85,
    setFactor: 0.55,
    targetRir: 3.5,
    setRirPlan: [4, 3, 3, 3],
    rir: 'RIR 3–4',
    description: 'Semaine 4 (Deload) : 85 % de vos charges réelles validées en Sem. 1–3 et −45 % de séries, sans jamais écraser vos références 100 %.'
  }
};

// ----------------------------------------------------------------------------
// PROGRAMME PRINCIPAL HAUT / BAS 4 JOURS — 24 EXERCICES × 3 VARIANTES = 72 IDs UNIQUES
// ----------------------------------------------------------------------------
export const WORKOUT_PROGRAM = [
  {
    id: 'S1',
    code: 'S1',
    shortName: 'Haut Poussée',
    name: 'S1 · Haut Poussée & Épaules',
    focus: 'Pectoraux, deltoïdes antérieurs/latéraux et triceps (épaule sécurisée)',
    targetMuscles: ['chest', 'shoulders', 'triceps'],
    exercises: [
      {
        id: 's1_e1',
        name: 'Développé incliné (30°)',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Banc à 30° max, omoplates serrées et basses pour ouvrir la cage (anti-posture bureau).',
        primaryMuscles: ['chest'],
        secondaryMuscles: ['shoulders', 'triceps'],
        sets: 4,
        repMin: 8,
        repMax: 10,
        restSec: 120,
        variants: {
          A: { name: 'Haltères incliné 30°', freeDbId: 'Incline_Dumbbell_Press', searchKey: 'incline dumbbell press', gifQuery: 'incline dumbbell press', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 26 },
          B: { name: 'Convergent incliné machine', freeDbId: 'Leverage_Incline_Chest_Press', searchKey: 'leverage incline chest press', gifQuery: 'incline chest press machine', equipment: 'Machine', ratio: 1.35, step: 2.5, defaultWeight: 70 },
          C: { name: 'Développé incliné Smith', freeDbId: 'Smith_Machine_Incline_Bench_Press', searchKey: 'smith machine incline bench press', gifQuery: 'smith incline bench press', equipment: 'Smith', ratio: 1.25, step: 2.5, defaultWeight: 65 }
        }
      },
      {
        id: 's1_e2',
        name: 'Chest Press / Développé couché',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Trajectoire guidée prioritaire : lombaires plaquées sans cambrure excessive, coudes à 45°.',
        primaryMuscles: ['chest'],
        secondaryMuscles: ['triceps', 'shoulders'],
        sets: 3,
        repMin: 8,
        repMax: 12,
        restSec: 105,
        variants: {
          A: { name: 'Chest Press assis machine', freeDbId: 'Machine_Bench_Press', searchKey: 'machine bench press', gifQuery: 'machine chest press', equipment: 'Machine', ratio: 1.0, step: 2.5, defaultWeight: 75 },
          B: { name: 'Développé couché haltères', freeDbId: 'Dumbbell_Bench_Press', searchKey: 'dumbbell bench press', gifQuery: 'dumbbell bench press', equipment: 'Haltères', ratio: 0.38, step: 2, defaultWeight: 28 },
          C: { name: 'Développé couché Smith', freeDbId: 'Smith_Machine_Bench_Press', searchKey: 'smith machine bench press', gifQuery: 'smith bench press', equipment: 'Smith', ratio: 0.95, step: 2.5, defaultWeight: 70 }
        }
      },
      {
        id: 's1_e3',
        name: 'Développé militaire assis (75–80°)',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Dossier incliné 75–80° (jamais 90° strict) pour éviter la compression lombaire et le conflit sous-acromial.',
        primaryMuscles: ['shoulders'],
        secondaryMuscles: ['triceps', 'traps'],
        sets: 3,
        repMin: 8,
        repMax: 12,
        restSec: 105,
        variants: {
          A: { name: 'Militaire haltères assis', freeDbId: 'Seated_Dumbbell_Press', searchKey: 'seated dumbbell press', gifQuery: 'seated dumbbell shoulder press', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 20 },
          B: { name: 'Shoulder Press machine', freeDbId: 'Machine_Shoulder_Military_Press', searchKey: 'machine shoulder military press', gifQuery: 'machine shoulder press', equipment: 'Machine', ratio: 2.4, step: 2.5, defaultWeight: 47.5 },
          C: { name: 'Militaire assis Smith', freeDbId: 'Smith_Machine_Overhead_Shoulder_Press', searchKey: 'smith machine overhead shoulder press', gifQuery: 'smith shoulder press', equipment: 'Smith', ratio: 2.2, step: 2.5, defaultWeight: 45 }
        }
      },
      {
        id: 's1_e4',
        name: 'Élévations latérales',
        role: 'accessory',
        unilateralArm: true,
        biomechNote: 'Plan scapulaire (~30° vers l’avant), épaules basses sans hausser les trapèzes supérieurs.',
        primaryMuscles: ['shoulders'],
        secondaryMuscles: ['traps'],
        sets: 4,
        repMin: 12,
        repMax: 15,
        restSec: 75,
        variants: {
          A: { name: 'Élévations latérales poulie basse', freeDbId: 'Cable_Seated_Lateral_Raise', searchKey: 'cable seated lateral raise', gifQuery: 'cable lateral raise', equipment: 'Poulie', ratio: 1.0, step: 2.5, defaultWeight: 7.5 },
          B: { name: 'Élévations latérales haltères', freeDbId: 'Side_Lateral_Raise', searchKey: 'side lateral raise', gifQuery: 'dumbbell lateral raise', equipment: 'Haltères', ratio: 1.33, step: 2, defaultWeight: 10 },
          C: { name: 'Élévations latérales machine', freeDbId: 'Seated_Side_Lateral_Raise', searchKey: 'seated side lateral raise', gifQuery: 'seated lateral raise', equipment: 'Machine', ratio: 4.0, step: 2.5, defaultWeight: 30 }
        }
      },
      {
        id: 's1_e5',
        name: 'Écartés pectoraux',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Étirement contrôlé sans décoller les omoplates ni casser l’avant de l’épaule.',
        primaryMuscles: ['chest'],
        secondaryMuscles: ['shoulders'],
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSec: 75,
        variants: {
          A: { name: 'Pec Deck / Butterfly machine', freeDbId: 'Butterfly', searchKey: 'butterfly pec deck', gifQuery: 'butterfly machine fly', equipment: 'Machine', ratio: 1.0, step: 2.5, defaultWeight: 55 },
          B: { name: 'Écartés poulie vis-à-vis', freeDbId: 'Cable_Crossover', searchKey: 'cable crossover', gifQuery: 'cable crossover fly', equipment: 'Poulie', ratio: 0.32, step: 2.5, defaultWeight: 17.5 },
          C: { name: 'Écartés haltères banc incliné', freeDbId: 'Incline_Dumbbell_Flyes', searchKey: 'incline dumbbell flyes', gifQuery: 'incline dumbbell fly', equipment: 'Haltères', ratio: 0.25, step: 2, defaultWeight: 14 }
        }
      },
      {
        id: 's1_e6',
        name: 'Extension triceps unilatérale',
        role: 'accessory',
        unilateralArm: true,
        biomechNote: 'Coude fixé près du buste, extension complète contrôlée sans tricher avec l’épaule.',
        primaryMuscles: ['triceps'],
        secondaryMuscles: ['forearms'],
        sets: 3,
        repMin: 10,
        repMax: 14,
        restSec: 75,
        variants: {
          A: { name: 'Extension poulie haute unilatérale', freeDbId: 'Cable_One_Arm_Tricep_Extension', searchKey: 'cable one arm tricep extension', gifQuery: 'one arm cable tricep extension', equipment: 'Poulie', ratio: 1.0, step: 2.5, defaultWeight: 15 },
          B: { name: 'Extension poulie haute corde', freeDbId: 'Triceps_Pushdown_-_Rope_Attachment', searchKey: 'triceps pushdown rope', gifQuery: 'cable rope triceps pushdown', equipment: 'Poulie', ratio: 1.85, step: 2.5, defaultWeight: 27.5 },
          C: { name: 'Kickback poulie basse unilatéral', freeDbId: 'Tricep_Dumbbell_Kickback', searchKey: 'tricep dumbbell kickback', gifQuery: 'tricep kickback', equipment: 'Haltère/Poulie', ratio: 0.67, step: 2, defaultWeight: 10 }
        }
      }
    ]
  },

  {
    id: 'S2',
    code: 'S2',
    shortName: 'Bas Quads',
    name: 'S2 · Bas Dominante Quads & Core',
    focus: 'Pré-fatigue ischios protectrice genoux, quadriceps sans charge axiale, mollets & anti-cambrure',
    targetMuscles: ['quads', 'hamstrings', 'calves', 'abs'],
    exercises: [
      {
        id: 's2_e1',
        name: 'Leg Curl (pré-fatigue genoux)',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Toujours en #1 : lubrifie et stabilise l’articulation du genou avant toute presse lourde.',
        primaryMuscles: ['hamstrings'],
        secondaryMuscles: ['calves'],
        sets: 3,
        repMin: 10,
        repMax: 14,
        restSec: 90,
        variants: {
          A: { name: 'Leg Curl assis machine', freeDbId: 'Seated_Leg_Curl', searchKey: 'seated leg curl', gifQuery: 'seated leg curl', equipment: 'Machine', ratio: 1.0, step: 2.5, defaultWeight: 55 },
          B: { name: 'Leg Curl allongé machine', freeDbId: 'Lying_Leg_Curls', searchKey: 'lying leg curls', gifQuery: 'lying leg curl', equipment: 'Machine', ratio: 0.9, step: 2.5, defaultWeight: 50 },
          C: { name: 'Leg Curl debout unilatéral', freeDbId: 'Standing_Leg_Curl', searchKey: 'standing leg curl', gifQuery: 'standing leg curl', equipment: 'Machine', ratio: 0.45, step: 2.5, defaultWeight: 25 }
        }
      },
      {
        id: 's2_e2',
        name: 'Presse inclinée / Hack Squat',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Dos et sacrum collés au dossier sur toute l’amplitude (stopper juste avant que le bassin ne s’enroule).',
        primaryMuscles: ['quads'],
        secondaryMuscles: ['glutes', 'hamstrings'],
        sets: 4,
        repMin: 8,
        repMax: 12,
        restSec: 150,
        variants: {
          A: { name: 'Presse à cuisses inclinée 45°', freeDbId: 'Leg_Press', searchKey: 'leg press', gifQuery: 'sled 45 leg press', equipment: 'Presse', ratio: 1.0, step: 5, defaultWeight: 160 },
          B: { name: 'Hack Squat machine guidée', freeDbId: 'Hack_Squat', searchKey: 'hack squat', gifQuery: 'sled hack squat', equipment: 'Machine', ratio: 0.62, step: 5, defaultWeight: 100 },
          C: { name: 'Presse horizontale assise', freeDbId: 'Seated_Leg_Press', searchKey: 'seated leg press', gifQuery: 'seated leg press', equipment: 'Machine', ratio: 0.8, step: 5, defaultWeight: 130 }
        }
      },
      {
        id: 's2_e3',
        name: 'Leg Extension',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Axe du genou aligné avec l’axe de la machine, tempo 2-1-2 sans à-coup en bas.',
        primaryMuscles: ['quads'],
        secondaryMuscles: [],
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSec: 90,
        variants: {
          A: { name: 'Leg Extension bilatéral', freeDbId: 'Leg_Extensions', searchKey: 'leg extensions', gifQuery: 'lever leg extension', equipment: 'Machine', ratio: 1.0, step: 2.5, defaultWeight: 60 },
          B: { name: 'Presse unilatérale (quads)', freeDbId: 'Single_Leg_Press', searchKey: 'single leg press', gifQuery: 'single leg press', equipment: 'Presse', ratio: 1.15, step: 5, defaultWeight: 70 },
          C: { name: 'Goblet Squat talon surélevé', freeDbId: 'Goblet_Squat', searchKey: 'goblet squat', gifQuery: 'dumbbell goblet squat', equipment: 'Haltère', ratio: 0.4, step: 2, defaultWeight: 24 }
        }
      },
      {
        id: 's2_e4',
        name: 'Fentes arrières / Split Squat',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Fente arrière privilégiée : réduit les forces de cisaillement antérieur sur la rotule vs fente avant.',
        primaryMuscles: ['quads', 'glutes'],
        secondaryMuscles: ['hamstrings'],
        sets: 3,
        repMin: 8,
        repMax: 10,
        restSec: 105,
        variants: {
          A: { name: 'Fentes arrières haltères', freeDbId: 'Dumbbell_Rear_Lunge', searchKey: 'dumbbell rear lunge', gifQuery: 'dumbbell rear lunge', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 16 },
          B: { name: 'Bulgarian Split Squat haltères', freeDbId: 'Single_Leg_Squat_Dumbbell', searchKey: 'bulgarian split squat dumbbell', gifQuery: 'dumbbell split squat', equipment: 'Haltères', ratio: 0.88, step: 2, defaultWeight: 14 },
          C: { name: 'Split Squat guidé Smith', freeDbId: 'Smith_Single-Leg_Split_Squat', searchKey: 'smith single leg split squat', gifQuery: 'smith split squat', equipment: 'Smith', ratio: 2.5, step: 2.5, defaultWeight: 40 }
        }
      },
      {
        id: 's2_e5',
        name: 'Mollets contrôlés',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Pause de 2 secondes en bas (étirement complet) pour neutraliser le rebond du tendon d’Achille.',
        primaryMuscles: ['calves'],
        secondaryMuscles: [],
        sets: 4,
        repMin: 12,
        repMax: 16,
        restSec: 60,
        variants: {
          A: { name: 'Mollets presse à cuisses', freeDbId: 'Calf_Press_On_The_Leg_Press_Machine', searchKey: 'calf press on the leg press machine', gifQuery: 'sled calf press', equipment: 'Presse', ratio: 1.0, step: 5, defaultWeight: 110 },
          B: { name: 'Mollets assis machine', freeDbId: 'Seated_Calf_Raise', searchKey: 'seated calf raise', gifQuery: 'seated calf raise', equipment: 'Machine', ratio: 0.45, step: 2.5, defaultWeight: 50 },
          C: { name: 'Mollets debout machine', freeDbId: 'Standing_Calf_Raises', searchKey: 'standing calf raises', gifQuery: 'standing calf raise', equipment: 'Machine', ratio: 0.72, step: 2.5, defaultWeight: 80 }
        }
      },
      {
        id: 's2_e6',
        name: 'Pallof Press / Core anti-cambrure',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Rétroversion active du bassin (fessiers contractés) pour corriger l’antéversion et protéger L4–L5.',
        primaryMuscles: ['abs'],
        secondaryMuscles: ['glutes'],
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSec: 60,
        variants: {
          A: { name: 'Pallof Press poulie anti-rotation', freeDbId: 'Pallof_Press', searchKey: 'pallof press', gifQuery: 'cable pallof press', equipment: 'Poulie', ratio: 1.0, step: 2.5, defaultWeight: 15 },
          B: { name: 'Dead Bug lombaires plaquées', freeDbId: 'Dead_Bug', searchKey: 'dead bug', gifQuery: 'dead bug', equipment: 'Poids du corps', ratio: 0.0, step: 2.5, defaultWeight: 0 },
          C: { name: 'Crunch poulie haute agenouillé', freeDbId: 'Cable_Crunch', searchKey: 'cable crunch', gifQuery: 'cable kneeling crunch', equipment: 'Poulie', ratio: 2.5, step: 2.5, defaultWeight: 37.5 }
        }
      }
    ]
  },

  {
    id: 'S3',
    code: 'S3',
    shortName: 'Haut Tirage',
    name: 'S3 · Haut Tirage Dos, Posture & Biceps',
    focus: 'Correction posture bureau BTP (rétraction scapulaire, deltoïde postérieur) & rattrapage bras droit',
    targetMuscles: ['back', 'traps', 'shoulders', 'biceps', 'forearms'],
    exercises: [
      {
        id: 's3_e1',
        name: 'Tirage vertical',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Abaisser d’abord les épaules avant de fléchir les coudes ; tirer vers le haut des pectoraux.',
        primaryMuscles: ['back'],
        secondaryMuscles: ['biceps', 'forearms'],
        sets: 4,
        repMin: 8,
        repMax: 12,
        restSec: 120,
        variants: {
          A: { name: 'Tirage vertical prise large', freeDbId: 'Wide-Grip_Lat_Pulldown', searchKey: 'wide grip lat pulldown', gifQuery: 'wide grip lat pulldown', equipment: 'Poulie', ratio: 1.0, step: 2.5, defaultWeight: 67.5 },
          B: { name: 'Tirage vertical prise neutre/serrée', freeDbId: 'Close-Grip_Front_Lat_Pulldown', searchKey: 'close grip front lat pulldown', gifQuery: 'close grip lat pulldown', equipment: 'Poulie', ratio: 1.04, step: 2.5, defaultWeight: 70 },
          C: { name: 'Tractions assistées machine', freeDbId: 'Machine_Assisted_Pull-Up', searchKey: 'assisted pull up', gifQuery: 'assisted pull up', equipment: 'Machine', ratio: 0.75, step: 2.5, defaultWeight: 50 }
        }
      },
      {
        id: 's3_e2',
        name: 'Rowing buste appuyé',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Appui thoracique strict : zéro cisaillement lombaire, squeeze des rhomboïdes 1s en fin de course.',
        primaryMuscles: ['back'],
        secondaryMuscles: ['traps', 'biceps', 'forearms'],
        sets: 4,
        repMin: 8,
        repMax: 12,
        restSec: 105,
        variants: {
          A: { name: 'Rowing machine buste appuyé', freeDbId: 'Leverage_Iso_Row', searchKey: 'leverage iso row', gifQuery: 'chest supported row machine', equipment: 'Machine', ratio: 1.0, step: 2.5, defaultWeight: 65 },
          B: { name: 'Rowing haltères banc incliné', freeDbId: 'Dumbbell_Incline_Row', searchKey: 'dumbbell incline row', gifQuery: 'incline dumbbell row', equipment: 'Haltères', ratio: 0.37, step: 2, defaultWeight: 24 },
          C: { name: 'T-Bar Row buste appuyé', freeDbId: 'Lying_T-Bar_Row', searchKey: 'lying t-bar row', gifQuery: 'chest supported t bar row', equipment: 'Machine', ratio: 0.85, step: 2.5, defaultWeight: 55 }
        }
      },
      {
        id: 's3_e3',
        name: 'Tirage horizontal unilatéral',
        role: 'compound',
        unilateralArm: true,
        biomechNote: 'Tirer le coude vers la hanche sans tourner le tronc. Parfait pour rééquilibrer le côté droit.',
        primaryMuscles: ['back'],
        secondaryMuscles: ['biceps', 'traps', 'forearms'],
        sets: 3,
        repMin: 10,
        repMax: 12,
        restSec: 90,
        variants: {
          A: { name: 'Tirage poulie basse unilatéral', freeDbId: 'Seated_One-arm_Cable_Pulley_Rows', searchKey: 'seated one arm cable pulley rows', gifQuery: 'one arm cable row', equipment: 'Poulie', ratio: 1.0, step: 2.5, defaultWeight: 35 },
          B: { name: 'Rowing haltère appui banc', freeDbId: 'One-Arm_Dumbbell_Row', searchKey: 'one arm dumbbell row', gifQuery: 'one arm dumbbell row', equipment: 'Haltère', ratio: 0.86, step: 2, defaultWeight: 30 },
          C: { name: 'Tirage assis poulie prise neutre', freeDbId: 'Seated_Cable_Rows', searchKey: 'seated cable rows', gifQuery: 'seated cable row', equipment: 'Poulie', ratio: 1.85, step: 2.5, defaultWeight: 65 }
        }
      },
      {
        id: 's3_e4',
        name: 'Face Pull / Rear Delt (posture bureau)',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Rotation externe en fin de tirage (pouces vers l’arrière) : antidote direct aux épaules enroulées.',
        primaryMuscles: ['shoulders', 'traps'],
        secondaryMuscles: ['back'],
        sets: 4,
        repMin: 14,
        repMax: 18,
        restSec: 60,
        variants: {
          A: { name: 'Face Pull poulie corde', freeDbId: 'Face_Pull', searchKey: 'face pull', gifQuery: 'cable face pull', equipment: 'Poulie', ratio: 1.0, step: 2.5, defaultWeight: 22.5 },
          B: { name: 'Reverse Pec Deck machine', freeDbId: 'Reverse_Machine_Flyes', searchKey: 'reverse machine flyes', gifQuery: 'reverse pec deck fly', equipment: 'Machine', ratio: 2.0, step: 2.5, defaultWeight: 45 },
          C: { name: 'Oiseau haltères banc incliné', freeDbId: 'Seated_Bent-Over_Rear_Delt_Raise', searchKey: 'rear delt raise', gifQuery: 'rear delt dumbbell fly', equipment: 'Haltères', ratio: 0.44, step: 2, defaultWeight: 10 }
        }
      },
      {
        id: 's3_e5',
        name: 'Curl incliné (chef long biceps)',
        role: 'accessory',
        unilateralArm: true,
        biomechNote: 'Coudes en arrière du buste sur banc 45–60°, phase excentrique lente de 3s.',
        primaryMuscles: ['biceps'],
        secondaryMuscles: ['forearms'],
        sets: 3,
        repMin: 10,
        repMax: 14,
        restSec: 75,
        variants: {
          A: { name: 'Curl haltères banc incliné', freeDbId: 'Incline_Dumbbell_Curl', searchKey: 'incline dumbbell curl', gifQuery: 'incline dumbbell curl', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 12 },
          B: { name: 'Curl poulie basse unilatéral', freeDbId: 'One_Arm_Dumbbell_Preacher_Curl', searchKey: 'one arm preacher curl', gifQuery: 'cable one arm curl', equipment: 'Poulie/Haltère', ratio: 1.0, step: 2, defaultWeight: 12 },
          C: { name: 'Curl concentré unilatéral', freeDbId: 'Concentration_Curls', searchKey: 'concentration curls', gifQuery: 'concentration curl', equipment: 'Haltère', ratio: 1.0, step: 2, defaultWeight: 12 }
        }
      },
      {
        id: 's3_e6',
        name: 'Curl marteau (brachial & avant-bras)',
        role: 'accessory',
        unilateralArm: true,
        biomechNote: 'Prise neutre poignet verrouillé : renforce le brachial et équilibre le volume du bras droit.',
        primaryMuscles: ['biceps', 'forearms'],
        secondaryMuscles: [],
        sets: 3,
        repMin: 10,
        repMax: 14,
        restSec: 75,
        variants: {
          A: { name: 'Curl marteau haltères alterné', freeDbId: 'Hammer_Curls', searchKey: 'hammer curls', gifQuery: 'dumbbell hammer curl', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 14 },
          B: { name: 'Curl marteau poulie corde', freeDbId: 'Cable_Hammer_Curls_-_Rope_Attachment', searchKey: 'cable hammer curls rope', gifQuery: 'cable rope hammer curl', equipment: 'Poulie', ratio: 1.95, step: 2.5, defaultWeight: 27.5 },
          C: { name: 'Curl marteau en travers (Cross-Body)', freeDbId: 'Cross_Body_Hammer_Curl', searchKey: 'cross body hammer curl', gifQuery: 'cross body hammer curl', equipment: 'Haltères', ratio: 0.9, step: 2, defaultWeight: 12 }
        }
      }
    ]
  },

  {
    id: 'S4',
    code: 'S4',
    shortName: 'Postérieur + Z2',
    name: 'S4 · Chaîne Postérieure, Rappel Bras & Zone 2',
    focus: 'Fessiers/ischios anti-antéversion, rappel triceps/pecs, gainage profond & cardio métabolique Zone 2',
    targetMuscles: ['glutes', 'hamstrings', 'chest', 'triceps', 'abs'],
    exercises: [
      {
        id: 's4_e1',
        name: 'Hip Thrust (puissance fessiers)',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Menton rentré, regard devant soi, verrouillage en rétroversion pelvienne sans hyperextension lombaire.',
        primaryMuscles: ['glutes'],
        secondaryMuscles: ['hamstrings', 'quads'],
        sets: 4,
        repMin: 8,
        repMax: 12,
        restSec: 120,
        variants: {
          A: { name: 'Hip Thrust barre / machine', freeDbId: 'Barbell_Hip_Thrust', searchKey: 'barbell hip thrust', gifQuery: 'barbell hip thrust', equipment: 'Barre/Machine', ratio: 1.0, step: 5, defaultWeight: 100 },
          B: { name: 'Pont fessier au sol (Glute Bridge)', freeDbId: 'Barbell_Glute_Bridge', searchKey: 'barbell glute bridge', gifQuery: 'barbell glute bridge', equipment: 'Barre', ratio: 0.9, step: 5, defaultWeight: 90 },
          C: { name: 'Pull-Through poulie basse', freeDbId: 'Pull_Through', searchKey: 'pull through', gifQuery: 'cable pull through', equipment: 'Poulie', ratio: 0.4, step: 2.5, defaultWeight: 40 }
        }
      },
      {
        id: 's4_e2',
        name: 'Soulevé de terre roumain (RDL)',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Charnière de hanche pure, charge modérée et contrôlée : stopper mi-tibia dès que les hanches reculent au max.',
        primaryMuscles: ['hamstrings', 'glutes'],
        secondaryMuscles: ['back', 'forearms'],
        sets: 3,
        repMin: 8,
        repMax: 10,
        restSec: 120,
        variants: {
          A: { name: 'RDL haltères contrôlé', freeDbId: 'Romanian_Deadlift_With_Dumbbells', searchKey: 'romanian deadlift with dumbbells', gifQuery: 'dumbbell romanian deadlift', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 26 },
          B: { name: 'RDL barre (charge modérée)', freeDbId: 'Romanian_Deadlift', searchKey: 'romanian deadlift', gifQuery: 'barbell romanian deadlift', equipment: 'Barre', ratio: 2.3, step: 2.5, defaultWeight: 60 },
          C: { name: 'Hyperextensions banc 45° fessiers', freeDbId: 'Hyperextensions_Back_Extensions', searchKey: 'hyperextensions back extensions', gifQuery: 'back extension', equipment: 'Banc 45°', ratio: 0.4, step: 2.5, defaultWeight: 10 }
        }
      },
      {
        id: 's4_e3',
        name: 'Dips assistés / Décliné',
        role: 'compound',
        unilateralArm: false,
        biomechNote: 'Buste légèrement penché, amplitude confortable sans descendre sous le niveau des coudes si tension épaule.',
        primaryMuscles: ['chest', 'triceps'],
        secondaryMuscles: ['shoulders'],
        sets: 3,
        repMin: 8,
        repMax: 12,
        restSec: 105,
        variants: {
          A: { name: 'Dips machine assistés', freeDbId: 'Dip_Machine', searchKey: 'dip machine', gifQuery: 'assisted chest dip', equipment: 'Machine', ratio: 1.0, step: 2.5, defaultWeight: 55 },
          B: { name: 'Développé décliné haltères', freeDbId: 'Decline_Dumbbell_Bench_Press', searchKey: 'decline dumbbell bench press', gifQuery: 'decline dumbbell press', equipment: 'Haltères', ratio: 0.48, step: 2, defaultWeight: 26 },
          C: { name: 'Développé décliné Smith', freeDbId: 'Smith_Machine_Decline_Press', searchKey: 'smith machine decline press', gifQuery: 'smith decline bench press', equipment: 'Smith', ratio: 1.2, step: 2.5, defaultWeight: 65 }
        }
      },
      {
        id: 's4_e4',
        name: 'Extension triceps chef long',
        role: 'accessory',
        unilateralArm: true,
        biomechNote: 'Bras en élévation pour étirer pleinement le chef long ; priorité absolue au Bras Droit.',
        primaryMuscles: ['triceps'],
        secondaryMuscles: [],
        sets: 3,
        repMin: 10,
        repMax: 14,
        restSec: 75,
        variants: {
          A: { name: 'Extension nuque haltère 1 bras', freeDbId: 'Standing_One-Arm_Dumbbell_Triceps_Extension', searchKey: 'one arm dumbbell triceps extension', gifQuery: 'one arm overhead dumbbell extension', equipment: 'Haltère', ratio: 1.0, step: 2, defaultWeight: 12 },
          B: { name: 'Extension nuque poulie haute corde', freeDbId: 'Cable_Rope_Overhead_Triceps_Extension', searchKey: 'cable rope overhead triceps extension', gifQuery: 'cable overhead triceps extension', equipment: 'Poulie', ratio: 2.1, step: 2.5, defaultWeight: 25 },
          C: { name: 'Barre au front haltères incliné', freeDbId: 'Decline_Dumbbell_Triceps_Extension', searchKey: 'dumbbell triceps extension', gifQuery: 'dumbbell lying triceps extension', equipment: 'Haltères', ratio: 1.0, step: 2, defaultWeight: 12 }
        }
      },
      {
        id: 's4_e5',
        name: 'Gainage / Abdos profonds',
        role: 'accessory',
        unilateralArm: false,
        biomechNote: 'Expiration forcée + contraction fessiers pour maintenir le dos neutre (zéro creux lombaire).',
        primaryMuscles: ['abs'],
        secondaryMuscles: ['shoulders'],
        sets: 3,
        repMin: 12,
        repMax: 16,
        restSec: 60,
        variants: {
          A: { name: 'Planche frontale RKC (sec)', freeDbId: 'Plank', searchKey: 'plank', gifQuery: 'front plank', equipment: 'Poids du corps', ratio: 1.0, step: 2.5, defaultWeight: 0 },
          B: { name: 'Ab Roller sur genoux', freeDbId: 'Ab_Roller', searchKey: 'ab roller', gifQuery: 'wheel rollout', equipment: 'Roue abdos', ratio: 1.0, step: 2.5, defaultWeight: 0 },
          C: { name: 'Relevé de genoux chaise romaine', freeDbId: 'Hanging_Leg_Raise', searchKey: 'hanging leg raise', gifQuery: 'captain chair knee raise', equipment: 'Chaise romaine', ratio: 1.0, step: 2.5, defaultWeight: 0 }
        }
      },
      {
        id: 's4_e6',
        name: 'Cardio Zone 2 ACSM (25–30 min)',
        role: 'cardio',
        isCardio: true,
        unilateralArm: false,
        biomechNote: 'Tapis incliné 6–8 % à 4,2–4,5 km/h SANS tenir les poignées (FC cible ~122–135 bpm, respiration nasale).',
        primaryMuscles: ['calves', 'glutes'],
        secondaryMuscles: ['quads', 'hamstrings'],
        sets: 1,
        repMin: 25,
        repMax: 30,
        restSec: 60,
        variants: {
          A: { name: 'Tapis incliné 6–8 % · 4,3 km/h', freeDbId: 'Walking_Treadmill', searchKey: 'walking treadmill', gifQuery: 'walking on incline treadmill', equipment: 'Tapis', ratio: 1.0, step: 0.5, defaultWeight: 7 },
          B: { name: 'Elliptique Zone 2 (sans impact)', freeDbId: 'Elliptical_Trainer', searchKey: 'elliptical trainer', gifQuery: 'elliptical', equipment: 'Elliptique', ratio: 1.0, step: 1, defaultWeight: 8 },
          C: { name: 'Vélo assis dossier Zone 2', freeDbId: 'Recumbent_Bike', searchKey: 'recumbent bike', gifQuery: 'stationary bike', equipment: 'Vélo assis', ratio: 1.0, step: 1, defaultWeight: 10 }
        }
      }
    ]
  }
];

// ----------------------------------------------------------------------------
// BASE EMBARQUÉE DE 60 ALIMENTS FRANÇAIS CIQUAL (valeurs pour 100 g)
// ----------------------------------------------------------------------------
export const CIQUAL_FOODS = [
  // Protéines animales & laitières (18)
  { id: 'ciq_01', name: 'Blanc de poulet cuit', category: 'Protéines', kcal: 165, p: 31.0, c: 0.0, f: 3.6, aliases: ['poulet', 'blanc de poulet', 'filet de poulet', 'escalope poulet', 'aiguillette poulet'], unitWeights: { unit: 150, filet: 150, escalope: 150 } },
  { id: 'ciq_02', name: 'Escalope de dinde cuite', category: 'Protéines', kcal: 147, p: 30.1, c: 0.0, f: 2.2, aliases: ['dinde', 'escalope de dinde', 'filet de dinde', 'blanc de dinde'], unitWeights: { unit: 150, escalope: 150 } },
  { id: 'ciq_03', name: 'Steak haché boeuf 5 % MG', category: 'Protéines', kcal: 137, p: 21.5, c: 0.0, f: 5.0, aliases: ['steak hache 5', 'boeuf 5', 'steak 5%', 'viande hachee 5', 'boeuf maigre', 'steak'], unitWeights: { unit: 125, steak: 125 } },
  { id: 'ciq_04', name: 'Steak haché boeuf 15 % MG', category: 'Protéines', kcal: 215, p: 19.5, c: 0.0, f: 15.0, aliases: ['steak hache 15', 'boeuf 15', 'steak 15%'], unitWeights: { unit: 125, steak: 125 } },
  { id: 'ciq_05', name: 'Pavé de saumon cuit', category: 'Protéines', kcal: 206, p: 22.1, c: 0.0, f: 12.4, aliases: ['saumon', 'pave de saumon', 'saumon fume'], unitWeights: { unit: 140, pave: 140, tranche: 40 } },
  { id: 'ciq_06', name: 'Cabillaud / Colin cuit', category: 'Protéines', kcal: 88, p: 19.8, c: 0.0, f: 0.7, aliases: ['cabillaud', 'colin', 'merlu', 'poisson blanc', 'dos de cabillaud'], unitWeights: { unit: 140, filet: 140 } },
  { id: 'ciq_07', name: 'Thon au naturel (égoutté)', category: 'Protéines', kcal: 116, p: 26.0, c: 0.0, f: 1.0, aliases: ['thon', 'thon naturel', 'thon en boite'], unitWeights: { unit: 140, boite: 140 } },
  { id: 'ciq_08', name: 'Crevettes roses décortiquées', category: 'Protéines', kcal: 99, p: 20.9, c: 0.2, f: 1.5, aliases: ['crevettes', 'crevette'], unitWeights: { unit: 15 } },
  { id: 'ciq_09', name: 'Oeuf entier (calibre M/L)', category: 'Protéines', kcal: 143, p: 12.6, c: 0.7, f: 9.5, aliases: ['oeuf', 'oeufs', 'œuf', 'œufs', 'oeuf entier', 'oeuf dur', 'oeuf au plat', 'omelette'], unitWeights: { unit: 60 } },
  { id: 'ciq_10', name: 'Blanc d’oeuf liquide/cuit', category: 'Protéines', kcal: 52, p: 10.9, c: 0.7, f: 0.2, aliases: ['blanc d oeuf', 'blancs d oeuf', 'blanc oeuf', 'blancs oeufs'], unitWeights: { unit: 35 } },
  { id: 'ciq_11', name: 'Jambon blanc dégraissé', category: 'Protéines', kcal: 112, p: 21.0, c: 0.8, f: 2.6, aliases: ['jambon', 'jambon blanc', 'tranche de jambon'], unitWeights: { unit: 40, tranche: 40 } },
  { id: 'ciq_12', name: 'Skyr nature 0 %', category: 'Laitages', kcal: 63, p: 10.0, c: 4.0, f: 0.2, aliases: ['skyr', 'skyr 0', 'skyr nature'], unitWeights: { unit: 150, pot: 150 } },
  { id: 'ciq_13', name: 'Fromage blanc 0 % MG', category: 'Laitages', kcal: 48, p: 8.0, c: 3.8, f: 0.1, aliases: ['fromage blanc', 'fromage blanc 0', 'fb 0'], unitWeights: { unit: 100, pot: 100, cas: 25 } },
  { id: 'ciq_14', name: 'Yaourt grec nature', category: 'Laitages', kcal: 118, p: 5.5, c: 4.5, f: 9.0, aliases: ['yaourt grec', 'yahourt grec', 'yaourt'], unitWeights: { unit: 150, pot: 150 } },
  { id: 'ciq_15', name: 'Whey Isolate (poudre)', category: 'Protéines', kcal: 375, p: 84.0, c: 4.0, f: 1.5, aliases: ['whey', 'whey isolate', 'whey isolat', 'proteine en poudre', 'shaker', 'scoop whey'], unitWeights: { unit: 30, scoop: 30, dose: 30 } },
  { id: 'ciq_16', name: 'Caséine micellaire (poudre)', category: 'Protéines', kcal: 360, p: 80.0, c: 5.0, f: 1.8, aliases: ['caseine', 'caséine'], unitWeights: { unit: 30, scoop: 30, dose: 30 } },
  { id: 'ciq_17', name: 'Lait demi-écrémé', category: 'Laitages', kcal: 46, p: 3.2, c: 4.8, f: 1.6, aliases: ['lait', 'lait demi ecreme'], unitWeights: { unit: 250, verre: 250 } },
  { id: 'ciq_18', name: 'Tofu nature ferme', category: 'Protéines', kcal: 128, p: 13.5, c: 1.9, f: 7.2, aliases: ['tofu'], unitWeights: { unit: 100 } },

  // Féculents & Glucides (15)
  { id: 'ciq_19', name: 'Riz basmati cuit', category: 'Glucides', kcal: 121, p: 2.7, c: 26.5, f: 0.3, aliases: ['riz', 'riz basmati', 'riz blanc', 'riz cuit', 'riz complet'], unitWeights: { unit: 150, portion: 150, cas: 25 } },
  { id: 'ciq_20', name: 'Riz basmati cru (pesé sec)', category: 'Glucides', kcal: 350, p: 8.2, c: 77.5, f: 0.7, aliases: ['riz cru', 'riz basmati cru', 'riz sec'], unitWeights: { unit: 80 } },
  { id: 'ciq_21', name: 'Pâtes complètes cuites', category: 'Glucides', kcal: 138, p: 5.3, c: 26.2, f: 0.9, aliases: ['pates', 'pates completes', 'pates cuites', 'spaghetti', 'coquillettes', 'penne'], unitWeights: { unit: 180, portion: 180 } },
  { id: 'ciq_22', name: 'Pâtes sèches (pesées crues)', category: 'Glucides', kcal: 355, p: 12.5, c: 71.0, f: 1.8, aliases: ['pates crues', 'pates seches'], unitWeights: { unit: 80 } },
  { id: 'ciq_23', name: 'Flocons d’avoine', category: 'Glucides', kcal: 372, p: 13.5, c: 58.7, f: 7.0, aliases: ['avoine', 'flocons avoine', 'flocons d avoine', 'porridge', 'muesli'], unitWeights: { unit: 60, cas: 10 } },
  { id: 'ciq_24', name: 'Patate douce cuite', category: 'Glucides', kcal: 86, p: 1.6, c: 20.1, f: 0.1, aliases: ['patate douce', 'patates douces'], unitWeights: { unit: 200 } },
  { id: 'ciq_25', name: 'Pomme de terre vapeur/cuite', category: 'Glucides', kcal: 82, p: 2.0, c: 18.0, f: 0.1, aliases: ['pomme de terre', 'pommes de terre', 'pdt', 'patate', 'puree'], unitWeights: { unit: 150 } },
  { id: 'ciq_26', name: 'Quinoa cuit', category: 'Glucides', kcal: 120, p: 4.4, c: 21.3, f: 1.9, aliases: ['quinoa'], unitWeights: { unit: 150 } },
  { id: 'ciq_27', name: 'Pain complet / aux céréales', category: 'Glucides', kcal: 252, p: 9.0, c: 47.0, f: 2.2, aliases: ['pain', 'pain complet', 'baguette', 'pain cereales'], unitWeights: { unit: 35, tranche: 35 } },
  { id: 'ciq_28', name: 'Pain de mie complet', category: 'Glucides', kcal: 266, p: 9.2, c: 46.5, f: 4.2, aliases: ['pain de mie', 'pain de mie complet', 'toast'], unitWeights: { unit: 35, tranche: 35 } },
  { id: 'ciq_29', name: 'Lentilles cuites', category: 'Glucides', kcal: 116, p: 9.0, c: 20.1, f: 0.4, aliases: ['lentilles', 'lentille'], unitWeights: { unit: 150 } },
  { id: 'ciq_30', name: 'Pois chiches cuits', category: 'Glucides', kcal: 164, p: 8.9, c: 27.4, f: 2.6, aliases: ['pois chiches', 'pois chiche', 'houmous'], unitWeights: { unit: 150 } },
  { id: 'ciq_31', name: 'Galettes de riz soufflé', category: 'Glucides', kcal: 387, p: 8.0, c: 81.5, f: 2.8, aliases: ['galette de riz', 'galettes de riz', 'galette riz'], unitWeights: { unit: 9 } },
  { id: 'ciq_32', name: 'Miel', category: 'Glucides', kcal: 304, p: 0.3, c: 82.4, f: 0.0, aliases: ['miel'], unitWeights: { unit: 15, cas: 15, cac: 7 } },
  { id: 'ciq_33', name: 'Compote de pomme sans sucre ajouté', category: 'Glucides', kcal: 56, p: 0.3, c: 12.8, f: 0.2, aliases: ['compote', 'compote pomme', 'compote ssa'], unitWeights: { unit: 100, pot: 100, gourde: 90 } },

  // Fruits (7)
  { id: 'ciq_34', name: 'Banane', category: 'Fruits', kcal: 89, p: 1.1, c: 22.8, f: 0.3, aliases: ['banane', 'bananes'], unitWeights: { unit: 120 } },
  { id: 'ciq_35', name: 'Pomme', category: 'Fruits', kcal: 52, p: 0.3, c: 13.8, f: 0.2, aliases: ['pomme', 'pommes'], unitWeights: { unit: 150 } },
  { id: 'ciq_36', name: 'Myrtilles', category: 'Fruits', kcal: 57, p: 0.7, c: 14.5, f: 0.3, aliases: ['myrtilles', 'myrtille', 'fruits rouges'], unitWeights: { unit: 80, poignee: 40 } },
  { id: 'ciq_37', name: 'Fraises', category: 'Fruits', kcal: 33, p: 0.7, c: 7.7, f: 0.3, aliases: ['fraises', 'fraise'], unitWeights: { unit: 150 } },
  { id: 'ciq_38', name: 'Kiwi', category: 'Fruits', kcal: 61, p: 1.1, c: 14.7, f: 0.5, aliases: ['kiwi', 'kiwis'], unitWeights: { unit: 75 } },
  { id: 'ciq_39', name: 'Orange', category: 'Fruits', kcal: 47, p: 0.9, c: 11.8, f: 0.1, aliases: ['orange', 'oranges', 'clémentine', 'clementine'], unitWeights: { unit: 160 } },
  { id: 'ciq_40', name: 'Poire', category: 'Fruits', kcal: 57, p: 0.4, c: 15.2, f: 0.1, aliases: ['poire', 'poires'], unitWeights: { unit: 160 } },

  // Lipides & Fromages (10)
  { id: 'ciq_41', name: 'Huile d’olive vierge', category: 'Lipides', kcal: 884, p: 0.0, c: 0.0, f: 100.0, aliases: ['huile olive', 'huile d olive', 'huile', 'huile colza'], unitWeights: { unit: 10, cas: 10, cac: 5 } },
  { id: 'ciq_42', name: 'Beurre de cacahuète 100 %', category: 'Lipides', kcal: 598, p: 25.0, c: 14.0, f: 50.0, aliases: ['beurre de cacahuete', 'beurre cacahuete', 'peanut butter', 'purée cacahuete', 'puree amande'], unitWeights: { unit: 15, cas: 15, cac: 7 } },
  { id: 'ciq_43', name: 'Amandes nature', category: 'Lipides', kcal: 579, p: 21.2, c: 21.6, f: 49.9, aliases: ['amandes', 'amande', 'oleagineux'], unitWeights: { unit: 30, poignee: 30 } },
  { id: 'ciq_44', name: 'Noix / Cerneaux de noix', category: 'Lipides', kcal: 654, p: 15.2, c: 13.7, f: 65.2, aliases: ['noix', 'noix de cajou', 'noisettes'], unitWeights: { unit: 30, poignee: 30 } },
  { id: 'ciq_45', name: 'Avocat', category: 'Lipides', kcal: 160, p: 2.0, c: 8.5, f: 14.7, aliases: ['avocat', 'avocats', 'guacamole'], unitWeights: { unit: 150, demi: 75 } },
  { id: 'ciq_46', name: 'Chocolat noir 85 %', category: 'Lipides', kcal: 585, p: 10.5, c: 22.0, f: 48.0, aliases: ['chocolat noir', 'chocolat', 'carre chocolat'], unitWeights: { unit: 10, carre: 10 } },
  { id: 'ciq_47', name: 'Beurre doux / demi-sel', category: 'Lipides', kcal: 745, p: 0.7, c: 0.6, f: 82.0, aliases: ['beurre'], unitWeights: { unit: 10, noisette: 10, cac: 5 } },
  { id: 'ciq_48', name: 'Emmental / Comté râpé', category: 'Lipides', kcal: 382, p: 28.0, c: 0.5, f: 29.5, aliases: ['emmental', 'comte', 'fromage rape', 'gruyere', 'parmesan', 'fromage'], unitWeights: { unit: 30, cas: 15 } },
  { id: 'ciq_49', name: 'Mozzarella (boule)', category: 'Lipides', kcal: 255, p: 18.5, c: 1.5, f: 19.5, aliases: ['mozzarella', 'mozza'], unitWeights: { unit: 125, boule: 125 } },
  { id: 'ciq_50', name: 'Feta', category: 'Lipides', kcal: 264, p: 14.2, c: 4.1, f: 21.3, aliases: ['feta'], unitWeights: { unit: 40 } },

  // Légumes & Divers (10)
  { id: 'ciq_51', name: 'Brocoli cuit vapeur', category: 'Légumes', kcal: 35, p: 2.4, c: 7.2, f: 0.4, aliases: ['brocoli', 'brocolis'], unitWeights: { unit: 150 } },
  { id: 'ciq_52', name: 'Haricots verts cuits', category: 'Légumes', kcal: 31, p: 1.8, c: 7.0, f: 0.2, aliases: ['haricots verts', 'haricot vert'], unitWeights: { unit: 150 } },
  { id: 'ciq_53', name: 'Courgette cuite', category: 'Légumes', kcal: 17, p: 1.2, c: 3.1, f: 0.3, aliases: ['courgette', 'courgettes'], unitWeights: { unit: 200 } },
  { id: 'ciq_54', name: 'Épinards cuits', category: 'Légumes', kcal: 23, p: 2.9, c: 3.6, f: 0.4, aliases: ['epinards', 'epinard', 'épinards'], unitWeights: { unit: 150 } },
  { id: 'ciq_55', name: 'Tomate crue / cerise', category: 'Légumes', kcal: 18, p: 0.9, c: 3.9, f: 0.2, aliases: ['tomate', 'tomates', 'tomates cerises'], unitWeights: { unit: 120 } },
  { id: 'ciq_56', name: 'Concombre', category: 'Légumes', kcal: 15, p: 0.7, c: 3.6, f: 0.1, aliases: ['concombre'], unitWeights: { unit: 150 } },
  { id: 'ciq_57', name: 'Carotte crue / cuite', category: 'Légumes', kcal: 41, p: 0.9, c: 9.6, f: 0.2, aliases: ['carotte', 'carottes'], unitWeights: { unit: 100 } },
  { id: 'ciq_58', name: 'Salade verte / Mâche / Roquette', category: 'Légumes', kcal: 16, p: 1.4, c: 2.2, f: 0.2, aliases: ['salade', 'salade verte', 'mache', 'roquette', 'laitue'], unitWeights: { unit: 60 } },
  { id: 'ciq_59', name: 'Champignons de Paris', category: 'Légumes', kcal: 22, p: 3.1, c: 3.3, f: 0.3, aliases: ['champignon', 'champignons'], unitWeights: { unit: 100 } },
  { id: 'ciq_60', name: 'Lait d’amande sans sucre', category: 'Laitages', kcal: 15, p: 0.5, c: 0.3, f: 1.2, aliases: ['lait d amande', 'lait amande', 'boisson amande'], unitWeights: { unit: 250, verre: 250 } }
];
