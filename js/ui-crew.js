import { WEEK_DAYS, TIME_SLOTS } from "./config.js";
import { getState } from "./store.js";
import { getCrewState, getCurrentUid } from "./firebase.js";

export function renderCrew(activeSubTab = "feed") {
  const st = getState();
  const crew = getCrewState();

  if (!st.crew.code) {
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">Crew Social</h1>
          <p class="page-sub">Partage tes séances, ton planning de la semaine et discute avec tes partenaires d'entraînement.</p>
        </div>
      </div>

      <section class="card card-hero">
        <div class="section-kicker">Mode Solo actif</div>
        <h2 style="margin:0 0 8px;font-size:1.25rem">Rejoins ou crée un Crew quand tu veux</h2>
        <p style="margin:0 0 18px;color:var(--text-1);line-height:1.5">
          Ton entraînement, ton Coach IA Gemini et GymFit API v2 fonctionnent déjà en autonomie totale.
          Pour activer le fil d'activité, le planning partagé et le chat en temps réel avec tes potes, entre un code de salon partagé.
        </p>
        <form data-submit-action="join-crew" class="grid-2" style="align-items:end">
          <div class="field">
            <label for="crew-join-input">Code du Crew (ex. FITNESS-CREW)</label>
            <input id="crew-join-input" name="crewCode" class="input" placeholder="Ex: FITNESS-CREW" autocomplete="off" required />
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" type="submit">Rejoindre / Créer le Crew</button>
          </div>
        </form>
      </section>
    `;
  }

  const subTabs = [
    { id: "feed", label: "Fil d'activité" },
    { id: "planning", label: "Planning & Présence" },
    { id: "chat", label: "Chat Crew" },
  ]
    .map(
      (t) => `
      <button class="pill-tab ${activeSubTab === t.id ? "is-active" : ""}" data-action="crew-subtab" data-subtab="${t.id}" type="button">
        ${t.label}
      </button>`
    )
    .join("");

  const liveMembers = crew.members.filter((m) => m.inGym);

  let bodyHtml = "";
  if (activeSubTab === "feed") {
    bodyHtml = `
      <section class="card">
        <div class="section-kicker">Partager une actu ou un PR</div>
        <form data-submit-action="post-feed" style="display:flex;flex-direction:column;gap:10px">
          <textarea name="message" class="textarea" placeholder="Ex: PR au développé incliné 32 kg × 8 ! Qui vient jeudi soir ?" required></textarea>
          <div class="btn-row" style="justify-content:space-between">
            <span style="font-size:0.78rem;color:var(--text-2)">Visible uniquement dans le salon ${escapeHtml(st.crew.code)}</span>
            <button class="btn btn-primary btn-sm" type="submit">Publier sur le fil</button>
          </div>
        </form>
      </section>

      <section class="feed-list">
        ${
          crew.feed.length
            ? crew.feed
                .map(
                  (post) => `
              <article class="card" style="padding:16px">
                <div class="feed-head" style="margin-bottom:8px">
                  <div>
                    <strong>${escapeHtml(post.author)}</strong>
                    ${post.gym ? `<span style="color:var(--text-2);font-size:0.8rem"> · ${escapeHtml(post.gym)}</span>` : ""}
                  </div>
                  <span class="badge">${formatTime(post.createdAt)}</span>
                </div>
                ${post.title ? `<div style="font-weight:700;color:var(--accent-strong);margin-bottom:4px">${escapeHtml(post.title)}</div>` : ""}
                <div style="color:var(--text-1);line-height:1.45">${escapeHtml(post.message || "")}</div>
              </article>`
                )
                .join("")
            : `<div class="card" style="color:var(--text-2);text-align:center">Aucune publication dans ce Crew pour l'instant. Lance le premier post ou termine une séance !</div>`
        }
      </section>
    `;
  } else if (activeSubTab === "planning") {
    const mySlots = WEEK_DAYS.map((day) => {
      const current = st.crew.schedule?.[day] || "";
      return `
        <div class="kpi" style="display:flex;flex-direction:column;gap:8px">
          <div style="font-weight:700">${day}</div>
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${TIME_SLOTS.map(
              (slot) => `
              <button class="chip-btn ${current === slot ? "is-active" : ""}" style="${
                current === slot ? "background:var(--accent-soft);border-color:var(--accent-border);color:var(--accent-strong)" : ""
              }" data-action="toggle-schedule" data-day="${day}" data-slot="${slot}" type="button">${slot}</button>`
            ).join("")}
          </div>
        </div>`;
    }).join("");

    const membersHtml = crew.members
      .map(
        (m) => `
        <div class="feed-item">
          <div class="feed-head">
            <strong>${escapeHtml(m.name || "Athlète")}</strong>
            ${m.inGym ? `<span class="badge badge-success">● À la salle</span>` : `<span class="badge">Hors salle</span>`}
          </div>
          <div style="font-size:0.82rem;color:var(--text-2)">
            ${
              Object.keys(m.schedule || {}).length
                ? Object.entries(m.schedule)
                    .map(([d, s]) => `${d} (${s})`)
                    .join(" · ")
                : "Aucun créneau renseigné cette semaine"
            }
          </div>
        </div>`
      )
      .join("");

    bodyHtml = `
      <section class="card">
        <div class="section-kicker">Ton planning de la semaine</div>
        <div class="grid-4">${mySlots}</div>
      </section>
      <section class="card">
        <div class="section-kicker">Membres du Crew (${crew.members.length})</div>
        <div class="feed-list">${membersHtml || `<div style="color:var(--text-2)">Synchronisation en cours…</div>`}</div>
      </section>
    `;
  } else {
    const myUid = getCurrentUid();
    bodyHtml = `
      <section class="card">
        <div class="section-kicker">Discussion en direct · ${escapeHtml(st.crew.code)}</div>
        <div class="chat-box" id="crew-chat-box">
          ${
            crew.chat.length
              ? crew.chat
                  .map(
                    (m) => `
                <div class="chat-msg ${m.uid === myUid ? "is-mine" : ""}">
                  <div class="chat-author">${escapeHtml(m.author)} · ${formatTime(m.createdAt)}</div>
                  <div>${escapeHtml(m.text)}</div>
                </div>`
                  )
                  .join("")
              : `<div style="color:var(--text-2);text-align:center;padding:24px 0">Aucun message pour le moment. Dis bonjour à ton Crew !</div>`
          }
        </div>
        <form data-submit-action="send-chat" style="display:flex;gap:8px;margin-top:12px">
          <input name="chatText" class="input" placeholder="Écrire au Crew…" autocomplete="off" required />
          <button class="btn btn-primary" type="submit">Envoyer</button>
        </form>
      </section>
    `;
  }

  return `
    <div class="page-head">
      <div>
        <h1 class="page-title">Crew · ${escapeHtml(st.crew.code)}</h1>
        <p class="page-sub">${crew.connected ? `${crew.members.length} membre(s) · ${liveMembers.length} à la salle maintenant` : "Connexion temps réel…"}</p>
      </div>
      <div class="btn-row">
        <button class="btn ${st.crew.inGym ? "btn-success" : "btn-ghost"} btn-sm" data-action="toggle-ingym" type="button">
          ${st.crew.inGym ? "● Je suis à la salle" : "○ Indiquer « À la salle »"}
        </button>
        <button class="btn btn-ghost btn-sm" data-action="leave-crew" type="button">Passer en Solo</button>
      </div>
    </div>

    <div class="pill-tabs">${subTabs}</div>
    ${bodyHtml}
  `;
}

function formatTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
