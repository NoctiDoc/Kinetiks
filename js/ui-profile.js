import { getState, computeMetrics } from "./store.js";
import { APP_VERSION, WORKER_URL } from "./config.js";

export function renderProfile() {
  const st = getState();
  const p = st.profile;
  const metrics = computeMetrics(p);

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">Profil</h1>
        <p class="page-sub">Identité sportive, biométrie et préférences</p>
      </div>
      <span class="badge badge-accent">FFMI ${metrics.ffmi}</span>
    </div>

    <section class="card">
      <div class="section-kicker">Identité &amp; Biométrie</div>
      <form data-submit-action="save-profile" class="grid-2">
        <div class="field">
          <label for="p-name">Prénom / Pseudo</label>
          <input id="p-name" name="name" class="input" value="${escapeHtml(p.name)}" placeholder="Alex" />
        </div>
        <div class="field">
          <label for="p-gym">Salle de sport</label>
          <input id="p-gym" name="gym" class="input" value="${escapeHtml(p.gym)}" placeholder="Fitness Park" />
        </div>
        <div class="field">
          <label for="p-weight">Poids (kg)</label>
          <input id="p-weight" name="weightKg" type="number" step="0.1" class="input" value="${p.weightKg}" />
        </div>
        <div class="field">
          <label for="p-bf">Masse grasse (%)</label>
          <input id="p-bf" name="bodyFatPct" type="number" step="0.1" class="input" value="${p.bodyFatPct}" />
        </div>
        <div class="field">
          <label for="p-height">Taille (cm)</label>
          <input id="p-height" name="heightCm" type="number" class="input" value="${p.heightCm}" />
        </div>
        <div class="field">
          <label for="p-goal">Objectif principal</label>
          <select id="p-goal" name="goal" class="select">
            ${["Hypertrophie", "Force", "Recomposition", "Sèche", "Performance"]
              .map((g) => `<option value="${g}" ${p.goal === g ? "selected" : ""}>${g}</option>`)
              .join("")}
          </select>
        </div>
        <div class="field">
          <label for="p-target">Séances / semaine</label>
          <input id="p-target" name="weeklyTarget" type="number" min="1" max="7" class="input" value="${p.weeklyTarget || 4}" />
        </div>
        <div class="btn-row" style="align-items:flex-end">
          <button class="btn btn-primary" type="submit">Enregistrer le profil</button>
        </div>
      </form>
    </section>

    <section class="card">
      <div class="section-kicker">Sauvegarde des données</div>
      <div class="btn-row">
        <button class="btn btn-ghost" data-action="export-json" type="button">↓ Exporter mes données (JSON)</button>
        <label class="btn btn-ghost" style="cursor:pointer">
          ↑ Importer une sauvegarde
          <input type="file" accept="application/json" data-change-action="import-json" hidden />
        </label>
      </div>
    </section>

    <!-- Paramètres avancés masqués par défaut : zéro look « debug » en usage normal -->
    <details class="advanced-box">
      <summary>
        <span>Paramètres avancés &amp; Diagnostics système</span>
        <span class="badge">v${APP_VERSION}</span>
      </summary>
      <div style="margin-top:16px;display:flex;flex-direction:column;gap:14px">
        <div class="field">
          <label for="adv-worker">Relais API (par défaut : Cloudflare Kinetiks)</label>
          <input id="adv-worker" class="input" value="${escapeHtml(st.settings.workerUrl || WORKER_URL)}" data-change-action="save-worker-url" />
        </div>
        <div class="btn-row">
          <button class="btn btn-ghost btn-sm" data-action="diag-worker" type="button">Vérifier API (Gemini · GymFit · Anatome)</button>
          <button class="btn btn-ghost btn-sm" data-action="diag-firebase" type="button">Vérifier Firebase Crew</button>
          <button class="btn btn-ghost btn-sm" data-action="reopen-onboarding" type="button">Relancer l'assistant d'accueil</button>
        </div>
        <div id="diag-box" class="diag-output" hidden></div>
      </div>
    </details>
  `;
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
