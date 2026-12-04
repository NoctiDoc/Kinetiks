import {
  getState,
  setState,
  subscribe,
  getActiveProgram,
  exportStateJson,
  importStateJson,
} from "./store.js";
import {
  testWorkerConnection,
  askGemini,
  searchGymFitExercises,
  fetchGymFitHeatmapSvg,
} from "./api.js";
import {
  connectCrew,
  disconnectCrew,
  subscribeCrew,
  syncMyPresence,
  postToCrewFeed,
  sendCrewChat,
  testFirebaseConnection,
} from "./firebase.js";
import { renderDashboard } from "./ui-dashboard.js";
import { renderWorkout } from "./ui-workout.js";
import { renderCrew } from "./ui-crew.js";
import { renderCoach } from "./ui-coach.js";
import { renderProfile } from "./ui-profile.js";

let currentView = "dashboard";
let crewSubTab = "feed";
let restSecondsLeft = 0;
let restInterval = null;
let deferredInstallPrompt = null;

const viewRoot = document.getElementById("view-root");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalContent = document.getElementById("modal-content");

function showToast(message, type = "ok") {
  const host = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast is-${type}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function openModal(html) {
  modalContent.innerHTML = html;
  modalBackdrop.hidden = false;
}

function closeModal() {
  modalBackdrop.hidden = true;
  modalContent.innerHTML = "";
}

function updateChromeStatus() {
  const st = getState();
  const hasCrew = Boolean(st.crew.code);
  const sidebarStatus = document.getElementById("sidebar-status");
  const mobileChip = document.getElementById("mobile-status-chip");
  const crewDot = document.getElementById("crew-nav-dot");

  if (sidebarStatus) {
    sidebarStatus.innerHTML = hasCrew
      ? `<span class="status-dot is-live"></span><span class="status-text">Crew · ${escapeHtml(st.crew.code)}</span>`
      : `<span class="status-dot is-solo"></span><span class="status-text">Mode Solo · API actives</span>`;
  }
  if (mobileChip) {
    mobileChip.textContent = hasCrew ? st.crew.code : "Solo";
  }
  if (crewDot) {
    crewDot.hidden = !hasCrew;
  }
}

function renderCurrentView() {
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.nav === currentView);
  });

  if (currentView === "dashboard") viewRoot.innerHTML = renderDashboard();
  else if (currentView === "workout") viewRoot.innerHTML = renderWorkout();
  else if (currentView === "crew") viewRoot.innerHTML = renderCrew(crewSubTab);
  else if (currentView === "coach") viewRoot.innerHTML = renderCoach();
  else if (currentView === "profile") viewRoot.innerHTML = renderProfile();

  updateChromeStatus();

  const chatBox = document.getElementById("crew-chat-box") || document.getElementById("coach-chat-box");
  if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
}

// Chronomètre de repos
function startRestTimer(seconds = 90) {
  restSecondsLeft = Math.max(15, Number(seconds) || 90);
  const bar = document.getElementById("rest-bar");
  bar.hidden = false;
  updateRestClock();
  clearInterval(restInterval);
  restInterval = setInterval(() => {
    restSecondsLeft -= 1;
    if (restSecondsLeft <= 0) {
      stopRestTimer();
      playBeep();
      showToast("Repos terminé — prêt pour la série suivante !", "ok");
      return;
    }
    updateRestClock();
  }, 1000);
}

function updateRestClock() {
  const m = String(Math.floor(restSecondsLeft / 60)).padStart(2, "0");
  const s = String(restSecondsLeft % 60).padStart(2, "0");
  document.getElementById("rest-clock").textContent = `${m}:${s}`;
}

function stopRestTimer() {
  clearInterval(restInterval);
  restInterval = null;
  restSecondsLeft = 0;
  document.getElementById("rest-bar").hidden = true;
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 220);
  } catch {}
}

