import { getState, getActiveProgram, MUSCLE_LABELS } from "./store.js";

export function renderWorkout() {
  const st = getState();
  const prog = getActiveProgram();

  const progTabs = st.programs
    .map(
      (p) => `
      <button class="pill-tab ${p.id === prog.id ? "is-active" : ""}" data-action="select-program" data-program-id="${p.id}" type="button">
        ${escapeHtml(p.name)}
      </button>`
    )
    .join("");

  const doneSets = prog.exercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.done).length, 0);
  const totalSets = prog.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

  const exercisesHtml = prog.exercises
    .map((ex, exIdx) => {
      const prev = st.lastPerfs[ex.id];
      const primaryBadges = (ex.primary || [])
        .map((m) => `<span class="badge badge-accent">${escapeHtml(MUSCLE_LABELS[m] || m)}</span>`)
        .join("");

      const rowsHtml = ex.sets
        .map(
          (s, sIdx) => `
          <div class="set-row ${s.done ? "is-done" : ""}">
            <span style="font-weight:700;color:var(--text-2);text-align:center">${sIdx + 1}</span>
            <span style="font-size:0.78rem;color:var(--text-2)">${prev ? `${prev.weight} kg × ${prev.reps}` : "—"}</span>
            <input class="set-input" type="number" step="0.5" min="0" value="${s.weight}" data-input-action="set-field" data-ex="${exIdx}" data-set="${sIdx}" data-field="weight" aria-label="Poids série ${sIdx + 1}" />
            <input class="set-input" type="number" step="1" min="1" value="${s.reps}" data-input-action="set-field" data-ex="${exIdx}" data-set="${sIdx}" data-field="reps" aria-label="Répétitions série ${sIdx + 1}" />
            <button class="set-check ${s.done ? "is-done" : ""}" data-action="toggle-set" data-ex="${exIdx}" data-set="${sIdx}" data-rest="${ex.restSec || 90}" type="button" aria-label="Valider série">✓</button>
          </div>`
        )
        .join("");

      return `
        <article class="exo-card">
          <div class="exo-head">
            <div>
              <h3 class="exo-name">${escapeHtml(ex.name)}</h3>
              <div class="exo-meta">${primaryBadges}<span>Repos ${ex.restSec || 90}s</span></div>
            </div>
            <div class="btn-row">
              <button class="btn btn-ghost btn-sm" data-action="open-exo-guide" data-ex="${exIdx}" type="button">▶ Média &amp; Anatomie</button>
              <button class="btn btn-ghost btn-sm" data-action="open-swap" data-ex="${exIdx}" type="button">⇄ Machine occupée ?</button>
            </div>
          </div>
          ${ex.cue ? `<div style="font-size:0.83rem;color:var(--text-1);background:var(--bg-2);padding:9px 12px;border-radius:10px;border-left:3px solid var(--accent)">${escapeHtml(ex.cue)}</div>` : ""}
          <div class="set-table">
            <div class="set-row set-head">
              <span>#</span><span>Précédent</span><span style="text-align:center">Kg</span><span style="text-align:center">Reps</span><span></span>
            </div>
            ${rowsHtml}
          </div>
          <div class="btn-row" style="justify-content:space-between">
            <button class="btn btn-ghost btn-sm" data-action="add-set" data-ex="${exIdx}" type="button">+ Série</button>
            <button class="btn btn-ghost btn-sm" data-action="remove-exo" data-ex="${exIdx}" type="button" style="color:var(--text-2)">Retirer</button>
          </div>
        </article>`;
    })
    .join("");

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">Séance en cours</h1>
        <p class="page-sub">${doneSets} / ${totalSets} séries validées · Progression sauvegardée en direct</p>
      </div>
      <div class="btn-row">
        <button class="btn btn-ghost btn-sm" data-nav="explorer" type="button">◈ Ajouter un exercice</button>
        <button class="btn btn-primary" data-action="finish-workout" type="button">Terminer la séance</button>
      </div>
    </div>

    <div class="pill-tabs">${progTabs}</div>
    ${exercisesHtml}
  `;
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
