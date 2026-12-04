import {
  getState,
  setState,
  subscribe,
  getActiveProgram,
  computeMuscleLoad7d,
  exportStateJson,
  importStateJson,
} from "./store.js";
import {
  MUSCLE_GROUPS,
  MUSCLE_LABELS,
  LOCAL_EXERCISES,
  findLocalExercise,
  getLocalAlternatives,
} from "./exercises-db.js";
import {
  testWorkerConnection,
  askGemini,
  searchGymFitExercises,
  fetchGymFitExerciseDetails,
  fetchGymFitHeatmapSvg,
  fetchGymFitAlternatives,
  fetchAnatomeRecoverySvg,
} from "./api.js";
import { getFreeExercisePhotoUrls, fetchOpenExerciseGif, sanitizeSvg } from "./media.js";
import { renderExerciseLocalHeatmap } from "./anatomy.js";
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
import { renderExplorer } from "./ui-explorer.js";
import { renderCrew } from "./ui-crew.js";
import { renderCoach } from "./ui-coach.js";
import { renderProfile } from "./ui-profile.js";

let currentView = "dashboard";
let crewSubTab = "feed";
let selectedMuscle = "";
let anatomyMode = "atlas"; // "atlas" | "anatome"
let cachedAnatomeSvg = "";

// État Explorateur
const explorerState = {
  query: "",
  muscle: "",
  equipment: "",
  items: null, // null = filtre local immédiat ; array = résultats GymFit v2
  source: "Bibliothèque Fitness Park",
  loading: false,
  error: "",
};

// État Lecteur 3 modes dans la modale Fiche Exercice
let activeGuide = null; // { exercise, tab, photos, photoIdx, photoPlaying, photoSpeedMs, gifData, heatmapHtml, heatmapSource, details }
let photoTimer = null;

// Chronomètre de repos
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

function stopPhotoLoop() {
  clearInterval(photoTimer);
  photoTimer = null;
}

function openModal(html) {
  modalContent.innerHTML = html;
  modalBackdrop.hidden = false;
}

function closeModal() {
  stopPhotoLoop();
  activeGuide = null;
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
  if (mobileChip) mobileChip.textContent = hasCrew ? st.crew.code : "Solo";
  if (crewDot) crewDot.hidden = !hasCrew;
}

function renderCurrentView() {
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.nav === currentView);
  });

  if (currentView === "dashboard") {
    viewRoot.innerHTML = renderDashboard({
      selectedMuscle,
      anatomyMode,
      anatomeSvg: cachedAnatomeSvg,
    });
  } else if (currentView === "workout") {
    viewRoot.innerHTML = renderWorkout();
  } else if (currentView === "explorer") {
    viewRoot.innerHTML = renderExplorer(explorerState);
  } else if (currentView === "crew") {
    viewRoot.innerHTML = renderCrew(crewSubTab);
  } else if (currentView === "coach") {
    viewRoot.innerHTML = renderCoach();
  } else if (currentView === "profile") {
    viewRoot.innerHTML = renderProfile();
  }

  updateChromeStatus();

  const chatBox = document.getElementById("crew-chat-box") || document.getElementById("coach-chat-box");
  if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
}

