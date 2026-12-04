import { MUSCLE_LABELS } from "./exercises-db.js";

function heatFill(score) {
  if (score >= 70) return "url(#gradHigh)";
  if (score >= 40) return "url(#gradMed)";
  if (score >= 15) return "url(#gradLow)";
  return "url(#gradRest)";
}

function heatStatus(score) {
  if (score >= 70) return { label: "Récupération", color: "#F87171", badge: "badge-danger" };
  if (score >= 40) return { label: "Sollicité", color: "#F59E0B", badge: "badge-accent" };
  if (score >= 15) return { label: "Actif", color: "#FBBF24", badge: "badge-accent" };
  return { label: "Frais", color: "#4ADE80", badge: "badge-success" };
}

const SVG_DEFS = `
  <defs>
    <linearGradient id="gradRest" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="gradLow" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FDE047"/>
      <stop offset="100%" stop-color="#CA8A04"/>
    </linearGradient>
    <linearGradient id="gradMed" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FBBF24"/>
      <stop offset="100%" stop-color="#EA580C"/>
    </linearGradient>
    <linearGradient id="gradHigh" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F87171"/>
      <stop offset="100%" stop-color="#DC2626"/>
    </linearGradient>
    <linearGradient id="bodyBase" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1B2230"/>
      <stop offset="100%" stop-color="#111621"/>
    </linearGradient>
  </defs>
`;

