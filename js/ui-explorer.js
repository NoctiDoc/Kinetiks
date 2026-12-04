import { MUSCLE_GROUPS, EQUIPMENT_FILTERS, LOCAL_EXERCISES, MUSCLE_LABELS } from "./exercises-db.js";
import { getActiveProgram } from "./store.js";

export function renderExplorer({
  query = "",
  muscle = "",
  equipment = "",
  items = null,
  source = "Catalogue Fitness Park",
  loading = false,
  error = "",
} = {}) {
  const prog = getActiveProgram();

  // Par défaut (avant recherche GymFit), filtre la bibliothèque locale enrichie instantanément
  const displayItems =
    items !== null
      ? items
      : LOCAL_EXERCISES.filter((ex) => {
          const matchQ =
            !query ||
            ex.name.toLowerCase().includes(query.toLowerCase()) ||
            ex.gymfitQuery.toLowerCase().includes(query.toLowerCase());
          const matchM = !muscle || ex.primary.includes(muscle) || (ex.secondary || []).includes(muscle);
          const matchE = !equipment || ex.equipment === equipment;
          return matchQ && matchM && matchE;
        });

  const musclePills = [
    `<button class="pill-tab ${!muscle ? "is-active" : ""}" data-action="explorer-muscle" data-muscle="" type="button">Tous les muscles</button>`,
    ...MUSCLE_GROUPS.map(
      (m) => `
      <button class="pill-tab ${muscle === m.id ? "is-active" : ""}" data-action="explorer-muscle" data-muscle="${m.id}" type="button">
        ${m.label}
      </button>`
    ),
  ].join("");

  const equipPills = EQUIPMENT_FILTERS.map(
    (eq) => `
    <button class="chip-btn" style="${
      equipment === eq.id ? "background:var(--accent-soft);border-color:var(--accent-border);color:var(--accent-strong)" : ""
    }" data-action="explorer-equip" data-equip="${eq.id}" type="button">${eq.label}</button>`
  ).join("");

  const cardsHtml = loading
    ? `<div class="card" style="text-align:center;color:var(--text-2);padding:34px">Recherche dans les 5 800+ exercices GymFit API v2…</div>`
    : error
    ? `<div class="card" style="color:#f87171">${escapeHtml(error)}</div>`
    : displayItems.length
    ? `<div class="explorer-grid">
        ${displayItems
          .map((ex, i) => {
            const musclesHtml = (ex.primary || [])
              .map((m) => `<span class="badge badge-accent">${escapeHtml(MUSCLE_LABELS[m] || m)}</span>`)
              .join("");
            const equipTag = ex.equipment ? `<span class="badge">${escapeHtml(ex.equipment)}</span>` : "";
            const diffTag = ex.difficulty ? `<span class="badge badge-info">${escapeHtml(ex.difficulty)}</span>` : "";
            return `
            <article class="explorer-card">
              <div>
                <h3 style="margin:0 0 6px;font-size:1rem">${escapeHtml(ex.name)}</h3>
                <div class="btn-row" style="gap:5px">${musclesHtml}${equipTag}${diffTag}</div>
              </div>
              ${ex.cue ? `<p style="margin:0;font-size:0.82rem;color:var(--text-2);line-height:1.4">${escapeHtml(ex.cue)}</p>` : ""}
              <div class="btn-row" style="margin-top:auto;justify-content:space-between">
                <button class="btn btn-ghost btn-sm" data-action="explorer-preview" data-idx="${i}" type="button">▶ Anatomie &amp; Média</button>
                <button class="btn btn-primary btn-sm" data-action="explorer-add" data-idx="${i}" type="button">+ ${escapeHtml(prog.name.split("·")[0].trim())}</button>
              </div>
            </article>`;
          })
          .join("")}
      </div>`
    : `<div class="card" style="text-align:center;color:var(--text-2);padding:28px">
         Aucun exercice trouvé pour ces filtres. Clique sur <strong>Chercher sur GymFit v2</strong> pour explorer les 5 800 exercices.
       </div>`;

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">Explorateur d'exercices</h1>
        <p class="page-sub">Bibliothèque biomécanique + 5 800 exercices GymFit API v2 · Heatmaps, GIFs &amp; Photos</p>
      </div>
      <span class="badge">${escapeHtml(source)} (${displayItems.length})</span>
    </div>

    <section class="card" style="display:flex;flex-direction:column;gap:14px">
      <form data-submit-action="explorer-search" style="display:flex;gap:8px;flex-wrap:wrap">
        <input name="q" class="input" style="flex:1;min-width:220px" value="${escapeHtml(query)}" placeholder="Ex: bench press, lat pulldown, squat, curl, rowing…" />
        <button class="btn btn-primary" type="submit">🔎 Chercher sur GymFit v2</button>
      </form>
      <div class="pill-tabs">${musclePills}</div>
      <div class="btn-row">${equipPills}</div>
    </section>

    ${cardsHtml}
  `;
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