// Onboarding produit au 1er lancement
function openOnboardingModal() {
  const st = getState();
  openModal(`
    <div class="section-kicker">Bienvenue sur Kinetiks</div>
    <h2 style="margin:0 0 6px">Configure ton espace en 20 secondes</h2>
    <p style="margin:0 0 18px;color:var(--text-2);font-size:0.9rem">
      Le Coach IA Gemini, GymFit API v2 et le suivi de séance sont prêts dès le démarrage — avec ou sans Crew.
    </p>
    <form data-submit-action="complete-onboarding" style="display:flex;flex-direction:column;gap:14px">
      <div class="grid-2">
        <div class="field">
          <label>Ton prénom</label>
          <input name="name" class="input" value="${escapeHtml(st.profile.name)}" placeholder="Alex" required />
        </div>
        <div class="field">
          <label>Ta salle</label>
          <input name="gym" class="input" value="${escapeHtml(st.profile.gym)}" placeholder="Fitness Park" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Objectif</label>
          <select name="goal" class="select">
            ${["Hypertrophie", "Force", "Recomposition", "Sèche", "Performance"]
              .map((g) => `<option value="${g}" ${st.profile.goal === g ? "selected" : ""}>${g}</option>`)
              .join("")}
          </select>
        </div>
        <div class="field">
          <label>Code Crew (optionnel)</label>
          <input name="crewCode" class="input" value="${escapeHtml(st.crew.code)}" placeholder="Laisser vide pour Mode Solo" />
        </div>
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:6px">
        <button class="btn btn-ghost" data-action="close-modal" type="button">Plus tard</button>
        <button class="btn btn-primary" type="submit">C'est parti</button>
      </div>
    </form>
  `);
}

// Modale Guide Exercice + Heatmap GymFit v2
async function openExerciseGuideModal(exIdx) {
  const prog = getActiveProgram();
  const ex = prog.exercises[exIdx];
  if (!ex) return;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px">
      <div>
        <div class="section-kicker" style="margin-bottom:4px">Fiche Biomécanique</div>
        <h2 style="margin:0;font-size:1.25rem">${escapeHtml(ex.name)}</h2>
      </div>
      <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">✕</button>
    </div>
    ${ex.cue ? `<div style="background:var(--bg-2);padding:12px;border-radius:12px;border-left:3px solid var(--accent);margin-bottom:14px;font-size:0.9rem">${escapeHtml(ex.cue)}</div>` : ""}
    <div id="exo-guide-gymfit" style="padding:18px;border-radius:14px;background:var(--bg-0);border:1px solid var(--border);text-align:center;color:var(--text-2)">
      Chargement de la heatmap GymFit API v2…
    </div>
  `);

  try {
    const res = await searchGymFitExercises(ex.gymfitQuery || ex.name, 1);
    const first = res.items?.[0];
    const slugOrId = first?.slug || first?.id;
    const host = document.getElementById("exo-guide-gymfit");
    if (!host) return;

    if (!slugOrId) {
      host.textContent = "Aucune fiche GymFit exacte trouvée pour cet exercice.";
      return;
    }

    const hm = await fetchGymFitHeatmapSvg(slugOrId);
    if (hm?.svg) {
      host.innerHTML = `
        <div style="max-width:300px;margin:0 auto">${hm.svg}</div>
        <div style="margin-top:10px;font-size:0.76rem;color:var(--text-2)">
          ${escapeHtml(first.name || ex.name)} · Source : ${escapeHtml(hm.source)}
        </div>`;
    } else {
      host.innerHTML = `<div style="color:var(--text-1)"><strong>${escapeHtml(first.name || ex.name)}</strong><br><span style="font-size:0.82rem;color:var(--text-2)">Heatmap SVG non fournie pour cette variante (catalogue complet en Phase 2).</span></div>`;
    }
  } catch (err) {
    const host = document.getElementById("exo-guide-gymfit");
    if (host) host.textContent = `GymFit indisponible hors-ligne (${err.message}).`;
  }
}

// Modale Recherche GymFit v2 (5 800 exercices)
function openGymFitSearchModal() {
  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <div>
        <div class="section-kicker" style="margin-bottom:4px">Catalogue GymFit API v2</div>
        <h2 style="margin:0;font-size:1.2rem">Ajouter un exercice</h2>
      </div>
      <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">✕</button>
    </div>
    <form data-submit-action="gymfit-search" style="display:flex;gap:8px;margin-bottom:14px">
      <input name="q" class="input" placeholder="Ex: bench press, lat pulldown, squat…" required />
      <button class="btn btn-primary" type="submit">Chercher</button>
    </form>
    <div id="gymfit-results" class="feed-list">
      <div style="color:var(--text-2);font-size:0.86rem">Tape un exercice en anglais ou un mot-clé (ex: curl, row, press).</div>
    </div>
  `);
}