// Silhouette anatomique sculptée (Face + Dos) utilisable à la fois pour la récupération 7j et par exercice
export function renderSculptedAnatomySvgs(scores, { selectedMuscle = "", interactive = true } = {}) {
  const z = (muscle) => {
    const sel = selectedMuscle === muscle ? " is-selected" : "";
    const cls = interactive ? `class="muscle-zone${sel}" data-action="select-muscle" data-muscle="${muscle}"` : "";
    return `${cls} fill="${heatFill(scores[muscle] || 0)}"`;
  };

  const front = `
  <svg class="anatomy-svg" viewBox="0 0 220 420" aria-label="Atlas anatomique face">
    ${SVG_DEFS}
    <!-- Silhouette neutre -->
    <g fill="url(#bodyBase)" stroke="#090B10" stroke-width="1.4" stroke-linejoin="round">
      <ellipse cx="110" cy="34" rx="19" ry="24"/>
      <path d="M98 55 Q110 62 122 55 L127 72 L93 72 Z"/>
      <!-- Mains / Pieds -->
      <ellipse cx="32" cy="222" rx="7" ry="12"/>
      <ellipse cx="188" cy="222" rx="7" ry="12"/>
      <path d="M84 394 L72 406 L94 406 L96 394 Z"/>
      <path d="M136 394 L148 406 L126 406 L124 394 Z"/>
      <!-- Bassin / Genoux -->
      <path d="M82 186 Q110 198 138 186 L142 216 Q110 226 78 216 Z"/>
      <ellipse cx="90" cy="306" rx="11" ry="10"/>
      <ellipse cx="130" cy="306" rx="11" ry="10"/>
    </g>

    <!-- Groupes musculaires sculptés (Face) -->
    <g stroke="#090B10" stroke-width="1.35" stroke-linejoin="round">
      <!-- Trapèzes supérieurs -->
      <path ${z("traps")} d="M93 66 L74 78 L93 84 Z"/>
      <path ${z("traps")} d="M127 66 L146 78 L127 84 Z"/>

      <!-- Deltoïdes (antérieur + latéral) -->
      <path ${z("shoulders")} d="M74 78 C58 80 48 94 50 114 C57 120 66 116 72 104 Z"/>
      <path ${z("shoulders")} d="M146 78 C162 80 172 94 170 114 C163 120 154 116 148 104 Z"/>

      <!-- Pectoraux (faisceaux claviculaire + sternal) -->
      <path ${z("chest")} d="M74 80 C88 76 104 80 108 88 L108 124 C92 128 74 121 71 106 Z"/>
      <path ${z("chest")} d="M146 80 C132 76 116 80 112 88 L112 124 C128 128 146 121 149 106 Z"/>

      <!-- Biceps -->
      <path ${z("biceps")} d="M51 115 C46 130 46 148 52 162 C61 164 68 154 68 136 C68 124 64 116 51 115 Z"/>
      <path ${z("biceps")} d="M169 115 C174 130 174 148 168 162 C159 164 152 154 152 136 C152 124 156 116 169 115 Z"/>

      <!-- Avant-bras -->
      <path ${z("forearms")} d="M50 163 C42 178 36 196 34 212 L46 213 C53 198 59 182 62 164 Z"/>
      <path ${z("forearms")} d="M170 163 C178 178 184 196 186 212 L174 213 C167 198 161 182 158 164 Z"/>

      <!-- Grands dorsaux visibles de face -->
      <path ${z("back")} d="M72 118 L82 126 L84 154 L76 148 Z"/>
      <path ${z("back")} d="M148 118 L138 126 L136 154 L144 148 Z"/>

      <!-- Abdominaux (6-pack + obliques) -->
      <path ${z("abs")} d="M84 128 L93 130 L91 184 L81 178 Z"/>
      <path ${z("abs")} d="M136 128 L127 130 L129 184 L139 178 Z"/>
      <rect ${z("abs")} x="95" y="128" width="13" height="15" rx="4"/>
      <rect ${z("abs")} x="112" y="128" width="13" height="15" rx="4"/>
      <rect ${z("abs")} x="95" y="146" width="13" height="15" rx="4"/>
      <rect ${z("abs")} x="112" y="146" width="13" height="15" rx="4"/>
      <rect ${z("abs")} x="96" y="164" width="12" height="18" rx="4"/>
      <rect ${z("abs")} x="112" y="164" width="12" height="18" rx="4"/>

      <!-- Quadriceps (droit fémoral + vaste externe + vaste interne) -->
      <path ${z("quads")} d="M78 214 C70 242 71 274 79 298 L91 298 C89 272 90 242 92 218 Z"/>
      <path ${z("quads")} d="M92 218 L106 222 C106 254 104 280 99 298 L90 298 Z"/>
      <path ${z("quads")} d="M142 214 C150 242 149 274 141 298 L129 298 C131 272 130 242 128 218 Z"/>
      <path ${z("quads")} d="M128 218 L114 222 C114 254 116 280 121 298 L130 298 Z"/>

      <!-- Mollets / Tibiaux -->
      <path ${z("calves")} d="M80 318 C75 340 77 368 84 394 L95 394 C98 368 100 340 97 318 Z"/>
      <path ${z("calves")} d="M140 318 C145 340 143 368 136 394 L125 394 C122 368 120 340 123 318 Z"/>
    </g>
    <text x="110" y="418" text-anchor="middle" fill="#8A95A8" font-size="11" font-weight="700" letter-spacing="1.4">FACE</text>
  </svg>`;

  const back = `
  <svg class="anatomy-svg" viewBox="0 0 220 420" aria-label="Atlas anatomique dos">
    ${SVG_DEFS}
    <g fill="url(#bodyBase)" stroke="#090B10" stroke-width="1.4" stroke-linejoin="round">
      <ellipse cx="110" cy="34" rx="19" ry="24"/>
      <path d="M98 55 L122 55 L125 70 L95 70 Z"/>
      <ellipse cx="32" cy="222" rx="7" ry="12"/>
      <ellipse cx="188" cy="222" rx="7" ry="12"/>
      <path d="M84 394 L72 406 L94 406 L96 394 Z"/>
      <path d="M136 394 L148 406 L126 406 L124 394 Z"/>
    </g>

    <!-- Groupes musculaires sculptés (Dos) -->
    <g stroke="#090B10" stroke-width="1.35" stroke-linejoin="round">
      <!-- Trapèzes (supérieurs, moyens, inférieurs en losange) -->
      <path ${z("traps")} d="M96 64 L124 64 L144 84 L110 132 L76 84 Z"/>

      <!-- Deltoïdes postérieurs -->
      <path ${z("shoulders")} d="M74 78 C58 80 48 94 50 114 C59 118 68 114 76 102 Z"/>
      <path ${z("shoulders")} d="M146 78 C162 80 172 94 170 114 C161 118 152 114 144 102 Z"/>

      <!-- Grands dorsaux + Lombaires -->
      <path ${z("back")} d="M74 104 L108 130 L108 178 L84 176 C74 152 70 128 74 104 Z"/>
      <path ${z("back")} d="M146 104 L112 130 L112 178 L136 176 C146 152 150 128 146 104 Z"/>

      <!-- Triceps (fer à cheval) -->
      <path ${z("triceps")} d="M51 115 C46 132 47 150 53 163 C63 163 69 152 68 134 C68 122 62 116 51 115 Z"/>
      <path ${z("triceps")} d="M169 115 C174 132 173 150 167 163 C157 163 151 152 152 134 C152 122 158 116 169 115 Z"/>

      <!-- Avant-bras -->
      <path ${z("forearms")} d="M50 163 C42 178 36 196 34 212 L46 213 C53 198 59 182 62 164 Z"/>
      <path ${z("forearms")} d="M170 163 C178 178 184 196 186 212 L174 213 C167 198 161 182 158 164 Z"/>

      <!-- Fessiers -->
      <path ${z("glutes")} d="M81 178 L109 180 L109 224 C90 228 76 216 76 198 Z"/>
      <path ${z("glutes")} d="M139 178 L111 180 L111 224 C130 228 144 216 144 198 Z"/>

      <!-- Ischio-jambiers -->
      <path ${z("hamstrings")} d="M77 222 C74 252 76 278 82 302 L103 302 C106 276 107 250 107 224 Z"/>
      <path ${z("hamstrings")} d="M143 222 C146 252 144 278 138 302 L117 302 C114 276 113 250 113 224 Z"/>

      <!-- Mollets (jumeaux interne & externe + soléaire) -->
      <path ${z("calves")} d="M81 312 C73 334 75 362 84 394 L95 394 C101 362 103 334 98 312 Z"/>
      <path ${z("calves")} d="M139 312 C147 334 145 362 136 394 L125 394 C119 362 117 334 122 312 Z"/>
    </g>
    <text x="110" y="418" text-anchor="middle" fill="#8A95A8" font-size="11" font-weight="700" letter-spacing="1.4">DOS</text>
  </svg>`;

  return front + back;
}

