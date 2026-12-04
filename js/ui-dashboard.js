import { getState, getActiveProgram, computeMetrics, computeMuscleLoad7d, getWeeklySessionCount } from "./store.js";
import { getCrewState } from "./firebase.js";
import { renderRecoveryAnatomyHtml } from "./anatomy.js";

export function renderDashboard({ selectedMuscle = "", anatomyMode = "atlas", anatomeSvg = "" } = {}) {
  const st = getState();
  const prog = getActiveProgram();
  const metrics = computeMetrics(st.profile);
  const scores = computeMuscleLoad7d();
  const weekCount = getWeeklySessionCount();
  const target = st.profile.weeklyTarget || 4;
  const crew = getCrewState();
  const activeMembers = crew.members.filter((m) => m.inGym);

  const firstName = st.profile.name ? `, ${escapeHtml(st.profile.name)}` : "";
  const totalVol = st.history.slice(0, 4).reduce((s, h) => s + (h.volumeKg || 0), 0);

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">Prêt à t'entraîner${firstName}</h1>
        <p class="page-sub">${escapeHtml(st.profile.gym || "Ta salle")} · Objectif ${escapeHtml(st.profile.goal)}</p>
      </div>
      <div class="btn-row">
        <button class="btn btn-ghost" data-nav="explorer" type="button">◈ Explorateur 5 800 exos</button>
        <button class="btn btn-primary" data-nav="workout" type="button">▶ Lancer la séance</button>
      </div>
    </div>

    <section class="card card-hero">
      <div class="section-kicker">Séance prévue</div>
      <div class="page-head">
        <div>
          <h2 style="margin:0;font-size:1.3rem">${escapeHtml(prog.name)}</h2>
          <p class="page-sub">${escapeHtml(prog.focus)} · ${prog.exercises.length} exercices</p>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" data-nav="workout" type="button">Démarrer maintenant</button>
          <button class="btn btn-ghost" data-nav="coach" type="button">Adapter avec le Coach IA</button>
        </div>
      </div>
    </section>

    <section class="grid-4">
      <div class="kpi">
        <div class="kpi-label">Semaine en cours</div>
        <div class="kpi-val">${weekCount} / ${target}</div>
        <div class="kpi-meta">séances validées</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">FFMI ajusté</div>
        <div class="kpi-val">${metrics.ffmi}</div>
        <div class="kpi-meta">${metrics.leanKg} kg masse maigre</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Volume récent</div>
        <div class="kpi-val">${totalVol ? (totalVol / 1000).toFixed(1) + " t" : "—"}</div>
        <div class="kpi-meta">4 dernières séances</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Réseau Crew</div>
        <div class="kpi-val">${crew.connected ? activeMembers.length + " live" : "Solo"}</div>
        <div class="kpi-meta">${crew.connected ? "Salon " + escapeHtml(crew.room) : "Optionnel dans Crew"}</div>
      </div>
    </section>

    <section class="card">
      ${renderRecoveryAnatomyHtml(scores, { selectedMuscle, anatomyMode, anatomeSvg })}
    </section>

    ${
      st.history.length
        ? `
      <section class="card">
        <div class="section-kicker">Dernières séances enregistrées</div>
        <div class="feed-list">
          ${st.history
            .slice(0, 3)
            .map(
              (h) => `
            <div class="feed-item">
              <div class="feed-head">
                <strong>${escapeHtml(h.programName)}</strong>
                <span class="badge">${new Date(h.date).toLocaleDateString("fr-FR")}</span>
              </div>
              <div style="font-size:0.84rem;color:var(--text-2)">
                ${h.setsCount} séries · ${(h.volumeKg || 0).toLocaleString("fr-FR")} kg soulevés · ${h.durationMin || 45} min
              </div>
            </div>`
            )
            .join("")}
        </div>
      </section>`
        : ""
    }
  `;
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
