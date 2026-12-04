import { MUSCLE_LABELS } from "./store.js";

function heatColor(score) {
  if (score >= 70) return "#EF4444"; // Très sollicité / repos recommandé
  if (score >= 40) return "#F59E0B"; // Travaillé récemment
  if (score >= 15) return "#FBBF24"; // Stimulation légère
  return "#273145"; // Frais / prêt à entraîner
}

function heatStatus(score) {
  if (score >= 70) return { label: "Récupération", color: "#F87171" };
  if (score >= 40) return { label: "Sollicité", color: "#FBBF24" };
  if (score >= 15) return { label: "Actif", color: "#FDE68A" };
  return { label: "Frais", color: "#4ADE80" };
}

// Rendu vectoriel propre Face + Dos (base immédiate hors-ligne, complétée en Phase 2 par Anatome + GymFit v2)
export function renderRecoveryAnatomyHtml(scores) {
  const c = (m) => heatColor(scores[m] || 0);

  const frontSvg = `
  <svg class="anatomy-svg" viewBox="0 0 180 340" aria-label="Anatomie face">
    <g stroke="#090B10" stroke-width="1.6" stroke-linejoin="round">
      <!-- Tête & Cou -->
      <ellipse cx="90" cy="28" rx="16" ry="20" fill="#1E2534"/>
      <path d="M81 46h18l4 16H77z" fill="#1E2534"/>
      <!-- Épaules (Deltoïdes) -->
      <path d="M46 66c6-9 18-10 24-4l-4 28c-12 2-20-6-20-24z" fill="${c("shoulders")}"/>
      <path d="M134 66c-6-9-18-10-24-4l4 28c12 2 20-6 20-24z" fill="${c("shoulders")}"/>
      <!-- Pectoraux -->
      <path d="M68 64h21v34c-11 2-22-4-25-14z" fill="${c("chest")}"/>
      <path d="M112 64H91v34c11 2 22-4 25-14z" fill="${c("chest")}"/>
      <!-- Biceps & Avant-bras -->
      <path d="M45 92l15 2 2 34-15-2z" fill="${c("biceps")}"/>
      <path d="M135 92l-15 2-2 34 15-2z" fill="${c("biceps")}"/>
      <path d="M45 129l15 2-6 44-11-2z" fill="#1E2534"/>
      <path d="M135 129l-15 2 6 44 11-2z" fill="#1E2534"/>
      <!-- Abdominaux -->
      <rect x="75" y="102" width="13" height="14" rx="3" fill="${c("abs")}"/>
      <rect x="92" y="102" width="13" height="14" rx="3" fill="${c("abs")}"/>
      <rect x="75" y="119" width="13" height="14" rx="3" fill="${c("abs")}"/>
      <rect x="92" y="119" width="13" height="14" rx="3" fill="${c("abs")}"/>
      <rect x="77" y="136" width="11" height="16" rx="3" fill="${c("abs")}"/>
      <rect x="92" y="136" width="11" height="16" rx="3" fill="${c("abs")}"/>
      <!-- Bassin -->
      <path d="M67 156h46l6 24H61z" fill="#1E2534"/>
      <!-- Quadriceps -->
      <path d="M62 182h25l-4 72-18-2z" fill="${c("quads")}"/>
      <path d="M118 182H93l4 72 18-2z" fill="${c("quads")}"/>
      <!-- Tibias / Mollets avant -->
      <path d="M66 258h17l-3 66H69z" fill="${c("calves")}"/>
      <path d="M114 258H97l3 66h11z" fill="${c("calves")}"/>
    </g>
    <text x="90" y="336" text-anchor="middle" fill="#8A95A8" font-size="11" font-weight="600">FACE</text>
  </svg>`;

  const backSvg = `
  <svg class="anatomy-svg" viewBox="0 0 180 340" aria-label="Anatomie dos">
    <g stroke="#090B10" stroke-width="1.6" stroke-linejoin="round">
      <ellipse cx="90" cy="28" rx="16" ry="20" fill="#1E2534"/>
      <!-- Trapèzes & Dos -->
      <path d="M70 54h40l8 22-28 18-28-18z" fill="${c("back")}"/>
      <path d="M63 78l27 16 27-16-8 66H71z" fill="${c("back")}"/>
      <!-- Deltoïdes arrière -->
      <path d="M46 66c6-9 18-10 24-4l-4 28c-12 2-20-6-20-24z" fill="${c("shoulders")}"/>
      <path d="M134 66c-6-9-18-10-24-4l4 28c12 2 20-6 20-24z" fill="${c("shoulders")}"/>
      <!-- Triceps -->
      <path d="M45 92l15 2 2 34-15-2z" fill="${c("triceps")}"/>
      <path d="M135 92l-15 2-2 34 15-2z" fill="${c("triceps")}"/>
      <path d="M45 129l15 2-6 44-11-2z" fill="#1E2534"/>
      <path d="M135 129l-15 2 6 44 11-2z" fill="#1E2534"/>
      <!-- Fessiers -->
      <path d="M64 148h25v36c-14 2-25-6-25-20z" fill="${c("glutes")}"/>
      <path d="M116 148H91v36c14 2 25-6 25-20z" fill="${c("glutes")}"/>
      <!-- Ischios -->
      <path d="M63 186h24l-4 66H66z" fill="${c("hamstrings")}"/>
      <path d="M117 186H93l4 66h17z" fill="${c("hamstrings")}"/>
      <!-- Mollets -->
      <path d="M66 256h17c2 22 0 44-4 66H69c-4-22-5-44-3-66z" fill="${c("calves")}"/>
      <path d="M114 256H97c-2 22 0 44 4 66h10c4-22 5-44 3-66z" fill="${c("calves")}"/>
    </g>
    <text x="90" y="336" text-anchor="middle" fill="#8A95A8" font-size="11" font-weight="600">DOS</text>
  </svg>`;

  const topMuscles = ["chest", "back", "shoulders", "quads", "hamstrings", "biceps", "triceps", "glutes"];
  const legendHtml = topMuscles
    .map((m) => {
      const val = scores[m] || 0;
      const st = heatStatus(val);
      return `
      <div class="muscle-row">
        <span style="min-width:96px;color:var(--text-1)">${MUSCLE_LABELS[m]}</span>
        <div class="muscle-bar">
          <div class="muscle-bar-fill" style="width:${Math.max(8, val)}%;background:${st.color}"></div>
        </div>
        <span style="min-width:78px;text-align:right;font-size:0.76rem;color:${st.color};font-weight:600">${st.label}</span>
      </div>`;
    })
    .join("");

  return `
    <div class="anatomy-panel">
      <div class="anatomy-stage">${frontSvg}${backSvg}</div>
      <div class="anatomy-legend">
        ${legendHtml}
        <div style="font-size:0.75rem;color:var(--text-2);margin-top:4px">
          Calculé sur tes 7 derniers jours · Enrichissement Anatome &amp; GymFit v2 en Phase 2.
        </div>
      </div>
    </div>
  `;
}