export function renderExerciseLocalHeatmap(primary = [], secondary = []) {
  const scores = {};
  (primary || []).forEach((m) => (scores[m] = 75)); // Rouge/Ambre vif
  (secondary || []).forEach((m) => {
    if (!scores[m]) scores[m] = 45; // Ambre secondaire
  });
  return `<div class="gymfit-svg-box">${renderSculptedAnatomySvgs(scores, { interactive: false })}</div>`;
}

export function renderRecoveryAnatomyHtml(scores, { selectedMuscle = "", anatomyMode = "atlas", anatomeSvg = "" } = {}) {
  const displayedMuscles = [
    "chest",
    "back",
    "shoulders",
    "quads",
    "hamstrings",
    "glutes",
    "biceps",
    "triceps",
    "abs",
    "calves",
  ];

  const legendHtml = displayedMuscles
    .map((m) => {
      const val = scores[m] || 0;
      const st = heatStatus(val);
      const isSel = selectedMuscle === m ? " is-selected" : "";
      return `
      <button class="muscle-row${isSel}" data-action="select-muscle" data-muscle="${m}" type="button">
        <span style="min-width:96px;color:var(--text-0);font-weight:500">${MUSCLE_LABELS[m]}</span>
        <div class="muscle-bar">
          <div class="muscle-bar-fill" style="width:${Math.max(8, val)}%;background:${st.color}"></div>
        </div>
        <span style="min-width:78px;text-align:right;font-size:0.75rem;color:${st.color};font-weight:600">${st.label}</span>
      </button>`;
    })
    .join("");

  const focusHtml = selectedMuscle
    ? (() => {
        const val = scores[selectedMuscle] || 0;
        const st = heatStatus(val);
        return `
        <div class="muscle-focus-card">
          <div>
            <div style="font-weight:700">${MUSCLE_LABELS[selectedMuscle] || selectedMuscle}</div>
            <div style="font-size:0.8rem;color:var(--text-2)">Charge 7j : ${val}% · Statut : <strong style="color:${st.color}">${st.label}</strong></div>
          </div>
          <button class="btn btn-primary btn-sm" data-action="explore-muscle" data-muscle="${selectedMuscle}" type="button">
            Voir les exercices →
          </button>
        </div>`;
      })()
    : `<div style="font-size:0.78rem;color:var(--text-2);margin-top:4px">
         Clique sur un groupe musculaire (silhouette ou liste) pour explorer ses exercices GymFit v2.
       </div>`;

  const stageContent =
    anatomyMode === "anatome" && anatomeSvg
      ? `<div class="gymfit-svg-box">${anatomeSvg}</div>`
      : renderSculptedAnatomySvgs(scores, { selectedMuscle, interactive: true });

  return `
    <div class="anatomy-head">
      <div class="section-kicker" style="margin:0">Atlas de récupération musculaire (7 jours)</div>
      <div class="btn-row">
        <button class="chip-btn ${anatomyMode === "atlas" ? "is-active" : ""}" style="${
          anatomyMode === "atlas" ? "background:var(--accent-soft);border-color:var(--accent-border);color:var(--accent-strong)" : ""
        }" data-action="set-anatomy-mode" data-mode="atlas" type="button">Atlas Interactif</button>
        <button class="chip-btn ${anatomyMode === "anatome" ? "is-active" : ""}" style="${
          anatomyMode === "anatome" ? "background:var(--accent-soft);border-color:var(--accent-border);color:var(--accent-strong)" : ""
        }" data-action="set-anatomy-mode" data-mode="anatome" type="button">Vue Anatome</button>
      </div>
    </div>

    <div class="anatomy-panel">
      <div>
        <div class="anatomy-stage" id="dashboard-anatomy-stage">${stageContent}</div>
        <div class="heat-scale">
          <span><i class="heat-dot" style="background:#334155"></i>Frais (prêt)</span>
          <span><i class="heat-dot" style="background:#FBBF24"></i>Actif</span>
          <span><i class="heat-dot" style="background:#F59E0B"></i>Sollicité</span>
          <span><i class="heat-dot" style="background:#EF4444"></i>Récupération</span>
        </div>
      </div>
      <div class="anatomy-legend">
        ${legendHtml}
        ${focusHtml}
      </div>
    </div>
  `;
}
