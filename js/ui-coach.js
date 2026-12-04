import { getState, computeMetrics } from "./store.js";

export function renderCoach() {
  const st = getState();
  const metrics = computeMetrics(st.profile);

  const messagesHtml = st.coachMessages.length
    ? st.coachMessages
        .map(
          (m) => `
        <div class="chat-msg ${m.role === "user" ? "is-mine" : ""}">
          <div class="chat-author">${m.role === "user" ? escapeHtml(st.profile.name || "Toi") : `Kinetiks Coach IA${m.model ? ` · ${escapeHtml(m.model)}` : ""}`}</div>
          <div style="white-space:pre-wrap">${escapeHtml(m.text)}</div>
        </div>`
        )
        .join("")
    : `<div style="color:var(--text-2);text-align:center;padding:24px 12px">
         Pose une question sur ta séance, une douleur articulaire, une surcharge progressive ou importe un bilan Visbody (PDF / Photo).
       </div>`;

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">Coach IA &amp; Body Scan</h1>
        <p class="page-sub">Actif immédiatement (Solo ou Crew) · Propulsé par Gemini sécurisé</p>
      </div>
      <span class="badge badge-accent">FFMI ${metrics.ffmi} · ${metrics.leanKg} kg maigre</span>
    </div>

    <section class="card">
      <div class="section-kicker">Raccourcis intelligents</div>
      <div class="btn-row" style="margin-bottom:14px">
        <button class="btn btn-ghost btn-sm" data-action="coach-quick" data-prompt="Adapte ma séance du jour pour protéger mon épaule droite tout en gardant un bon volume pectoraux." type="button">Douleur épaule</button>
        <button class="btn btn-ghost btn-sm" data-action="coach-quick" data-prompt="Condense ma séance du jour en format express 35 minutes sans perdre les mouvements principaux." type="button">Express 35 min</button>
        <button class="btn btn-ghost btn-sm" data-action="coach-quick" data-prompt="Analyse mes dernières séances et propose-moi des objectifs précis de surcharge progressive pour la semaine." type="button">Plan de surcharge</button>
      </div>

      <div class="chat-box" id="coach-chat-box">${messagesHtml}</div>

      <form data-submit-action="ask-coach" style="display:flex;gap:8px;margin-top:12px">
        <input name="prompt" class="input" placeholder="Ex: Quelle alternative au Hack Squat si la machine est prise ?" autocomplete="off" required />
        <button class="btn btn-primary" type="submit" id="coach-send-btn">Envoyer</button>
      </form>
    </section>

    <section class="card">
      <div class="section-kicker">Import Bilan Visbody / Balance (PDF ou Photo)</div>
      <p style="margin:0 0 12px;color:var(--text-1);font-size:0.9rem">
        Importe une capture ou un PDF de bilan corporel : Gemini extrait ton poids, ta masse grasse et met à jour ton FFMI après validation.
      </p>
      <div class="btn-row">
        <label class="btn btn-ghost" style="cursor:pointer">
          📄 Choisir un PDF ou une photo
          <input type="file" accept="image/*,application/pdf" data-change-action="scan-file" hidden />
        </label>
        <span id="scan-status" style="font-size:0.84rem;color:var(--text-2)"></span>
      </div>
    </section>
  `;
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