// ============================================================================
// CHRONOMÈTRE DE REPOS
// ============================================================================
function startRestTimer(seconds = 90) {
  restSecondsLeft = Math.max(15, Number(seconds) || 90);
  document.getElementById("rest-bar").hidden = false;
  updateRestClock();
  clearInterval(restInterval);
  restInterval = setInterval(() => {
    restSecondsLeft -= 1;
    if (restSecondsLeft <= 0) {
      stopRestTimer();
      playBeep();
      if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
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

// ============================================================================
// ONBOARDING
// ============================================================================
function openOnboardingModal() {
  const st = getState();
  openModal(`
    <div class="section-kicker">Bienvenue sur Kinetiks</div>
    <h2 style="margin:0 0 6px">Configure ton espace en 20 secondes</h2>
    <p style="margin:0 0 18px;color:var(--text-2);font-size:0.9rem">
      Le Coach IA Gemini, l'Atlas Anatomique HD et GymFit API v2 sont prêts dès le démarrage — avec ou sans Crew.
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

// ============================================================================
// MODALE FICHE EXERCICE (LECTEUR 3 MODES : ANATOMIE HD · GIF · PHOTOS 1/2)
// ============================================================================
async function openExerciseGuide(exercise) {
  if (!exercise) return;
  const localRef = findLocalExercise(exercise.id) || findLocalExercise(exercise.name);
  const merged = {
    ...localRef,
    ...exercise,
    primary: exercise.primary?.length ? exercise.primary : localRef?.primary || ["chest"],
    secondary: exercise.secondary?.length ? exercise.secondary : localRef?.secondary || [],
    cue: exercise.cue || localRef?.cue || "",
    trajectory: exercise.trajectory || localRef?.trajectory || "",
    mistakes: exercise.mistakes?.length ? exercise.mistakes : localRef?.mistakes || [],
  };

  const photos = getFreeExercisePhotoUrls(merged);
  activeGuide = {
    exercise: merged,
    tab: "anatomy", // "anatomy" | "gif" | "photos"
    photos,
    photoIdx: 0,
    photoPlaying: true,
    photoSpeedMs: 1100,
    gifLoading: true,
    gifData: null,
    heatmapLoading: true,
    heatmapSvg: "",
    heatmapSource: "Atlas Kinetiks HD",
    details: null,
  };

  renderGuideModal();

  // Chargement asynchrone parallèle : GymFit v2 (heatmap + détails) + ExerciseDB GIF
  const q = merged.gymfitQuery || merged.slug || merged.name;

  (async () => {
    try {
      let slug = merged.slug || "";
      if (!slug) {
        const sr = await searchGymFitExercises(q, { limit: 1 });
        const hit = sr.items?.[0];
        if (hit) {
          slug = hit.slug || hit.id;
          if (activeGuide && activeGuide.exercise.name === merged.name) {
            activeGuide.details = hit;
          }
        }
      }
      if (slug) {
        const [hm, det] = await Promise.all([
          fetchGymFitHeatmapSvg(slug),
          fetchGymFitExerciseDetails(slug),
        ]);
        if (!activeGuide || activeGuide.exercise.name !== merged.name) return;
        if (hm?.svg) {
          activeGuide.heatmapSvg = sanitizeSvg(hm.svg);
          activeGuide.heatmapSource = `GymFit v2 · ${hm.source}`;
        }
        if (det) activeGuide.details = det;
      }
    } catch {}
    if (activeGuide && activeGuide.exercise.name === merged.name) {
      activeGuide.heatmapLoading = false;
      renderGuideModal();
    }
  })();

  (async () => {
    const gif = await fetchOpenExerciseGif(q);
    if (!activeGuide || activeGuide.exercise.name !== merged.name) return;
    activeGuide.gifLoading = false;
    activeGuide.gifData = gif;
    if (activeGuide.tab === "gif") renderGuideModal();
  })();
}

function startPhotoLoopIfNeeded() {
  stopPhotoLoop();
  if (!activeGuide || activeGuide.tab !== "photos" || !activeGuide.photoPlaying || activeGuide.photos.length < 2) {
    return;
  }
  photoTimer = setInterval(() => {
    if (!activeGuide || activeGuide.tab !== "photos") {
      stopPhotoLoop();
      return;
    }
    activeGuide.photoIdx = (activeGuide.photoIdx + 1) % activeGuide.photos.length;
    const img = document.getElementById("guide-photo-img");
    const lbl = document.getElementById("guide-photo-phase");
    if (img) img.src = activeGuide.photos[activeGuide.photoIdx];
    if (lbl) lbl.textContent = activeGuide.photoIdx === 0 ? "Phase 1 · Position de départ" : "Phase 2 · Contraction";
  }, activeGuide.photoSpeedMs);
}

function renderGuideModal() {
  if (!activeGuide) return;
  const g = activeGuide;
  const ex = g.exercise;
  const primLabels = (ex.primary || []).map((m) => `<span class="badge badge-accent">${escapeHtml(MUSCLE_LABELS[m] || m)}</span>`).join("");
  const secLabels = (ex.secondary || []).map((m) => `<span class="badge">${escapeHtml(MUSCLE_LABELS[m] || m)}</span>`).join("");

  let mediaBody = "";
  if (g.tab === "anatomy") {
    const visual = g.heatmapSvg
      ? `<div class="gymfit-svg-box">${g.heatmapSvg}</div>`
      : renderExerciseLocalHeatmap(ex.primary, ex.secondary);
    mediaBody = `
      ${visual}
      <div class="media-controls">
        <span>${g.heatmapLoading ? "Hydratation GymFit v2…" : escapeHtml(g.heatmapSource)}</span>
        <span><i class="heat-dot" style="background:#EF4444"></i>Cible &nbsp;<i class="heat-dot" style="background:#F59E0B"></i>Secondaire</span>
      </div>`;
  } else if (g.tab === "gif") {
    if (g.gifLoading) {
      mediaBody = `<div style="color:var(--text-2);padding:48px 12px">Recherche du GIF animé (ExerciseDB Open Source)…</div>`;
    } else if (g.gifData?.gifUrl) {
      mediaBody = `
        <img class="media-img" src="${escapeHtml(g.gifData.gifUrl)}" alt="${escapeHtml(ex.name)}" onerror="this.outerHTML='<div style=\\'color:var(--text-2);padding:24px\\'>GIF indisponible sur ce réseau — passe sur l\\'onglet Photos 1/2.</div>'" />
        <div class="media-controls">
          <span>${escapeHtml(g.gifData.title)}</span>
          <span>${escapeHtml(g.gifData.source)}</span>
        </div>`;
    } else {
      mediaBody = `
        <div style="color:var(--text-2);text-align:center;padding:34px 14px">
          Aucun GIF exact trouvé sur ExerciseDB pour cette variante.<br/>
          ${g.photos.length ? `<button class="btn btn-primary btn-sm" style="margin-top:12px" data-action="guide-tab" data-tab="photos" type="button">Voir les photos Départ / Contraction</button>` : ""}
        </div>`;
    }
  } else {
    if (g.photos.length) {
      const currentUrl = g.photos[g.photoIdx] || g.photos[0];
      mediaBody = `
        <img id="guide-photo-img" class="media-img" src="${escapeHtml(currentUrl)}" alt="${escapeHtml(ex.name)}" />
        <div class="media-controls">
          <span id="guide-photo-phase">${g.photoIdx === 0 ? "Phase 1 · Position de départ" : "Phase 2 · Contraction"}</span>
          <div class="btn-row" style="gap:6px">
            <button class="chip-btn" data-action="photo-toggle" type="button">${g.photoPlaying ? "⏸ Pause" : "▶ Lecture"}</button>
            <button class="chip-btn" data-action="photo-speed" type="button">${g.photoSpeedMs === 1100 ? "1×" : "0.5×"}</button>
          </div>
        </div>`;
    } else {
      mediaBody = `<div style="color:var(--text-2);text-align:center;padding:34px 14px">Photos séquentielles non mappées pour cet exercice externe — utilise le GIF animé ou la Heatmap GymFit v2.</div>`;
    }
  }

  const instructions = g.details?.instructions?.length ? g.details.instructions : [];
  const tips = g.details?.tips?.length ? g.details.tips : [];
  const mistakes = (ex.mistakes?.length ? ex.mistakes : g.details?.mistakes) || [];

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:12px">
      <div>
        <div class="section-kicker" style="margin-bottom:4px">Guide Biomécanique &amp; Médias</div>
        <h2 style="margin:0;font-size:1.25rem">${escapeHtml(ex.name)}</h2>
        <div class="btn-row" style="margin-top:6px;gap:5px">${primLabels}${secLabels}</div>
      </div>
      <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">✕</button>
    </div>

    <div class="media-tabs">
      <button class="media-tab ${g.tab === "anatomy" ? "is-active" : ""}" data-action="guide-tab" data-tab="anatomy" type="button">Anatomie HD</button>
      <button class="media-tab ${g.tab === "gif" ? "is-active" : ""}" data-action="guide-tab" data-tab="gif" type="button">GIF Animé</button>
      <button class="media-tab ${g.tab === "photos" ? "is-active" : ""}" data-action="guide-tab" data-tab="photos" type="button">Photos 1/2</button>
    </div>

    <div class="media-viewport">${mediaBody}</div>

    ${
      ex.cue || ex.trajectory
        ? `
      <div class="guide-section">
        <h4>⚡ Astuce Pro &amp; Trajectoire articulaire</h4>
        ${ex.cue ? `<p style="margin:0 0 6px;font-size:0.88rem;color:var(--text-0)">${escapeHtml(ex.cue)}</p>` : ""}
        ${ex.trajectory ? `<p style="margin:0;font-size:0.84rem;color:var(--text-2)"><strong>Trajectoire :</strong> ${escapeHtml(ex.trajectory)}</p>` : ""}
      </div>`
        : ""
    }

    ${
      mistakes.length
        ? `
      <div class="guide-section">
        <h4>⚠ Erreurs fréquentes à éviter</h4>
        <ul class="guide-list">${mistakes.slice(0, 4).map((m) => `<li>${escapeHtml(m)}</li>`).join("")}</ul>
      </div>`
        : ""
    }

    ${
      instructions.length || tips.length
        ? `
      <div class="guide-section">
        <h4>📋 Consignes GymFit API v2</h4>
        <ul class="guide-list">${[...instructions.slice(0, 4), ...tips.slice(0, 2)].map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
      </div>`
        : ""
    }
  `);

  startPhotoLoopIfNeeded();
}

// ============================================================================
// MODALE « MACHINE OCCUPÉE ? » (SWAP INSTANTANÉ VIA GYMFIT V2 + LOCAL)
// ============================================================================
let swapContext = null; // { exIdx, candidates }

async function openSwapModal(exIdx) {
  const prog = getActiveProgram();
  const ex = prog.exercises[exIdx];
  if (!ex) return;

  const localAlts = getLocalAlternatives(ex);
  swapContext = { exIdx, candidates: localAlts };

  renderSwapModal(ex, localAlts, true);

  // Hydrate aussi depuis GymFit API v2 en arrière-plan
  try {
    const primaryKey = ex.primary?.[0] || "chest";
    const mg = MUSCLE_GROUPS.find((m) => m.id === primaryKey);
    const gf = await fetchGymFitAlternatives(ex.slug || "", mg?.gymfit || primaryKey);
    if (!swapContext || swapContext.exIdx !== exIdx) return;

    const existingNames = new Set(localAlts.map((x) => x.name.toLowerCase()));
    const remoteUnique = (gf.items || [])
      .filter((it) => it.name.toLowerCase() !== ex.name.toLowerCase() && !existingNames.has(it.name.toLowerCase()))
      .slice(0, 5);

    swapContext.candidates = [...localAlts, ...remoteUnique];
    renderSwapModal(ex, swapContext.candidates, false, gf.source);
  } catch {
    if (swapContext && swapContext.exIdx === exIdx) {
      renderSwapModal(ex, swapContext.candidates, false, "Alternatives biomécaniques locales");
    }
  }
}

function renderSwapModal(ex, candidates, loading, sourceLabel = "") {
  const rows = candidates.length
    ? candidates
        .map(
          (alt, idx) => `
        <div class="feed-item" style="flex-direction:row;align-items:center;justify-content:space-between;gap:12px">
          <div>
            <strong>${escapeHtml(alt.name)}</strong>
            <div style="font-size:0.78rem;color:var(--text-2);margin-top:2px">
              ${(alt.primary || []).map((m) => MUSCLE_LABELS[m] || m).join(" · ")}
              ${alt.equipment ? ` · ${escapeHtml(alt.equipment)}` : ""}
            </div>
          </div>
          <button class="btn btn-primary btn-sm" data-action="confirm-swap" data-cand="${idx}" type="button">Remplacer</button>
        </div>`
        )
        .join("")
    : `<div style="color:var(--text-2)">Aucune alternative trouvée.</div>`;

  openModal(`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px">
      <div>
        <div class="section-kicker" style="margin-bottom:4px">Machine occupée ?</div>
        <h2 style="margin:0;font-size:1.2rem">Remplacer : ${escapeHtml(ex.name)}</h2>
        <p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-2)">
          ${loading ? "Recherche d'alternatives compatibles sur GymFit v2…" : escapeHtml(sourceLabel || "Même groupe musculaire ciblé")}
        </p>
      </div>
      <button class="btn btn-ghost btn-sm" data-action="close-modal" type="button">✕</button>
    </div>
    <div class="feed-list">${rows}</div>
  `);
}

// ============================================================================
// EXPLORATEUR GYMFIT V2
// ============================================================================
async function runExplorerGymFitSearch() {
  explorerState.loading = true;
  explorerState.error = "";
  renderCurrentView();

  try {
    const mg = MUSCLE_GROUPS.find((m) => m.id === explorerState.muscle);
    const q = explorerState.query || mg?.gymfit || "press";
    const res = await searchGymFitExercises(q, {
      muscle: mg?.gymfit || "",
      equipment: explorerState.equipment,
      limit: 18,
    });
    explorerState.items = res.items;
    explorerState.source = res.source;
  } catch (err) {
    explorerState.items = null;
    explorerState.source = "Bibliothèque Fitness Park (repli)";
    explorerState.error = "";
    showToast(`GymFit : ${err.message} — affichage du catalogue local`, "err");
  } finally {
    explorerState.loading = false;
    renderCurrentView();
  }
}

function getCurrentExplorerList() {
  if (explorerState.items !== null) return explorerState.items;
  return LOCAL_EXERCISES.filter((ex) => {
    const matchQ =
      !explorerState.query ||
      ex.name.toLowerCase().includes(explorerState.query.toLowerCase()) ||
      ex.gymfitQuery.toLowerCase().includes(explorerState.query.toLowerCase());
    const matchM =
      !explorerState.muscle ||
      ex.primary.includes(explorerState.muscle) ||
      (ex.secondary || []).includes(explorerState.muscle);
    const matchE = !explorerState.equipment || ex.equipment === explorerState.equipment;
    return matchQ && matchM && matchE;
  });
}

// ============================================================================
// DÉLÉGATION GLOBALE D'ÉVÉNEMENTS
// ============================================================================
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

  // Dashboard : Atlas interactif & Vue Anatome
  if (action === "select-muscle") {
    const m = btn.dataset.muscle;
    selectedMuscle = selectedMuscle === m ? "" : m;
    renderCurrentView();
    return;
  }

  if (action === "explore-muscle") {
    explorerState.muscle = btn.dataset.muscle || "";
    explorerState.query = "";
    explorerState.items = null;
    explorerState.source = "Bibliothèque Fitness Park";
    currentView = "explorer";
    renderCurrentView();
    return;
  }

  if (action === "set-anatomy-mode") {
    const mode = btn.dataset.mode;
    anatomyMode = mode;
    if (mode === "anatome" && !cachedAnatomeSvg) {
      renderCurrentView();
      const stage = document.getElementById("dashboard-anatomy-stage");
      if (stage) stage.innerHTML = `<div style="color:var(--text-2);font-size:0.86rem">Chargement du rendu Anatome Open Source…</div>`;
      const res = await fetchAnatomeRecoverySvg(computeMuscleLoad7d());
      if (res?.svg) {
        cachedAnatomeSvg = sanitizeSvg(res.svg);
      } else {
        anatomyMode = "atlas";
        showToast("Anatome indisponible pour le moment — Atlas Sculpté HD affiché.", "ok");
      }
    }
    renderCurrentView();
    return;
  }

  // Séance : programmes, séries, guide, swap, suppression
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

  if (action === "remove-exo") {
    const exIdx = Number(btn.dataset.ex);
    setState((s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      if (prog.exercises.length <= 1) {
        showToast("Garde au moins un exercice dans la séance.", "err");
        return s;
      }
      prog.exercises.splice(exIdx, 1);
      return { ...s, programs };
    });
    return;
  }

  if (action === "open-exo-guide") {
    const prog = getActiveProgram();
    openExerciseGuide(prog.exercises[Number(btn.dataset.ex)]);
    return;
  }

  if (action === "guide-tab" && activeGuide) {
    activeGuide.tab = btn.dataset.tab;
    renderGuideModal();
    return;
  }

  if (action === "photo-toggle" && activeGuide) {
    activeGuide.photoPlaying = !activeGuide.photoPlaying;
    renderGuideModal();
    return;
  }

  if (action === "photo-speed" && activeGuide) {
    activeGuide.photoSpeedMs = activeGuide.photoSpeedMs === 1100 ? 2000 : 1100;
    renderGuideModal();
    return;
  }

  if (action === "open-swap") {
    openSwapModal(Number(btn.dataset.ex));
    return;
  }

  if (action === "confirm-swap" && swapContext) {
    const cand = swapContext.candidates[Number(btn.dataset.cand)];
    if (!cand) return;
    const exIdx = swapContext.exIdx;
    setState((s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      const old = prog.exercises[exIdx];
      prog.exercises[exIdx] = {
        ...old,
        id: cand.id || "swap_" + Date.now(),
        slug: cand.slug || "",
        name: cand.name,
        gymfitQuery: cand.gymfitQuery || cand.name,
        freeDbId: cand.freeDbId || "",
        equipment: cand.equipment || "",
        primary: cand.primary?.length ? cand.primary : old.primary,
        secondary: cand.secondary || [],
        cue: cand.cue || `Alternative sélectionnée (${cand.equipment || "GymFit v2"}).`,
        trajectory: cand.trajectory || "",
        mistakes: cand.mistakes || [],
      };
      return { ...s, programs };
    });
    closeModal();
    showToast(`Remplacé par : ${cand.name}`, "ok");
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
      return { ...s, programs, lastPerfs, history: [session, ...s.history].slice(0, 60) };
    });

    cachedAnatomeSvg = "";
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

  // Explorateur : filtres, aperçu, ajout
  if (action === "explorer-muscle") {
    explorerState.muscle = btn.dataset.muscle;
    explorerState.items = null;
    explorerState.source = "Bibliothèque Fitness Park";
    renderCurrentView();
    return;
  }

  if (action === "explorer-equip") {
    explorerState.equipment = btn.dataset.equip;
    explorerState.items = null;
    explorerState.source = "Bibliothèque Fitness Park";
    renderCurrentView();
    return;
  }

  if (action === "explorer-preview") {
    const list = getCurrentExplorerList();
    openExerciseGuide(list[Number(btn.dataset.idx)]);
    return;
  }

  if (action === "explorer-add") {
    const list = getCurrentExplorerList();
    const item = list[Number(btn.dataset.idx)];
    if (!item) return;
    setState((s) => {
      const programs = structuredClone(s.programs);
      const prog = programs.find((p) => p.id === s.activeProgramId) || programs[0];
      prog.exercises.push({
        id: item.id || "ex_" + Date.now(),
        slug: item.slug || "",
        name: item.name,
        gymfitQuery: item.gymfitQuery || item.name,
        freeDbId: item.freeDbId || "",
        equipment: item.equipment || "",
        primary: item.primary?.length ? item.primary : ["chest"],
        secondary: item.secondary || [],
        restSec: item.restSec || 90,
        cue: item.cue || "Exercice ajouté depuis l'Explorateur Kinetiks.",
        trajectory: item.trajectory || "",
        mistakes: item.mistakes || [],
        sets: [
          { weight: 20, reps: 12, done: false },
          { weight: 20, reps: 12, done: false },
          { weight: 20, reps: 12, done: false },
        ],
      });
      return { ...s, programs };
    });
    showToast(`${item.name} ajouté à ta séance !`, "ok");
    return;
  }

  // Chrono
  if (action === "rest-adjust") {
    restSecondsLeft = Math.max(5, restSecondsLeft + Number(btn.dataset.delta || 0));
    updateRestClock();
    return;
  }

  if (action === "rest-stop") {
    stopRestTimer();
    return;
  }

  // Crew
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

  // Coach & Profil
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

// Saisie en direct des poids/reps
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

  if (act === "explorer-search") {
    explorerState.query = String(fd.get("q") || "").trim();
    await runExplorerGymFitSearch();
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

// PWA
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