// Délégation globale d'événements (clics)
document.addEventListener("click", async (e) => {
  const navBtn = e.target.closest("[data-nav]");
  if (navBtn) {
    currentView = navBtn.dataset.nav;
    renderCurrentView();
    return;
  }

  const btn = e.target.closest("[data-action]");
  if (!btn) {
    if (e.target === modalBackdrop) closeModal();
    return;
  }

  const action = btn.dataset.action;

  if (action === "close-modal") {
    closeModal();
    return;
  }

  if (action === "open-spotify") {
    window.open("https://open.spotify.com", "_blank", "noopener");
    return;
  }

  if (action === "install-pwa" && deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    btn.hidden = true;
    return;
  }

  if (action === "select-program") {
    setState((s) => ({ ...s, activeProgramId: btn.dataset.programId }));
    return;
  }

  if (action === "toggle-set") {
    const exIdx = Number(btn.dataset.ex);
    const sIdx = Number(btn.dataset.set);
    const restSec = Number(btn.dataset.rest) || 90;
    let nowDone = false;
    setState((s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      const setObj = prog.exercises[exIdx].sets[sIdx];
      setObj.done = !setObj.done;
      nowDone = setObj.done;
      return { ...s, programs };
    });
    if (nowDone) startRestTimer(restSec);
    return;
  }

  if (action === "add-set") {
    const exIdx = Number(btn.dataset.ex);
    setState((s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      const sets = prog.exercises[exIdx].sets;
      const last = sets[sets.length - 1] || { weight: 20, reps: 10 };
      sets.push({ weight: last.weight, reps: last.reps, done: false });
      return { ...s, programs };
    });
    return;
  }

  if (action === "finish-workout") {
    const st = getState();
    const prog = getActiveProgram();
    let setsCount = 0;
    let volumeKg = 0;
    const primary = new Set();
    const secondary = new Set();
    const lastPerfs = { ...st.lastPerfs };

    prog.exercises.forEach((ex) => {
      let bestSet = null;
      ex.sets.forEach((s) => {
        if (s.done) {
          setsCount += 1;
          volumeKg += (Number(s.weight) || 0) * (Number(s.reps) || 0);
          if (!bestSet || Number(s.weight) >= Number(bestSet.weight)) bestSet = s;
        }
      });
      if (bestSet) {
        lastPerfs[ex.id] = { weight: bestSet.weight, reps: bestSet.reps, date: new Date().toISOString() };
        (ex.primary || []).forEach((m) => primary.add(m));
        (ex.secondary || []).forEach((m) => secondary.add(m));
      }
    });

    if (setsCount === 0) {
      showToast("Valide au moins une série avant de terminer.", "err");
      return;
    }

    const session = {
      id: "sess_" + Date.now(),
      date: new Date().toISOString(),
      programId: prog.id,
      programName: prog.name,
      durationMin: 45,
      volumeKg: Math.round(volumeKg),
      setsCount,
      muscles: { primary: [...primary], secondary: [...secondary] },
    };

    setState((s) => {
      const programs = structuredClone(s.programs);
      const p = programs.find((x) => x.id === s.activeProgramId);
      if (p) p.exercises.forEach((ex) => ex.sets.forEach((x) => (x.done = false)));
      return {
        ...s,
        programs,
        lastPerfs,
        history: [session, ...s.history].slice(0, 60),
      };
    });

    stopRestTimer();
    showToast(`Séance enregistrée · ${Math.round(volumeKg)} kg soulevés !`, "ok");

    if (st.crew.code) {
      postToCrewFeed({
        title: `Séance terminée : ${prog.name}`,
        message: `${setsCount} séries validées · ${Math.round(volumeKg).toLocaleString("fr-FR")} kg de volume total.`,
      }).catch(() => {});
    }
    currentView = "dashboard";
    renderCurrentView();
    return;
  }

  if (action === "open-exo-guide") {
    openExerciseGuideModal(Number(btn.dataset.ex));
    return;
  }

  if (action === "open-gymfit-search") {
    openGymFitSearchModal();
    return;
  }

  if (action === "add-gymfit-exo") {
    const name = btn.dataset.name;
    const slug = btn.dataset.slug || name;
    setState((s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      prog.exercises.push({
        id: "gf_" + Date.now(),
        name,
        gymfitQuery: slug,
        primary: ["chest"],
        secondary: [],
        restSec: 90,
        cue: "Exercice importé depuis GymFit API v2.",
        sets: [
          { weight: 20, reps: 12, done: false },
          { weight: 20, reps: 12, done: false },
          { weight: 20, reps: 12, done: false },
        ],
      });
      return { ...s, programs };
    });
    closeModal();
    showToast(`${name} ajouté à la séance`, "ok");
    return;
  }

  if (action === "rest-adjust") {
    restSecondsLeft = Math.max(5, restSecondsLeft + Number(btn.dataset.delta || 0));
    updateRestClock();
    return;
  }

  if (action === "rest-stop") {
    stopRestTimer();
    return;
  }

  if (action === "crew-subtab") {
    crewSubTab = btn.dataset.subtab;
    renderCurrentView();
    return;
  }

  if (action === "toggle-ingym") {
    setState((s) => ({ ...s, crew: { ...s.crew, inGym: !s.crew.inGym } }));
    syncMyPresence().catch(() => {});
    return;
  }

  if (action === "toggle-schedule") {
    const day = btn.dataset.day;
    const slot = btn.dataset.slot;
    setState((s) => {
      const schedule = { ...(s.crew.schedule || {}) };
      if (schedule[day] === slot) delete schedule[day];
      else schedule[day] = slot;
      return { ...s, crew: { ...s.crew, schedule } };
    });
    syncMyPresence().catch(() => {});
    return;
  }

  if (action === "leave-crew") {
    disconnectCrew();
    setState((s) => ({ ...s, crew: { ...s.crew, code: "", inGym: false } }));
    showToast("Passage en Mode Solo (toutes les API restent actives).", "ok");
    return;
  }

  if (action === "coach-quick") {
    await handleCoachPrompt(btn.dataset.prompt);
    return;
  }

  if (action === "export-json") {
    const blob = new Blob([exportStateJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kinetiks-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  if (action === "reopen-onboarding") {
    openOnboardingModal();
    return;
  }

  if (action === "diag-worker") {
    const box = document.getElementById("diag-box");
    box.hidden = false;
    box.textContent = "Test du relais Cloudflare (Gemini + GymFit + Anatome)…";
    try {
      const r = await testWorkerConnection();
      box.textContent = [
        `Worker : OK (${r.accessMode || "Actif"})`,
        `Gemini IA : ${r.gemini?.ok ? `OK (${r.gemini.model})` : `Erreur (${r.gemini?.status || r.gemini?.error})`}`,
        `GymFit v2 : ${r.gymfit?.ok ? `OK (${r.gymfit.endpoint || "HTTP 200"})` : `Erreur (${r.gymfit?.status || r.gymfit?.error})`}`,
        `Anatome : ${r.anatomy?.ok ? "Prêt (/anatomy/*)" : "Indisponible"}`,
      ].join("\n");
    } catch (err) {
      box.textContent = `Échec diagnostic : ${err.message}`;
    }
    return;
  }

  if (action === "diag-firebase") {
    const box = document.getElementById("diag-box");
    box.hidden = false;
    box.textContent = "Test Firebase Auth & Firestore…";
    try {
      const r = await testFirebaseConnection();
      box.textContent = `Firebase OK · UID ${r.uid} · ${r.mode}`;
    } catch (err) {
      box.textContent = `Erreur Firebase : ${err.message}`;
    }
  }
});

// Saisie en direct des poids/reps sans perdre le focus
document.addEventListener("input", (e) => {
  const el = e.target.closest("[data-input-action='set-field']");
  if (!el) return;
  const exIdx = Number(el.dataset.ex);
  const sIdx = Number(el.dataset.set);
  const field = el.dataset.field;
  setState(
    (s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      prog.exercises[exIdx].sets[sIdx][field] = Number(el.value) || 0;
      return { ...s, programs };
    },
    { silent: true }
  );
});

// Événements change (imports fichiers & réglages avancés)
document.addEventListener("change", async (e) => {
  const el = e.target.closest("[data-change-action]");
  if (!el) return;
  const act = el.dataset.changeAction;

  if (act === "save-worker-url") {
    setState((s) => ({ ...s, settings: { ...s.settings, workerUrl: el.value.trim() } }));
    showToast("Adresse du relais enregistrée.", "ok");
    return;
  }

  if (act === "import-json" && el.files?.[0]) {
    try {
      const txt = await el.files[0].text();
      importStateJson(txt);
      showToast("Sauvegarde restaurée avec succès.", "ok");
    } catch (err) {
      showToast(err.message, "err");
    }
    return;
  }

  if (act === "scan-file" && el.files?.[0]) {
    const file = el.files[0];
    const status = document.getElementById("scan-status");
    if (status) status.textContent = "Analyse Gemini en cours…";
    try {
      const base64 = await fileToBase64(file);
      const res = await askGemini(
        "Analyse ce bilan corporel (Visbody ou balance). Extrais uniquement : Poids (kg), Masse grasse (%), Masse musculaire (kg) si présente, puis donne 3 recommandations courtes en français.",
        { inlineFile: { base64, mimeType: file.type || "image/jpeg" } }
      );
      setState((s) => ({
        ...s,
        coachMessages: [
          ...s.coachMessages,
          { role: "user", text: `Bilan importé : ${file.name}` },
          { role: "assistant", text: res.text, model: res.model },
        ],
      }));
      if (status) status.textContent = "Analyse terminée.";
      showToast("Bilan analysé par le Coach IA !", "ok");
    } catch (err) {
      if (status) status.textContent = `Erreur : ${err.message}`;
      showToast(err.message, "err");
    }
  }
});

// Soumission de formulaires
document.addEventListener("submit", async (e) => {
  const form = e.target.closest("[data-submit-action]");
  if (!form) return;
  e.preventDefault();
  const fd = new FormData(form);
  const act = form.dataset.submitAction;

  if (act === "complete-onboarding") {
    const code = String(fd.get("crewCode") || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    setState((s) => ({
      ...s,
      onboarded: true,
      profile: {
        ...s.profile,
        name: String(fd.get("name") || "").trim(),
        gym: String(fd.get("gym") || "Fitness Park").trim(),
        goal: String(fd.get("goal") || "Hypertrophie"),
      },
      crew: { ...s.crew, code },
    }));
    closeModal();
    if (code) connectCrew(code).catch((err) => showToast(`Crew : ${err.message}`, "err"));
    showToast("Bienvenue dans Kinetiks !", "ok");
    return;
  }

  if (act === "save-profile") {
    setState((s) => ({
      ...s,
      profile: {
        ...s.profile,
        name: String(fd.get("name") || "").trim(),
        gym: String(fd.get("gym") || "").trim(),
        weightKg: Number(fd.get("weightKg")) || 80,
        bodyFatPct: Number(fd.get("bodyFatPct")) || 17,
        heightCm: Number(fd.get("heightCm")) || 178,
        goal: String(fd.get("goal") || "Hypertrophie"),
        weeklyTarget: Number(fd.get("weeklyTarget")) || 4,
      },
    }));
    syncMyPresence().catch(() => {});
    showToast("Profil enregistré.", "ok");
    return;
  }

  if (act === "join-crew") {
    const code = String(fd.get("crewCode") || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!code) return;
    setState((s) => ({ ...s, crew: { ...s.crew, code } }));
    try {
      await connectCrew(code);
      showToast(`Connecté au Crew ${code} !`, "ok");
    } catch (err) {
      showToast(`Erreur Crew : ${err.message}`, "err");
    }
    return;
  }

  if (act === "post-feed") {
    try {
      await postToCrewFeed({ message: String(fd.get("message") || "").trim() });
      form.reset();
      showToast("Publié sur le fil Crew !", "ok");
    } catch (err) {
      showToast(err.message, "err");
    }
    return;
  }

  if (act === "send-chat") {
    try {
      await sendCrewChat(fd.get("chatText"));
      form.reset();
    } catch (err) {
      showToast(err.message, "err");
    }
    return;
  }

  if (act === "ask-coach") {
    const prompt = String(fd.get("prompt") || "").trim();
    form.reset();
    await handleCoachPrompt(prompt);
    return;
  }

  if (act === "gymfit-search") {
    const q = String(fd.get("q") || "").trim();
    const host = document.getElementById("gymfit-results");
    if (host) host.innerHTML = `<div style="color:var(--text-2)">Recherche sur GymFit API v2…</div>`;
    try {
      const res = await searchGymFitExercises(q, 8);
      if (!res.items.length) {
        host.innerHTML = `<div style="color:var(--text-2)">Aucun résultat pour « ${escapeHtml(q)} ».</div>`;
        return;
      }
      host.innerHTML = res.items
        .map((it) => {
          const name = it.name || it.title || "Exercice";
          const slug = it.slug || it.id || name;
          const muscle = it.primary_muscle || it.target || it.bodyPart || "";
          return `
            <div class="feed-item" style="flex-direction:row;align-items:center;justify-content:space-between">
              <div>
                <strong>${escapeHtml(name)}</strong>
                ${muscle ? `<div style="font-size:0.78rem;color:var(--text-2)">${escapeHtml(muscle)}</div>` : ""}
              </div>
              <button class="btn btn-primary btn-sm" data-action="add-gymfit-exo" data-name="${escapeHtml(name)}" data-slug="${escapeHtml(slug)}" type="button">+ Ajouter</button>
            </div>`;
        })
        .join("");
    } catch (err) {
      if (host) host.innerHTML = `<div style="color:#f87171">${escapeHtml(err.message)}</div>`;
    }
  }
});

async function handleCoachPrompt(prompt) {
  if (!prompt) return;
  const st = getState();
  const prog = getActiveProgram();

  setState((s) => ({
    ...s,
    coachMessages: [...s.coachMessages, { role: "user", text: prompt }],
  }));

  const sendBtn = document.getElementById("coach-send-btn");
  if (sendBtn) sendBtn.disabled = true;

  try {
    const sys = `Tu es Kinetiks, un coach sportif francophone concis, précis et orienté biomécanique. Profil athlète : ${st.profile.weightKg}kg, ${st.profile.heightCm}cm, ${st.profile.bodyFatPct}% MG, objectif ${st.profile.goal}, séance active "${prog.name}" (${prog.exercises.map((e) => e.name).join(", ")}).`;
    const res = await askGemini(prompt, { systemPrompt: sys });
    setState((s) => ({
      ...s,
      coachMessages: [...s.coachMessages, { role: "assistant", text: res.text, model: res.model }],
    }));
  } catch (err) {
    setState((s) => ({
      ...s,
      coachMessages: [...s.coachMessages, { role: "assistant", text: `Erreur Coach IA : ${err.message}` }],
    }));
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// PWA Install & Service Worker
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById("pwa-install-btn");
  if (btn) btn.hidden = false;
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// Initialisation
subscribe(renderCurrentView);
subscribeCrew(() => {
  if (currentView === "crew" || currentView === "dashboard") renderCurrentView();
  else updateChromeStatus();
});

renderCurrentView();

const initial = getState();
if (initial.crew.code) {
  connectCrew(initial.crew.code).catch(() => {});
}
if (!initial.onboarded) {
  openOnboardingModal();
}
