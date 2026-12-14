// ============================================================================
// Kinetiks Pro — Contrôleur UI Principal (SPA PWA 4 Onglets, 0 ms Boot)
// 100 % Déterministe · 0 % IA Générative · 0 Clé API
// ============================================================================

import {
  MUSCLE_GROUPS,
  MUSCLE_ORDER,
  CYCLES,
  WORKOUT_PROGRAM,
  CIQUAL_FOODS
} from './data.js';

import {
  StorageEngine,
  toDateKey,
  formatDateFr,
  formatNumberFr,
  formatDuration,
  roundToStep,
  calcEpley1RM,
  calcLoadForRepsAndRIR,
  getSetTargetRir,
  getPeakWorkingWeightFromHistory,
  getLastExercisePerformance,
  getMesocycleDeloadStatus,
  rebuildProgressionFromHistory,
  getMachineNote,
  setMachineNote,
  computeWarmupRamp,
  computeWorkoutComparison,
  getSessionById,
  getExerciseById,
  getEffectiveVariant,
  getSelectedVariantKey,
  getReferenceWeight,
  getEffectiveSetCount,
  getEffectiveWeight,
  getCorrelatedWeight,
  learnRatiosFromWorkout,
  isProgressionTierValidated,
  getLatestVisbodyPair,
  computeVisbodyMetrics,
  isTrainingDate,
  computeNutritionTargets,
  computeMuscleFatigue,
  computeBodyHeatmapMetrics,
  recommendNextSession,
  computeWeeklyStats,
  computeWeeklyVolumeByMuscle,
  computeWorkoutTonnage,
  detectNewPRs,
  getExercise1RMHistory,
  computePlateBreakdown,
  buildExportJSON,
  parseImportJSON,
  buildExportCSV
} from './engine.js';

import {
  startGlobalMediaLoop,
  ensureCatalogLoaded,
  renderExerciseMediaHTML,
  hydrateMediaBoxes,
  searchCatalogByMuscle
} from './media.js';

import {
  searchCiqualFoods,
  scaleFoodMacros,
  computeKcalFromMacros,
  parseFrenchFoodText,
  fetchOpenFoodFactsBarcode,
  searchOpenFoodFacts,
  startBarcodeScanner,
  stopBarcodeScanner,
  getDayNutrition,
  computeDayTotals,
  computeAdherence7d
} from './nutrition-engine.js';

import { runVisbodyOcr } from './ocr-visbody.js';
import { Anatomy3DViewer } from './anatomy3d.js';
import { svgIcon } from './icons.js';

// ----------------------------------------------------------------------------
// État global & Timers (rendu synchrone 0 ms dès le chargement)
// ----------------------------------------------------------------------------
let state = StorageEngine.loadSync();
let liveTickInterval = null;
let restState = null; // { remaining, total, nextLabel, onDone }
let restInterval = null;
let lastCorrNotice = {}; // { [exerciseId]: string }
let nutriSubTab = 'text'; // 'text' | 'off' | 'ciqual' | 'favs'
let offResults = [];
let offLoading = false;
let offError = '';
let selected1rmExerciseId = 's1_e1';
let chartInstances = {};
let body3dViewer = null;
let body3dMode = 'recovery'; // 'recovery' | 'volume' | 'strength'
let body3dSelectedMuscle = null;
let body3dSelectedRegionLabel = null;
let liveAnimClass = '';
let wakeLockSentinel = null;
const TAB_ORDER = ['accueil', 'seance', 'nutrition', 'visbody'];

// ----------------------------------------------------------------------------
// Utilitaires UI (échappement XSS, toasts, Web Audio bip, téléchargement)
// ----------------------------------------------------------------------------
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2900);
}

function playBeep(freq = 880, durationMs = 180, count = 2) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    for (let i = 0; i < count; i++) {
      const start = ctx.currentTime + i * 0.24;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + durationMs / 1000);
    }
    setTimeout(() => ctx.close().catch(() => {}), count * 300 + 300);
  } catch {}
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function persistAndRender(onlyActiveTab = true) {
  StorageEngine.save(state);
  updateShellChrome();
  if (onlyActiveTab) {
    renderTab(state.prefs.activeTab);
  } else {
    renderAllVisible();
  }
}

// ----------------------------------------------------------------------------
// Chrome global : Top Bar, Navigation, Bannière Flottante Live
// ----------------------------------------------------------------------------
const TAB_TITLES = {
  accueil: 'Accueil',
  seance: 'Séance',
  nutrition: 'Nutrition',
  visbody: 'Visbody'
};

// Exécute une transition visuelle native (View Transitions API si dispo, sinon immédiat)
function runViewTransition(updateDomFn) {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced && typeof document.startViewTransition === 'function') {
    try {
      document.startViewTransition(() => updateDomFn());
      return;
    } catch {}
  }
  updateDomFn();
}

// Screen Wake Lock API : garde l'écran iPhone/Android éveillé pendant la séance Live
async function syncScreenWakeLock() {
  if (!('wakeLock' in navigator)) return;
  const shouldKeepAwake = Boolean(state.activeWorkout && !state.activeWorkout.inSummary && !document.hidden);
  if (shouldKeepAwake && !wakeLockSentinel) {
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
    } catch {}
  } else if (!shouldKeepAwake && wakeLockSentinel) {
    try { await wakeLockSentinel.release(); } catch {}
    wakeLockSentinel = null;
  }
}

function updateShellChrome() {
  const activeTab = state.prefs.activeTab || 'accueil';
  const titleEl = document.getElementById('desktop-page-title');
  if (titleEl) titleEl.textContent = TAB_TITLES[activeTab] || 'Kinetiks Pro';


  // Nav active states
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === activeTab);
  });

  // Tab sections visibility
  ['accueil', 'seance', 'nutrition', 'visbody'].forEach((t) => {
    const sec = document.getElementById(`tab-${t}`);
    if (sec) {
      sec.hidden = t !== activeTab;
      sec.classList.toggle('active', t === activeTab);
    }
  });

  // Live indicator dots & floating resume banner
  const hasLive = Boolean(state.activeWorkout);
  const sDot = document.getElementById('sidebar-live-dot');
  const bDot = document.getElementById('bnav-live-dot');
  if (sDot) sDot.hidden = !hasLive;
  if (bDot) bDot.hidden = !hasLive;

  const banner = document.getElementById('live-resume-banner');
  if (banner) {
    banner.hidden = !(hasLive && activeTab !== 'seance');
  }
  updateLiveClocks();
  syncScreenWakeLock();
}

function updateLiveClocks() {
  if (!state.activeWorkout) return;
  const elapsedSec = Math.floor((Date.now() - state.activeWorkout.startedAt) / 1000);
  const formatted = formatDuration(elapsedSec);
  const bannerTxt = document.getElementById('live-resume-text');
  if (bannerTxt) {
    bannerTxt.textContent = `Séance en cours (${state.activeWorkout.sessionId}) · ${formatted}`;
  }
  const liveClock = document.getElementById('live-session-clock');
  if (liveClock) liveClock.textContent = formatted;
}

function startLiveTicker() {
  if (liveTickInterval) return;
  liveTickInterval = setInterval(updateLiveClocks, 1000);
}

function switchTab(tabName) {
  if (!TAB_TITLES[tabName]) return;
  const prevTab = state.prefs.activeTab || 'accueil';
  if (prevTab === tabName) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (prevTab === 'nutrition' && tabName !== 'nutrition') {
    stopBarcodeScanner();
  }

  const prevIdx = TAB_ORDER.indexOf(prevTab);
  const nextIdx = TAB_ORDER.indexOf(tabName);
  const slideCls = nextIdx >= prevIdx ? 'tab-slide-from-right' : 'tab-slide-from-left';

  state.prefs.activeTab = tabName;
  StorageEngine.save(state);
  updateShellChrome();
  renderTab(tabName);

  const sec = document.getElementById(`tab-${tabName}`);
  if (sec) {
    sec.classList.remove('tab-slide-from-right', 'tab-slide-from-left');
    void sec.offsetWidth; // Force reflow pour rejouer l'animation proprement
    sec.classList.add(slideCls);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function disposeBody3D() {
  if (body3dViewer) {
    body3dViewer.dispose();
    body3dViewer = null;
  }
}

function renderTab(tabName) {
  destroyInactiveCharts(tabName);
  if (tabName !== 'accueil') disposeBody3D();
  if (tabName === 'accueil') renderAccueil();
  else if (tabName === 'seance') renderSeance();
  else if (tabName === 'nutrition') renderNutrition();
  else if (tabName === 'visbody') renderVisbody();
}

function renderAllVisible() {
  renderTab(state.prefs.activeTab || 'accueil');
}

// ============================================================================
// ONGLET 1 · ACCUEIL
// ============================================================================
function renderKpiRingSVG(pct, color) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const r = 19;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return `
    <svg class="kpi-ring" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="5"/>
      <circle cx="24" cy="24" r="${r}" fill="none" stroke="${color}" stroke-width="5"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        stroke-linecap="round" transform="rotate(-90 24 24)"/>
      <text x="24" y="27.5" text-anchor="middle" fill="#F3F6FC" font-size="10.5" font-weight="800">${clamped}%</text>
    </svg>
  `;
}

function renderMiniScoreGaugeSVG(score, color) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const r = 16;
  const c = 2 * Math.PI * r;
  const offset = c - (s / 100) * c;
  return `
    <svg class="body3d-mini-gauge" viewBox="0 0 42 42" aria-hidden="true">
      <circle cx="21" cy="21" r="${r}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="4"/>
      <circle cx="21" cy="21" r="${r}" fill="none" stroke="${color}" stroke-width="4"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        stroke-linecap="round" transform="rotate(-90 21 21)"/>
      <text x="21" y="24.5" text-anchor="middle" fill="#F3F6FC" font-size="11.5" font-weight="800">${s}</text>
    </svg>
  `;
}

function renderMuscleBarsHTML(heatmapData, selectedKey) {
  return MUSCLE_ORDER.map((k) => {
    const m = heatmapData.muscles[k];
    if (!m) return '';
    return `
      <div class="muscle-bar-row ${selectedKey === k ? 'is-selected' : ''}" data-muscle-click="${k}">
        <span class="muscle-bar-name">${esc(m.label)}</span>
        <div class="muscle-bar-track">
          <div class="muscle-bar-fill" style="width:${m.barPct}%;background:${m.color}"></div>
        </div>
        <span class="muscle-bar-pct" style="color:${m.color}">${esc(m.valueText)}</span>
      </div>
    `;
  }).join('');
}

function updateBody3DHud(rootEl, heatmapData) {
  if (!rootEl || !heatmapData) return;
  const card = rootEl.querySelector('#body3d-card');
  if (card) card.setAttribute('data-accent', heatmapData.accentKey || 'green');

  const sub = rootEl.querySelector('#body3d-subtitle');
  if (sub) sub.textContent = heatmapData.subtitle;

  const legBar = rootEl.querySelector('#body3d-legend-bar');
  if (legBar) legBar.style.background = heatmapData.legendGradient;
  const legL = rootEl.querySelector('#body3d-legend-left');
  if (legL) legL.textContent = heatmapData.legendLeft;
  const legR = rootEl.querySelector('#body3d-legend-right');
  if (legR) legR.textContent = heatmapData.legendRight;

  const gaugeWrap = rootEl.querySelector('#body3d-mini-gauge-wrap');
  if (gaugeWrap) gaugeWrap.innerHTML = renderMiniScoreGaugeSVG(heatmapData.globalScore, heatmapData.accentColor);

  const footScore = rootEl.querySelector('#body3d-foot-score');
  if (footScore) {
    footScore.textContent = String(heatmapData.globalScore);
    footScore.style.borderColor = heatmapData.accentColor;
    footScore.style.boxShadow = `0 0 18px ${heatmapData.accentColor}55`;
  }

  rootEl.querySelectorAll('[data-body3d-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.body3dMode === heatmapData.mode);
  });

  // Met à jour la carte flottante si un muscle est sélectionné
  const insp = rootEl.querySelector('#body3d-inspector');
  if (insp) {
    const sel = body3dSelectedMuscle ? heatmapData.muscles[body3dSelectedMuscle] : null;
    if (!sel) {
      insp.hidden = true;
      insp.innerHTML = '';
    } else {
      insp.hidden = false;
      insp.innerHTML = `
        <div class="body3d-inspector-main">
          <div class="body3d-inspector-title">
            <span class="body3d-inspector-dot" style="background:${sel.color}"></span>
            <span>${esc(sel.label)}</span>
            <span class="badge" style="color:${sel.color};border-color:${sel.color}55;">${esc(sel.status)} · ${esc(sel.valueText)}</span>
          </div>
          ${body3dSelectedRegionLabel ? `<div style="font-size:11px;color:var(--amber);font-weight:600;margin-top:1px;">${esc(body3dSelectedRegionLabel)}</div>` : ''}
          <div class="body3d-inspector-detail">${esc(sel.detail)}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-inspector-session" data-go-session="${esc(sel.targetSessionId)}">
          ${esc(sel.targetSessionId)} →
        </button>
      `;
      insp.querySelector('#btn-inspector-session')?.addEventListener('click', (e) => {
        state.prefs.selectedSessionId = e.currentTarget.dataset.goSession;
        switchTab('seance');
      });
    }
  }

  // Met à jour la liste synchronisée des 12 muscles
  const barsEl = rootEl.querySelector('#body3d-muscle-bars');
  if (barsEl) {
    barsEl.innerHTML = renderMuscleBarsHTML(heatmapData, body3dSelectedMuscle);
    barsEl.querySelectorAll('[data-muscle-click]').forEach((row) => {
      row.addEventListener('click', () => {
        const key = row.dataset.muscleClick;
        if (body3dViewer) {
          body3dViewer.selectMuscle(key);
        } else {
          body3dSelectedMuscle = body3dSelectedMuscle === key ? null : key;
          updateBody3DHud(rootEl, heatmapData);
        }
      });
    });
  }
}

function renderAccueil() {
  const el = document.getElementById('tab-accueil');
  if (!el) return;

  disposeBody3D();

  const fatigueMap = computeMuscleFatigue(state.workouts, state.activeWorkout);
  const heatmapData = computeBodyHeatmapMetrics(state, body3dMode);
  const weekly = computeWeeklyStats(state.workouts);
  const reco = recommendNextSession(state.workouts, fatigueMap);
  const { latest, prev } = getLatestVisbodyPair(state);
  const clinical = computeVisbodyMetrics(latest, prev, state.profile);

  const todayKey = toDateKey();
  const todayNutri = getDayNutrition(state, todayKey);
  const todayTotals = computeDayTotals(todayNutri);
  const todayIsOn = isTrainingDate(state, todayKey);
  const todayTargets = computeNutritionTargets(latest, todayIsOn);

  const sessionsPct = (weekly.sessionsThisWeek / 4) * 100;
  const volPct = (weekly.tonnage7dTons / 40) * 100;
  const protPct = todayTargets.proteinG > 0 ? (todayTotals.p / todayTargets.proteinG) * 100 : 0;
  const ffmiPct = Math.min(100, (clinical.ffmiNormalized / 26) * 100);

  const heroHTML = state.activeWorkout
    ? `
      <div class="card hero-card">
        <div class="hero-top">
          <div>
            <span class="badge badge-green">● Séance Live active</span>
            <h2 class="hero-title">${esc(state.activeWorkout.sessionName)}</h2>
            <p class="hero-desc">Progression sauvegardée en direct · carte 3D mise à jour à chaque série.</p>
          </div>
        </div>
        <div class="hero-meta">
          <span class="badge badge-amber">Cycle : ${esc(CYCLES[state.activeWorkout.cycle]?.shortLabel || '')}</span>
          <span class="badge">Séries validées : ${countDoneSets(state.activeWorkout)} / ${countTotalSets(state.activeWorkout)}</span>
        </div>
        <button type="button" class="btn btn-primary btn-full" id="btn-hero-resume">${svgIcon('play', 14)} Reprendre la séance Live</button>
      </div>
    `
    : `
      <div class="card hero-card">
        <div class="hero-top">
          <div>
            <span class="badge badge-amber">Prochaine séance recommandée</span>
            <h2 class="hero-title">${esc(reco.session.name)}</h2>
            <p class="hero-desc">${esc(reco.reason)}</p>
          </div>
        </div>
        <div class="hero-meta">
          <span class="badge badge-green">Fatigue cible : ${reco.avgFatigue} %</span>
          <span class="badge">${reco.session.exercises.length} exercices</span>
          <span class="badge">Cycle : ${esc(CYCLES[state.prefs.cycle]?.shortLabel)}</span>
        </div>
        <button type="button" class="btn btn-primary btn-full" id="btn-hero-start" data-session="${reco.session.id}">
          Préparer ${esc(reco.session.id)} · ${esc(reco.session.shortName)} →
        </button>
      </div>
    `;

  const readinessOptions = [
    { key: 'good', ico: svgIcon('bolt', 17), label: 'En forme' },
    { key: 'medium', ico: svgIcon('activity', 17), label: 'Moyen' },
    { key: 'tired', ico: svgIcon('batteryLow', 17), label: 'Fatigué' }
  ];

  el.innerHTML = `
    <!-- Bande Semaine 7 jours -->
    <div class="week-strip" aria-label="Semaine en cours">
      ${weekly.weekDays.map((d) => `
        <div class="week-day ${d.isToday ? 'is-today' : ''}">
          <span>${d.label}</span>
          <span class="week-day-num">${d.dayNum}</span>
          <span class="week-dot ${weekly.completedDateKeys.has(d.dateKey) ? 'done' : ''}" title="${weekly.completedDateKeys.has(d.dateKey) ? 'Séance validée' : 'Repos'}"></span>
        </div>
      `).join('')}
    </div>

    <!-- Carte Héro Intelligente -->
    ${heroHTML}

    <!-- 4 Anneaux KPI SVG -->
    <div class="kpi-grid">
      <div class="kpi-card">
        ${renderKpiRingSVG(sessionsPct, '#22C55E')}
        <div class="kpi-info">
          <div class="kpi-label">Semaine</div>
          <div class="kpi-val">${weekly.sessionsThisWeek} / 4</div>
          <div class="kpi-sub">Split Haut/Bas 4J</div>
        </div>
      </div>

      <div class="kpi-card">
        ${renderKpiRingSVG(volPct, '#F59E0B')}
        <div class="kpi-info">
          <div class="kpi-label">Volume 7j</div>
          <div class="kpi-val">${formatNumberFr(weekly.tonnage7dTons, 1)} t</div>
          <div class="kpi-sub">${weekly.tonnage7dKg.toLocaleString('fr-FR')} kg soulevés</div>
        </div>
      </div>

      <div class="kpi-card">
        ${renderKpiRingSVG(protPct, '#38BDF8')}
        <div class="kpi-info">
          <div class="kpi-label">Protéines ${todayTargets.mode}</div>
          <div class="kpi-val">${Math.round(todayTotals.p)} / ${todayTargets.proteinG} g</div>
          <div class="kpi-sub">${todayTotals.kcal} / ${todayTargets.kcal} kcal</div>
        </div>
      </div>

      <div class="kpi-card">
        ${renderKpiRingSVG(ffmiPct, '#FBBF24')}
        <div class="kpi-info">
          <div class="kpi-label">FFMI ajusté</div>
          <div class="kpi-val">${formatNumberFr(clinical.ffmiNormalized, 1)}</div>
          <div class="kpi-sub">Bras D ${clinical.armDeltaG} g</div>
        </div>
      </div>
    </div>

    <!-- MON CORPS 3D INTERACTIF (WebGL Three.js + Morphing Récupération / Volume / Force) -->
    <div class="card body3d-card" id="body3d-card" data-accent="${heatmapData.accentKey}">
      <div class="body3d-header">
        <div class="body3d-title-wrap">
          <h3 class="body3d-title">Mon corps</h3>
          <span class="body3d-subtitle" id="body3d-subtitle">${esc(heatmapData.subtitle)}</span>
        </div>
        <div class="body3d-top-right">
          <div class="body3d-legend-wrap">
            <div class="body3d-legend-bar" id="body3d-legend-bar" style="background:${heatmapData.legendGradient}"></div>
            <div class="body3d-legend-labels">
              <span id="body3d-legend-left">${esc(heatmapData.legendLeft)}</span>
              <span id="body3d-legend-right">${esc(heatmapData.legendRight)}</span>
            </div>
          </div>
          <div id="body3d-mini-gauge-wrap">
            ${renderMiniScoreGaugeSVG(heatmapData.globalScore, heatmapData.accentColor)}
          </div>
        </div>
      </div>

      <div class="body3d-layout">
        <div>
          <div class="body3d-stage">
            <div class="body3d-controls-row">
              <div class="body3d-cam-group">
                <button type="button" class="cam-pill" data-cam-preset="front">Face</button>
                <button type="button" class="cam-pill" data-cam-preset="back">Dos</button>
                <button type="button" class="cam-pill" data-cam-preset="threeQuarter">3/4</button>
                <button type="button" class="cam-pill active" data-cam-preset="toggleSpin">${svgIcon('rotate', 13)}<span>Auto</span></button>
              </div>
              <div class="body3d-cam-group">
                <button type="button" class="cam-pill cam-pill-icon" data-cam-zoom="1.22" aria-label="Dézoomer">${svgIcon('minus', 13)}</button>
                <button type="button" class="cam-pill cam-pill-icon" data-cam-zoom="0.82" aria-label="Zoomer">${svgIcon('plus', 13)}</button>
              </div>
            </div>

            <div class="body3d-loading-pill" id="body3d-loading-pill" hidden>
              <div id="body3d-loading-txt">Chargement 3D…</div>
              <div class="body3d-loading-bar"><div class="body3d-loading-fill" id="body3d-loading-fill" style="width:10%"></div></div>
            </div>

            <div class="body3d-viewport" id="body3d-viewport"></div>

            <div class="body3d-inspector" id="body3d-inspector" hidden></div>

            <div class="body3d-foot-score" id="body3d-foot-score" style="border-color:${heatmapData.accentColor};box-shadow:0 0 18px ${heatmapData.accentColor}55;">
              ${heatmapData.globalScore}
            </div>
          </div>

          <!-- Switcher 3 modes (transition couleur animée en direct) -->
          <div class="body3d-modes" role="tablist" aria-label="Mode de visualisation corporelle">
            <button type="button" class="body3d-mode-btn ${body3dMode === 'recovery' ? 'active' : ''}" data-body3d-mode="recovery">Récupération</button>
            <button type="button" class="body3d-mode-btn ${body3dMode === 'volume' ? 'active' : ''}" data-body3d-mode="volume">Volume</button>
            <button type="button" class="body3d-mode-btn ${body3dMode === 'strength' ? 'active' : ''}" data-body3d-mode="strength">Force</button>
          </div>
          <div class="body3d-credit" id="body3d-hint">Glisser 360° · Taper un muscle · Z-Anatomy (CC BY-SA 4.0)</div>
        </div>

        <div class="muscle-bars-grid" id="body3d-muscle-bars" style="margin-top:12px;">
          ${renderMuscleBarsHTML(heatmapData, body3dSelectedMuscle)}
        </div>
      </div>
    </div>

    <!-- Check-in Forme du jour -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Forme du jour</h3>
          <div class="section-sub">Auto-adapte le volume des exercices accessoires en Séance</div>
        </div>
        ${state.prefs.readiness === 'tired' ? '<span class="badge badge-amber">−1 série accessoires</span>' : ''}
      </div>
      <div class="readiness-grid">
        ${readinessOptions.map((opt) => `
          <button type="button" class="readiness-btn ${state.prefs.readiness === opt.key ? 'active' : ''}" data-readiness="${opt.key}">
            <span class="r-ico">${opt.ico}</span>
            <span>${opt.label}</span>
          </button>
        `).join('')}
      </div>
    </div>

    <!-- Historique de la semaine -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Historique de la semaine</h3>
          <div class="section-sub">Supprimer une séance recalcule immédiatement la carte 3D, le tonnage, le calendrier et Jour ON/OFF</div>
        </div>
      </div>
      ${weekly.thisWeekWorkouts.length === 0
        ? '<div class="empty-state">Aucune séance archivée cette semaine. Lancez votre première séance depuis l’onglet Séance.</div>'
        : `<div class="history-list">
            ${weekly.thisWeekWorkouts.map((w) => `
              <div class="history-item">
                <div class="history-info">
                  <div class="history-title">${esc(w.sessionName || w.sessionId)}</div>
                  <div class="history-meta">
                    ${formatDateFr(w.date)} · ${formatDuration(w.durationSec)} · ${w.doneSets || 0} séries · ${(w.tonnageKg || 0).toLocaleString('fr-FR')} kg · RPE ${w.rpe || '—'}
                  </div>
                </div>
                <div class="history-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-view-workout="${esc(w.id)}" title="Voir le bilan détaillé">${svgIcon('eye', 13)} Détail</button>
                  <button type="button" class="btn btn-danger btn-sm" data-delete-workout="${esc(w.id)}" title="Supprimer cette séance">Suppr.</button>
                </div>
              </div>
            `).join('')}
          </div>`
      }
    </div>
  `;

  // Montage du moteur 3D WebGL (ou repli 2.5D sculpté automatique)
  const viewport = el.querySelector('#body3d-viewport');
  if (viewport) {
    const loadPill = el.querySelector('#body3d-loading-pill');
    const loadTxt = el.querySelector('#body3d-loading-txt');
    const loadFill = el.querySelector('#body3d-loading-fill');

    body3dViewer = new Anatomy3DViewer(viewport, {
      onSelectMuscle: (muscleKey, regionLabel) => {
        body3dSelectedMuscle = muscleKey;
        body3dSelectedRegionLabel = regionLabel || null;
        const freshData = computeBodyHeatmapMetrics(state, body3dMode);
        updateBody3DHud(el, freshData);
      },
      onLoadProgress: (pct, msg) => {
        if (!loadPill) return;
        if (pct === null) {
          loadPill.hidden = true;
          return;
        }
        loadPill.hidden = false;
        if (loadTxt && msg) loadTxt.textContent = msg;
        if (loadFill) loadFill.style.width = `${Math.max(5, Math.min(100, pct))}%`;
      },
      onEngineChange: ({ mode, label }) => {
        const hint = el.querySelector('#body3d-hint');
        if (hint) {
          hint.textContent = mode === 'glb3d'
            ? 'Glisser 360° · Taper un muscle · Z-Anatomy 3D (126 régions)'
            : 'Mode 2.5D hors-ligne · Taper un muscle';
        }
      }
    });
    body3dViewer.init(heatmapData);
  }

  el.querySelectorAll('[data-cam-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      body3dViewer?.zoom(Number(btn.dataset.camZoom));
    });
  });

  // Bindings boutons caméra 3D
  el.querySelectorAll('[data-cam-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!body3dViewer) return;
      const preset = btn.dataset.camPreset;
      const spinning = body3dViewer.setView(preset);
      el.querySelectorAll('[data-cam-preset]').forEach((b) => {
        if (b.dataset.camPreset === 'toggleSpin') {
          b.classList.toggle('active', Boolean(spinning));
        } else {
          b.classList.toggle('active', b.dataset.camPreset === preset && !spinning);
        }
      });
    });
  });

  // Switcher Récupération / Volume / Force EN PLACE (morphing fluide sans recharger la scène 3D !)
  el.querySelectorAll('[data-body3d-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      body3dMode = btn.dataset.body3dMode;
      const nextData = computeBodyHeatmapMetrics(state, body3dMode);
      if (body3dViewer) body3dViewer.updateData(nextData, false);
      updateBody3DHud(el, nextData);
    });
  });

  // Attacher clic sur la liste initiale des 12 muscles
  updateBody3DHud(el, heatmapData);

  // Bindings Accueil
  el.querySelector('#btn-hero-start')?.addEventListener('click', (e) => {
    state.prefs.selectedSessionId = e.currentTarget.dataset.session;
    switchTab('seance');
  });
  el.querySelector('#btn-hero-resume')?.addEventListener('click', () => {
    switchTab('seance');
  });
  el.querySelectorAll('[data-readiness]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.readiness = btn.dataset.readiness;
      persistAndRender(true);
      if (state.prefs.readiness === 'tired') {
        showToast('Mode Fatigué activé : −1 série sur les exercices accessoires.');
      }
    });
  });
  el.querySelectorAll('[data-view-workout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.workouts.find((w) => w.id === btn.dataset.viewWorkout);
      if (target) openWorkoutDetailModal(target);
    });
  });

  el.querySelectorAll('[data-delete-workout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.deleteWorkout;
      const target = state.workouts.find((w) => w.id === id);
      if (!confirm('Supprimer cette séance ? La fatigue 96h, le tonnage, les PR, les charges de référence et le mode ON/OFF seront recalculés.')) return;
      state.workouts = state.workouts.filter((w) => w.id !== id);
      if (target && state.nutritionDays[target.date]) {
        const stillHasWorkout = state.workouts.some((w) => w.date === target.date);
        if (!stillHasWorkout && state.nutritionDays[target.date].modeOverride === 'ON') {
          state.nutritionDays[target.date].modeOverride = null;
        }
      }
      rebuildProgressionFromHistory(state);
      persistAndRender(true);
      showToast('Séance supprimée : fatigue 3D, PR, références et Jour ON/OFF recalculés.');
    });
  });
}

// ============================================================================
// ONGLET 2 · SÉANCE (Préparation → Live → Chrono Repos → Bilan)
// ============================================================================
function countDoneSets(workout) {
  return (workout?.exercises || []).reduce((acc, ex) => acc + ex.sets.filter((s) => s.done).length, 0);
}

function countTotalSets(workout) {
  return (workout?.exercises || []).reduce((acc, ex) => acc + ex.sets.length, 0);
}

function renderAsymmetryBannerHTML() {
  const { latest } = getLatestVisbodyPair(state);
  const m = computeVisbodyMetrics(latest, null, state.profile);
  return `
    <div class="callout callout-amber">
      <span class="callout-icon">${svgIcon('scale', 14)}</span>
      <div>
        <strong>Protocole Asymétrie Bras Droit (${m.armDeltaG} g / +${formatNumberFr(m.armDeltaPct, 1)} % à gauche) :</strong>
        commencez <strong>toujours par le Bras Droit</strong> et plafonnez le Bras Gauche exactement au même nombre de répétitions.
      </div>
    </div>
  `;
}

function renderSeance() {
  const el = document.getElementById('tab-seance');
  if (!el) return;

  if (state.activeWorkout) {
    if (state.activeWorkout.inSummary) {
      renderSeanceSummary(el);
    } else {
      renderSeanceLive(el);
    }
    return;
  }
  renderSeancePrep(el);
}

function renderSeancePrep(el) {
  const session = getSessionById(state.prefs.selectedSessionId);
  const cycleKey = state.prefs.cycle || 'calibration';
  const cycle = CYCLES[cycleKey] || CYCLES.calibration;
  const readiness = state.prefs.readiness || 'good';
  const fatigueMap = computeMuscleFatigue(state.workouts, null);
  const mediaMode = state.prefs.mediaMode || 'oss-loop';

  el.innerHTML = `
    <!-- Sélecteur S1-S4 -->
    <div class="session-selector" role="tablist">
      ${WORKOUT_PROGRAM.map((s) => {
        const avgF = Math.round(
          s.targetMuscles.reduce((a, m) => a + (fatigueMap[m]?.pct || 0), 0) / s.targetMuscles.length
        );
        return `
          <button type="button" class="session-pill ${s.id === session.id ? 'active' : ''}" data-select-session="${s.id}">
            <strong>${s.id}</strong>
            <span>${esc(s.shortName)}</span>
            <small style="color:${avgF >= 50 ? 'var(--amber)' : 'var(--green)'}">${avgF} % fat.</small>
          </button>
        `;
      }).join('')}
    </div>

    <!-- En-tête séance + Cycles non destructifs -->
    <div class="card">
      <div class="section-header" style="margin-bottom:8px;">
        <div>
          <h2 class="section-title" style="font-size:17px;">${esc(session.name)}</h2>
          <div class="section-sub">${esc(session.focus)}</div>
        </div>
      </div>

      <div class="cycle-selector" style="margin-bottom:10px;">
        ${Object.values(CYCLES).map((c) => `
          <button type="button" class="cycle-pill ${c.key === cycleKey ? 'active' : ''}" data-select-cycle="${c.key}">
            ${esc(c.shortLabel)}
            <small>${esc(c.subLabel)}</small>
          </button>
        `).join('')}
      </div>

      <div class="callout ${cycleKey === 'deload' ? 'callout-amber' : ''}" style="margin-bottom:10px;">
        <span class="callout-icon">${svgIcon(cycleKey === 'deload' ? 'shield' : 'target', 14)}</span>
        <div><strong>${esc(cycle.shortLabel)} (${esc(cycle.rir)}) :</strong> ${esc(cycle.description)}</div>
      </div>

      ${getMesocycleDeloadStatus(state.workouts).deloadRecommended && cycleKey !== 'deload' ? `
        <div class="callout callout-amber" style="margin-bottom:10px;">
          <span class="callout-icon">${svgIcon('refresh', 14)}</span>
          <div><strong>Sem. 4 Décharge recommandée :</strong> vous avez cumulé ${getMesocycleDeloadStatus(state.workouts).sessionsSinceDeload} séances depuis votre dernière décharge (3 semaines complètes).</div>
        </div>
      ` : ''}

      ${readiness === 'tired' ? `
        <div class="callout callout-amber" style="margin-bottom:10px;">
          <span class="callout-icon">${svgIcon('batteryLow', 14)}</span>
          <div><strong>Forme « Fatigué » active :</strong> −1 série appliquée automatiquement sur tous les exercices accessoires.</div>
        </div>
      ` : ''}

      <button type="button" class="btn btn-primary btn-full" id="btn-launch-live">
        ${svgIcon('play', 14)} Lancer la séance Live (${esc(session.id)})
      </button>
    </div>

    <!-- Échauffement pliable calculé en direct sur le 1er polyarticulaire -->
    ${(() => {
      const mainEx = session.exercises.find((e) => e.role === 'compound' && !e.isCardio) || session.exercises[0];
      const mainKey = getSelectedVariantKey(state, mainEx.id);
      const mainVar = getEffectiveVariant(state, mainEx, mainKey);
      const mainRefW = getReferenceWeight(state, mainEx, mainKey);
      const mainPeak = getPeakWorkingWeightFromHistory(state.workouts, mainEx.id, mainKey);
      const mainEffW = getEffectiveWeight(mainRefW, mainVar.step, cycleKey, mainEx.repMin, mainPeak);
      const ramp = computeWarmupRamp(mainEffW, mainVar.step);
      return `
        <details class="warmup-details">
          <summary>
            <span>${svgIcon('flame', 15)} Gammes montantes · ${esc(mainVar.name)}</span>
            <span class="badge badge-amber">${mainEffW > 0 ? `Cible ${formatNumberFr(mainEffW, mainEffW % 1 ? 1 : 0)} kg` : '50 / 75 / 90 %'}</span>
          </summary>
          <div class="warmup-target-sub">
            Calculé automatiquement pour <strong>${esc(mainEx.name)}</strong> (${esc(mainVar.equipment)}, palier ${mainVar.step} kg) :
          </div>
          <div class="warmup-steps">
            ${ramp.map((st) => `
              <div class="warmup-step">
                <strong>${st.pct} %</strong>
                <span class="w-load">${esc(st.label)}</span>
                <span>${st.reps} reps · ${esc(st.cue)}</span>
              </div>
            `).join('')}
          </div>
          <p style="margin:9px 0 0;font-size:12px;color:var(--text-secondary);">
            Mobilité BTP express (3 min) : rotations externes élastique, ouverture thoracique et rétroversion du bassin avant la première série effective.
          </p>
        </details>
      `;
    })()}

    <!-- Barre d'affichage réelle : Photos ou Liste rapide sans images -->
    <div class="prep-toolbar">
      <span class="section-sub" style="font-weight:700;">${session.exercises.length} exercices · Trios A / B / C</span>
      <div class="day-mode-toggle">
        <button type="button" class="day-mode-btn ${state.prefs.showPrepPhotos !== false ? 'active' : ''}" data-prep-photos="1">${svgIcon('image', 13)} Photos</button>
        <button type="button" class="day-mode-btn ${state.prefs.showPrepPhotos === false ? 'active' : ''}" data-prep-photos="0">${svgIcon('list', 13)} Liste</button>
      </div>
    </div>

    <!-- Liste des 6 exercices avec trios A/B/C (Photos ou Liste rapide) -->
    ${session.exercises.map((ex, idx) => {
      const selKey = getSelectedVariantKey(state, ex.id);
      const effSets = getEffectiveSetCount(ex, cycleKey, readiness);
      const siblingIds = {
        A: getEffectiveVariant(state, ex, 'A').freeDbId,
        B: getEffectiveVariant(state, ex, 'B').freeDbId,
        C: getEffectiveVariant(state, ex, 'C').freeDbId
      };
      const corrMsg = lastCorrNotice[ex.id];
      const primaryMuscle = ex.primaryMuscles[0] || 'chest';

      return `
        <article class="prep-ex-card">
          <div class="prep-ex-head">
            <div>
              <h3 class="prep-ex-title">#${idx + 1} · ${esc(ex.name)}</h3>
              <div class="prep-ex-meta">
                ${ex.isCardio ? `${ex.repMin}–${ex.repMax} min · Zone 2` : `${effSets} séries × ${ex.repMin}–${ex.repMax} reps · Repos ${ex.restSec}s`}
                · <span style="color:var(--amber)">${esc(MUSCLE_GROUPS[primaryMuscle]?.label || '')}</span>
              </div>
            </div>
            <span class="badge">${ex.role === 'compound' ? 'Poly.' : ex.role === 'cardio' ? 'Cardio' : 'Acc.'}</span>
          </div>

          <div class="callout">
            <span class="callout-icon">${svgIcon('compass', 14)}</span>
            <div>${esc(ex.biomechNote)}</div>
          </div>

          ${ex.unilateralArm ? renderAsymmetryBannerHTML() : ''}

          ${state.prefs.showPrepPhotos !== false ? `
            <div class="variant-trio">
              ${['A', 'B', 'C'].map((vKey) => {
                const v = getEffectiveVariant(state, ex, vKey);
                const refW = getReferenceWeight(state, ex, vKey);
                const realPeak = getPeakWorkingWeightFromHistory(state.workouts, ex.id, vKey);
                const displayW = getEffectiveWeight(refW, v.step, cycleKey, ex.repMin, realPeak);
                const others = new Set(Object.entries(siblingIds).filter(([k]) => k !== vKey).map(([, id]) => id));
                return `
                  <div class="variant-card ${selKey === vKey ? 'active' : ''}">
                    <span class="variant-letter">${vKey}</span>
                    <button type="button" class="variant-edit-btn" data-edit-variant="${ex.id}:${vKey}" title="Remplacer la variante ${vKey}" aria-label="Modifier variante ${vKey}">${svgIcon('edit', 13)}</button>
                    <button type="button" class="variant-select-area" data-pick-variant="${ex.id}:${vKey}">
                      ${renderExerciseMediaHTML(v, primaryMuscle, mediaMode, others)}
                      <div class="variant-body">
                        <div class="variant-name">${esc(v.name)}</div>
                        <div class="variant-weight-hint">${ex.isCardio ? `Pente ${displayW}` : (displayW > 0 ? `${formatNumberFr(displayW, displayW % 1 ? 1 : 0)} kg` : 'PDC')} · ${esc(v.equipment)}</div>
                      </div>
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="prep-list-trio">
              ${['A', 'B', 'C'].map((vKey) => {
                const v = getEffectiveVariant(state, ex, vKey);
                const refW = getReferenceWeight(state, ex, vKey);
                const realPeak = getPeakWorkingWeightFromHistory(state.workouts, ex.id, vKey);
                const displayW = getEffectiveWeight(refW, v.step, cycleKey, ex.repMin, realPeak);
                return `
                  <div class="prep-list-pill ${selKey === vKey ? 'active' : ''}" data-pick-variant="${ex.id}:${vKey}" role="button" tabindex="0">
                    <div class="prep-list-top">
                      <span class="prep-list-letter">${vKey}</span>
                      <button type="button" class="prep-list-edit" data-edit-variant="${ex.id}:${vKey}" title="Remplacer la variante ${vKey}" aria-label="Modifier variante ${vKey}">${svgIcon('edit', 12)}</button>
                    </div>
                    <div class="variant-name" style="min-height:26px;">${esc(v.name)}</div>
                    <div class="variant-weight-hint">${ex.isCardio ? `Pente ${displayW}` : (displayW > 0 ? `${formatNumberFr(displayW, displayW % 1 ? 1 : 0)} kg` : 'PDC')}</div>
                  </div>
                `;
              }).join('')}
            </div>
          `}

          ${corrMsg ? `<div class="corr-banner">${esc(corrMsg)}</div>` : ''}

          <div class="machine-note-bar">
            <span class="machine-note-ico" title="Réglage machine mémorisé pour la variante ${selKey}">${svgIcon('wrench', 14)}</span>
            <input type="text" class="machine-note-input" maxlength="140"
              value="${esc(getMachineNote(state, ex.id, selKey))}"
              data-machine-note="${ex.id}:${selKey}"
              placeholder="Réglage var. ${selKey} (ex. siège cran 4, dossier 2, poignée neutre)…">
          </div>
        </article>
      `;
    }).join('')}

    <button type="button" class="btn btn-primary btn-full" id="btn-launch-live-bottom">
      ${svgIcon('play', 14)} Lancer la séance Live (${esc(session.id)})
    </button>
  `;

  hydrateMediaBoxes(el, mediaMode);

  // Bindings Prep
  el.querySelectorAll('[data-select-session]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.selectedSessionId = btn.dataset.selectSession;
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-prep-photos]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.showPrepPhotos = btn.dataset.prepPhotos === '1';
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-select-cycle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.cycle = btn.dataset.selectCycle;
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-pick-variant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [exId, toKey] = btn.dataset.pickVariant.split(':');
      const found = getExerciseById(exId);
      if (!found) return;
      const fromKey = getSelectedVariantKey(state, exId);
      if (fromKey !== toKey) {
        const fromW = getReferenceWeight(state, found.exercise, fromKey);
        const corr = getCorrelatedWeight(state, found.exercise, fromKey, toKey, fromW);
        if (!state.referenceWeights[exId]) state.referenceWeights[exId] = {};
        if (state.referenceWeights[exId][toKey] === undefined && corr.weight > 0) {
          state.referenceWeights[exId][toKey] = corr.weight;
        }
        const targetW = getReferenceWeight(state, found.exercise, toKey);
        if (!found.exercise.isCardio && (fromW > 0 || targetW > 0)) {
          lastCorrNotice[exId] = `⇄ Poids corrélé auto (${fromKey} → ${toKey}) : ${fromW} kg → ${targetW} kg · Ratio ×${corr.ratio} (${corr.source})`;
        }
      }
      state.selectedVariants[exId] = toKey;
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-machine-note]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const [exId, vKey] = inp.dataset.machineNote.split(':');
      setMachineNote(state, exId, vKey, inp.value);
      StorageEngine.save(state);
      showToast(`Réglage mémorisé (${vKey}).`);
    });
  });

  el.querySelectorAll('[data-edit-variant]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [exId, vKey] = btn.dataset.editVariant.split(':');
      openVariantEditorModal(exId, vKey);
    });
  });

  const launchFn = () => launchLiveSession(session);
  el.querySelector('#btn-launch-live')?.addEventListener('click', launchFn);
  el.querySelector('#btn-launch-live-bottom')?.addEventListener('click', launchFn);
}

function launchLiveSession(session) {
  const cycleKey = state.prefs.cycle || 'calibration';
  const readiness = state.prefs.readiness || 'good';

  state.prefs.liveViewMode = 'focus';
  liveAnimClass = 'live-launch-enter';

  const exercises = session.exercises.map((ex) => {
    const vKey = getSelectedVariantKey(state, ex.id);
    const v = getEffectiveVariant(state, ex, vKey);
    const refW = getReferenceWeight(state, ex, vKey);
    const realPeak = getPeakWorkingWeightFromHistory(state.workouts, ex.id, vKey);
    const effW = getEffectiveWeight(refW, v.step, cycleKey, ex.repMin, realPeak);
    const setCount = getEffectiveSetCount(ex, cycleKey, readiness);

    const sets = Array.from({ length: setCount }, () => ({
      weight: effW,
      reps: ex.repMin,
      done: false
    }));

    return {
      exerciseId: ex.id,
      name: ex.name,
      variantKey: vKey,
      variantName: v.name,
      freeDbId: v.freeDbId,
      step: v.step || 2.5,
      repMin: ex.repMin,
      repMax: ex.repMax,
      restSec: ex.restSec,
      role: ex.role || 'accessory',
      isCardio: Boolean(ex.isCardio),
      unilateralArm: Boolean(ex.unilateralArm),
      warmupDone: [false, false, false],
      biomechNote: ex.biomechNote,
      primaryMuscles: ex.primaryMuscles,
      sets
    };
  });

  state.activeWorkout = {
    id: `wk-${Date.now()}`,
    sessionId: session.id,
    sessionName: session.name,
    date: toDateKey(),
    startedAt: Date.now(),
    cycle: cycleKey,
    readiness,
    activeIndex: 0,
    inSummary: false,
    rpe: 8,
    notes: '',
    exercises
  };

  runViewTransition(() => persistAndRender(true));
  window.scrollTo({ top: 0, behavior: 'instant' });
  showToast(`Séance ${session.id} lancée — bon entraînement !`);
}

function renderSeanceLive(el) {
  const wk = state.activeWorkout;
  const doneSets = countDoneSets(wk);
  const totalSets = countTotalSets(wk);
  const progressPct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
  const elapsedSec = Math.floor((Date.now() - wk.startedAt) / 1000);
  const viewMode = state.prefs.liveViewMode || 'focus';
  const mediaMode = state.prefs.mediaMode || 'oss-loop';
  const activeIdx = Math.min(wk.exercises.length - 1, Math.max(0, wk.activeIndex || 0));

  const animCls = liveAnimClass || '';
  liveAnimClass = '';

  const renderExerciseLiveBlock = (exLog, idx) => {
    const found = getExerciseById(exLog.exerciseId);
    const baseEx = found?.exercise;
    const primaryMuscle = exLog.primaryMuscles?.[0] || 'chest';
    const currentVariant = baseEx ? getEffectiveVariant(state, baseEx, exLog.variantKey) : { name: exLog.variantName, freeDbId: exLog.freeDbId };
    const tierValidated = !exLog.isCardio && isProgressionTierValidated(exLog.sets, exLog.repMax);
    const corrMsg = lastCorrNotice[exLog.exerciseId];
    const lastPerf = !exLog.isCardio ? getLastExercisePerformance(state.workouts, exLog.exerciseId, exLog.variantKey) : null;

    return `
      <article class="card ${viewMode === 'focus' ? animCls : ''}" id="live-ex-card-${idx}" data-live-ex-idx="${idx}">
        <div class="section-header" style="margin-bottom:8px;">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <h3 class="section-title" style="font-size:16px;">#${idx + 1} · ${esc(exLog.name)}</h3>
              ${tierValidated ? `<span class="badge badge-green">${svgIcon('trendingUp', 12)} PALIER VALIDÉ (+${exLog.step} kg)</span>` : ''}
            </div>
            <div class="section-sub">
              Exo ${idx + 1}/${wk.exercises.length} · Cycle <strong>${esc(CYCLES[wk.cycle]?.shortLabel || '')}</strong> · Variante <strong>${exLog.variantKey}</strong> : ${esc(exLog.variantName)}
            </div>
            ${lastPerf ? `
              <div style="margin-top:6px;">
                <span class="last-perf-pill">↺ Dernière perf (${formatDateFr(lastPerf.date).slice(0, 5)}) : ${lastPerf.weight} kg × ${lastPerf.reps} · e1RM ${formatNumberFr(lastPerf.best1RM, 1)} kg</span>
              </div>
            ` : ''}
          </div>
        </div>

        ${viewMode === 'focus' ? `
          <div class="live-media-hero" style="margin-bottom:10px;">
            ${renderExerciseMediaHTML(currentVariant, primaryMuscle, mediaMode)}
          </div>
        ` : ''}

        <!-- Switch A/B/C mobile-safe (zéro débordement 360px+) -->
        ${baseEx ? `
          <div class="live-variant-bar">
            ${['A', 'B', 'C'].map((k) => {
              const v = getEffectiveVariant(state, baseEx, k);
              return `
                <button type="button" class="live-var-btn ${exLog.variantKey === k ? 'active' : ''}" data-live-switch="${idx}:${k}">
                  <div class="live-var-head">
                    <span>${k}</span>
                    <span class="live-var-eq">${esc(v.equipment)}</span>
                  </div>
                  <div class="live-var-name">${esc(v.name)}</div>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        ${corrMsg ? `<div class="corr-banner" style="margin-bottom:10px;">${esc(corrMsg)}</div>` : ''}

        <div class="callout" style="margin-bottom:9px;">
          <span class="callout-icon">${svgIcon('compass', 14)}</span>
          <div>${esc(exLog.biomechNote)}</div>
        </div>

        ${exLog.unilateralArm ? `<div style="margin-bottom:9px;">${renderAsymmetryBannerHTML()}</div>` : ''}

        <!-- Réglage machine persistant pour la variante active -->
        <div class="machine-note-bar" style="margin-bottom:9px;">
          <span class="machine-note-ico" title="Réglage machine variante ${exLog.variantKey}">${svgIcon('wrench', 14)}</span>
          <input type="text" class="machine-note-input" maxlength="140"
            value="${esc(getMachineNote(state, exLog.exerciseId, exLog.variantKey))}"
            data-live-machine-note="${exLog.exerciseId}:${exLog.variantKey}"
            placeholder="Réglage machine var. ${exLog.variantKey} (siège, cran, poignée)…">
        </div>

        <!-- Gammes montantes calculées en direct sur les polyarticulaires (liées à S1) -->
        ${(!exLog.isCardio && (exLog.role === 'compound' || baseEx?.role === 'compound')) ? (() => {
          const s1W = Number(exLog.sets[0]?.weight) || 0;
          const ramp = computeWarmupRamp(s1W, exLog.step);
          const wDone = Array.isArray(exLog.warmupDone) ? exLog.warmupDone : [false, false, false];
          const doneCount = wDone.filter(Boolean).length;
          return `
            <details class="live-warmup-details" ${doneCount > 0 && doneCount < 3 ? 'open' : ''}>
              <summary>
                <span>${svgIcon('flame', 13)} Échauffement calculé (S1 : ${formatNumberFr(s1W, s1W % 1 ? 1 : 0)} kg)</span>
                <span class="badge ${doneCount === 3 ? 'badge-green' : ''}" id="live-wu-badge-${idx}">${doneCount}/3</span>
              </summary>
              <div class="live-warmup-pills" id="live-wu-pills-${idx}">
                ${ramp.map((st, wIdx) => `
                  <button type="button" class="warmup-pill-btn ${wDone[wIdx] ? 'done' : ''}" data-toggle-warmup="${idx}:${wIdx}">
                    <span>${st.pct} %</span>
                    <strong data-wu-load="${idx}:${wIdx}">${esc(st.label)}</strong>
                    <span>× ${st.reps}</span>
                  </button>
                `).join('')}
              </div>
            </details>
          `;
        })() : ''}

        <!-- Actions rapides : Copier S1, Modifier variante, + Série -->
        <div class="live-ex-actions" style="margin-bottom:9px;">
          ${exLog.sets.length > 1 ? `
            <button type="button" class="btn btn-secondary btn-sm" data-apply-s1="${idx}">
              ${svgIcon('repeat', 13)} Copier S1
            </button>
          ` : '<span></span>'}
          <div style="display:flex;gap:6px;align-items:center;">
            ${!exLog.isCardio ? `
              <button type="button" class="btn btn-ghost btn-sm" data-live-plates="${idx}" title="Calculer les disques et RIR pour cette charge">
                ${svgIcon('disc', 13)} Disques
              </button>
            ` : ''}
            ${baseEx ? `
              <button type="button" class="btn btn-ghost btn-sm" data-edit-variant="${exLog.exerciseId}:${exLog.variantKey}" title="Remplacer la variante ${exLog.variantKey}">
                ${svgIcon('edit', 13)} Variantes
              </button>
            ` : ''}
            <button type="button" class="btn btn-ghost btn-sm" data-add-set="${idx}">
              ${svgIcon('plus', 13)} Série
            </button>
          </div>
        </div>

        <!-- Liste des séries (bouton valider 44x44px aligné à droite) -->
        <div class="sets-list">
          ${exLog.sets.map((s, sIdx) => `
            <div class="set-row ${s.done ? 'is-done' : ''}">
              <div class="set-idx">
                <div>S${sIdx + 1}</div>
                ${!exLog.isCardio ? `<span class="set-rir-tag">RIR ${getSetTargetRir(wk.cycle, sIdx)}</span>` : ''}
              </div>
              <div class="set-controls">
                <div class="stepper-group">
                  <span class="stepper-label">${exLog.isCardio ? 'Pente %' : 'Charge (kg)'}</span>
                  <div class="stepper-box">
                    <button type="button" class="step-btn" data-step-weight="${idx}:${sIdx}:-1" aria-label="Diminuer charge">−</button>
                    <input type="number" step="0.5" min="0" class="step-input" value="${s.weight}" data-input-weight="${idx}:${sIdx}" inputmode="decimal">
                    <button type="button" class="step-btn" data-step-weight="${idx}:${sIdx}:1" aria-label="Augmenter charge">+</button>
                  </div>
                </div>
                <div class="stepper-group">
                  <span class="stepper-label">${exLog.isCardio ? 'Durée (min)' : 'Répétitions'}</span>
                  <div class="stepper-box">
                    <button type="button" class="step-btn" data-step-reps="${idx}:${sIdx}:-1" aria-label="Diminuer reps">−</button>
                    <input type="number" step="1" min="0" class="step-input" value="${s.reps}" data-input-reps="${idx}:${sIdx}" inputmode="numeric">
                    <button type="button" class="step-btn" data-step-reps="${idx}:${sIdx}:1" aria-label="Augmenter reps">+</button>
                  </div>
                </div>
              </div>
              <button type="button" class="set-check-btn ${s.done ? 'done' : ''}" data-toggle-set="${idx}:${sIdx}" aria-label="Valider série ${sIdx + 1}">${svgIcon('check', 20)}</button>
            </div>
          `).join('')}
        </div>
      </article>
    `;
  };

  el.innerHTML = `
    <!-- Barre de contrôle Live -->
    <div class="live-header-bar">
      <div class="live-header-top">
        <div>
          <div style="display:flex;align-items:center;gap:7px;">
            <span class="live-pulse"></span>
            <strong style="font-size:15px;">${esc(wk.sessionName)}</strong>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary);margin-top:2px;">
            <span id="live-header-stats">${doneSets} / ${totalSets} séries · ${computeWorkoutTonnage(wk).toLocaleString('fr-FR')} kg</span>
            ${'wakeLock' in navigator ? `<span class="wakelock-pill">${svgIcon('sun', 11)} Écran actif</span>` : ''}
          </div>
        </div>
        <div class="live-clock" id="live-session-clock">${formatDuration(elapsedSec)}</div>
      </div>

      <div class="live-progress-track">
        <div class="live-progress-fill" style="width:${progressPct}%"></div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div class="day-mode-toggle">
          <button type="button" class="day-mode-btn ${viewMode === 'focus' ? 'active' : ''}" data-live-mode="focus">Focus 1 exo</button>
          <button type="button" class="day-mode-btn ${viewMode === 'list' ? 'active' : ''}" data-live-mode="list">Liste complète</button>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-danger btn-sm" id="btn-cancel-live">Annuler</button>
          <button type="button" class="btn btn-success btn-sm" id="btn-finish-live">Terminer →</button>
        </div>
      </div>

      <!-- Stepper d'exercices -->
      <div class="live-stepper">
        ${wk.exercises.map((ex, i) => {
          const allDone = ex.sets.length > 0 && ex.sets.every((s) => s.done);
          const isAct = i === activeIdx;
          return `
            <button type="button" class="stepper-chip ${allDone ? 'done' : ''} ${isAct && viewMode === 'focus' ? 'active' : ''}" data-jump-ex="${i}">
              #${i + 1} ${allDone ? svgIcon('check', 12) : ''}
            </button>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Exercice(s) Live -->
    ${viewMode === 'focus'
      ? renderExerciseLiveBlock(wk.exercises[activeIdx], activeIdx)
      : wk.exercises.map((ex, i) => renderExerciseLiveBlock(ex, i)).join('')
    }

    <!-- Navigation Précédent / Suivant sticky en mode Focus -->
    ${viewMode === 'focus' ? `
      <div class="live-nav-footer">
        <button type="button" class="btn btn-secondary" id="btn-prev-ex" ${activeIdx === 0 ? 'disabled style="opacity:0.4"' : ''}>← Précédent</button>
        ${activeIdx < wk.exercises.length - 1
          ? `<button type="button" class="btn btn-primary" id="btn-next-ex">Exo suivant (${activeIdx + 2}/${wk.exercises.length}) →</button>`
          : '<button type="button" class="btn btn-success" id="btn-go-summary">Terminer & Bilan →</button>'
        }
      </div>
    ` : `
      <button type="button" class="btn btn-success btn-full" id="btn-go-summary">Terminer & voir le bilan →</button>
    `}
  `;

  hydrateMediaBoxes(el, mediaMode);

  // Bindings Live
  el.querySelectorAll('[data-live-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prefs.liveViewMode = btn.dataset.liveMode;
      persistAndRender(true);
    });
  });

  const goToLiveExercise = (nextIdx) => {
    if (nextIdx < 0 || nextIdx >= wk.exercises.length || nextIdx === wk.activeIndex) return;
    liveAnimClass = nextIdx > wk.activeIndex ? 'ex-slide-next' : 'ex-slide-prev';
    wk.activeIndex = nextIdx;
    state.prefs.liveViewMode = 'focus';
    persistAndRender(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  el.querySelectorAll('[data-jump-ex]').forEach((btn) => {
    btn.addEventListener('click', () => goToLiveExercise(Number(btn.dataset.jumpEx)));
  });

  el.querySelector('#btn-prev-ex')?.addEventListener('click', () => goToLiveExercise(wk.activeIndex - 1));
  el.querySelector('#btn-next-ex')?.addEventListener('click', () => goToLiveExercise(wk.activeIndex + 1));

  // Geste tactile swipe gauche/droite sur la carte exercice en mode Focus
  if (viewMode === 'focus') {
    const focusCard = el.querySelector(`#live-ex-card-${activeIdx}`);
    if (focusCard) {
      let sx = 0;
      let sy = 0;
      focusCard.addEventListener('touchstart', (e) => {
        if (e.target.closest('input, button')) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }, { passive: true });
      focusCard.addEventListener('touchend', (e) => {
        if (!sx) return;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        sx = 0;
        if (Math.abs(dx) > 68 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          if (dx < 0 && activeIdx < wk.exercises.length - 1) goToLiveExercise(activeIdx + 1);
          else if (dx > 0 && activeIdx > 0) goToLiveExercise(activeIdx - 1);
        }
      }, { passive: true });
    }
  }

  el.querySelector('#btn-cancel-live')?.addEventListener('click', () => {
    if (!confirm('Annuler la séance Live en cours ? Les séries cochées ne seront pas archivées.')) return;
    stopRestTimer();
    state.activeWorkout = null;
    persistAndRender(true);
    showToast('Séance annulée.');
  });

  const openSummary = () => {
    stopRestTimer();
    wk.inSummary = true;
    runViewTransition(() => persistAndRender(true));
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  el.querySelector('#btn-finish-live')?.addEventListener('click', openSummary);
  el.querySelector('#btn-go-summary')?.addEventListener('click', openSummary);

  // Switch A/B/C en Live avec corrélation auto des poids
  el.querySelectorAll('[data-live-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [exIdxStr, toKey] = btn.dataset.liveSwitch.split(':');
      const exLog = wk.exercises[Number(exIdxStr)];
      const found = getExerciseById(exLog.exerciseId);
      if (!found || exLog.variantKey === toKey) return;

      const fromKey = exLog.variantKey;
      const refCurWeight = Number(exLog.sets[0]?.weight) || getReferenceWeight(state, found.exercise, fromKey);
      const corr = getCorrelatedWeight(state, found.exercise, fromKey, toKey, refCurWeight);
      const targetVar = getEffectiveVariant(state, found.exercise, toKey);

      exLog.variantKey = toKey;
      exLog.variantName = targetVar.name;
      exLog.freeDbId = targetVar.freeDbId;
      exLog.step = targetVar.step || 2.5;
      state.selectedVariants[exLog.exerciseId] = toKey;

      // Applique le poids corrélé aux séries non encore validées
      exLog.sets.forEach((s) => {
        if (!s.done) s.weight = corr.weight;
      });
      if (!exLog.isCardio) {
        lastCorrNotice[exLog.exerciseId] = `⇄ Poids corrélé auto (${fromKey} → ${toKey}) : ${refCurWeight} kg → ${corr.weight} kg · Ratio ×${corr.ratio} (${corr.source})`;
      }
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-machine-note]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const [exId, vKey] = inp.dataset.machineNote.split(':');
      setMachineNote(state, exId, vKey, inp.value);
      StorageEngine.save(state);
      showToast(`Réglage mémorisé (${vKey}).`);
    });
  });

  el.querySelectorAll('[data-edit-variant]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [exId, vKey] = btn.dataset.editVariant.split(':');
      openVariantEditorModal(exId, vKey);
    });
  });

  // Appliquer S1 aux autres séries
  el.querySelectorAll('[data-apply-s1]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exLog = wk.exercises[Number(btn.dataset.applyS1)];
      if (!exLog || exLog.sets.length < 2) return;
      const s1 = exLog.sets[0];
      for (let i = 1; i < exLog.sets.length; i++) {
        exLog.sets[i].weight = s1.weight;
        exLog.sets[i].reps = s1.reps;
      }
      persistAndRender(true);
      showToast('Charge et reps de S1 appliquées aux séries suivantes.');
    });
  });

  // Ajouter une série
  el.querySelectorAll('[data-add-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exLog = wk.exercises[Number(btn.dataset.addSet)];
      const last = exLog.sets[exLog.sets.length - 1] || { weight: 0, reps: exLog.repMin };
      exLog.sets.push({ weight: last.weight, reps: last.reps, done: false });
      persistAndRender(true);
    });
  });

  // Mise à jour chirurgicale en place (0 flash, 0 saut de scroll) + appui maintenu
  const updateLiveHeaderStats = () => {
    const statEl = el.querySelector('#live-header-stats');
    if (statEl) {
      statEl.textContent = `${countDoneSets(wk)} / ${countTotalSets(wk)} séries · ${computeWorkoutTonnage(wk).toLocaleString('fr-FR')} kg`;
    }
  };

  const syncLiveWarmupForEx = (eIdx) => {
    const exLog = wk.exercises[eIdx];
    if (!exLog) return;
    const ramp = computeWarmupRamp(Number(exLog.sets[0]?.weight) || 0, exLog.step);
    ramp.forEach((st, wIdx) => {
      const node = el.querySelector(`[data-wu-load="${eIdx}:${wIdx}"]`);
      if (node) node.textContent = st.label;
    });
  };

  // Réglage machine persistant éditable en Live (0 flash)
  el.querySelectorAll('[data-live-machine-note]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const [exId, vKey] = inp.dataset.liveMachineNote.split(':');
      setMachineNote(state, exId, vKey, inp.value);
      StorageEngine.save(state);
      showToast(`Réglage mémorisé (${vKey}).`);
    });
  });

  // Cases à cocher d'échauffement en Live (0 flash, hors tonnage)
  el.querySelectorAll('[data-toggle-warmup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [eIdx, wIdx] = btn.dataset.toggleWarmup.split(':').map(Number);
      const exLog = wk.exercises[eIdx];
      if (!exLog) return;
      if (!Array.isArray(exLog.warmupDone)) exLog.warmupDone = [false, false, false];
      exLog.warmupDone[wIdx] = !exLog.warmupDone[wIdx];
      btn.classList.toggle('done', exLog.warmupDone[wIdx]);
      const badge = el.querySelector(`#live-wu-badge-${eIdx}`);
      const cnt = exLog.warmupDone.filter(Boolean).length;
      if (badge) {
        badge.textContent = `${cnt}/3`;
        badge.classList.toggle('badge-green', cnt === 3);
      }
      StorageEngine.save(state);
    });
  });

  const bumpInputVisual = (inp) => {
    if (!inp) return;
    inp.classList.remove('is-bumped');
    void inp.offsetWidth;
    inp.classList.add('is-bumped');
  };

  const bindPressHold = (btn, actionFn) => {
    let holdTimeout = null;
    let holdInterval = null;
    let held = false;

    const stopHold = () => {
      if (holdTimeout) { clearTimeout(holdTimeout); holdTimeout = null; }
      if (holdInterval) { clearInterval(holdInterval); holdInterval = null; }
    };

    btn.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      held = false;
      stopHold();
      holdTimeout = setTimeout(() => {
        held = true;
        holdInterval = setInterval(actionFn, 110);
      }, 380);
    });
    btn.addEventListener('pointerup', stopHold);
    btn.addEventListener('pointerleave', stopHold);
    btn.addEventListener('pointercancel', stopHold);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (!held) actionFn();
      held = false;
    });
  };

  el.querySelectorAll('[data-step-weight]').forEach((btn) => {
    const [eIdx, sIdx, dir] = btn.dataset.stepWeight.split(':').map(Number);
    bindPressHold(btn, () => {
      const exLog = wk.exercises[eIdx];
      const step = exLog.step || 2.5;
      const cur = Number(exLog.sets[sIdx].weight) || 0;
      const next = Math.max(0, Math.round((cur + dir * step) * 100) / 100);
      exLog.sets[sIdx].weight = next;
      const inp = el.querySelector(`[data-input-weight="${eIdx}:${sIdx}"]`);
      if (inp) { inp.value = next; bumpInputVisual(inp); }
      StorageEngine.save(state);
      updateLiveHeaderStats();
      if (sIdx === 0) syncLiveWarmupForEx(eIdx);
    });
  });

  el.querySelectorAll('[data-step-reps]').forEach((btn) => {
    const [eIdx, sIdx, dir] = btn.dataset.stepReps.split(':').map(Number);
    bindPressHold(btn, () => {
      const exLog = wk.exercises[eIdx];
      const cur = Number(exLog.sets[sIdx].reps) || 0;
      const next = Math.max(0, cur + dir);
      exLog.sets[sIdx].reps = next;
      const inp = el.querySelector(`[data-input-reps="${eIdx}:${sIdx}"]`);
      if (inp) { inp.value = next; bumpInputVisual(inp); }
      StorageEngine.save(state);
      updateLiveHeaderStats();
    });
  });

  el.querySelectorAll('[data-input-weight]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const [eIdx, sIdx] = inp.dataset.inputWeight.split(':').map(Number);
      wk.exercises[eIdx].sets[sIdx].weight = Math.max(0, parseFloat(inp.value) || 0);
      StorageEngine.save(state);
      updateLiveHeaderStats();
      if (sIdx === 0) syncLiveWarmupForEx(eIdx);
    });
  });

  el.querySelectorAll('[data-input-reps]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const [eIdx, sIdx] = inp.dataset.inputReps.split(':').map(Number);
      wk.exercises[eIdx].sets[sIdx].reps = Math.max(0, parseInt(inp.value, 10) || 0);
      StorageEngine.save(state);
      updateLiveHeaderStats();
    });
  });

  // Raccourci Disques & RIR pré-rempli avec la charge active de l'exercice
  el.querySelectorAll('[data-live-plates]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exLog = wk.exercises[Number(btn.dataset.livePlates)];
      const curSet = exLog?.sets.find((s) => !s.done) || exLog?.sets[0];
      openPlateCalculatorModal({
        weight: curSet?.weight || 80,
        reps: curSet?.reps || exLog?.repMin || 8,
        rir: getSetTargetRir(wk.cycle, 0)
      });
    });
  });

  // Bouton validation série valider (44x44px) -> met à jour fatigue + lance chrono repos immersif
  el.querySelectorAll('[data-toggle-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [eIdx, sIdx] = btn.dataset.toggleSet.split(':').map(Number);
      const exLog = wk.exercises[eIdx];
      const setObj = exLog.sets[sIdx];
      setObj.done = !setObj.done;
      StorageEngine.save(state);

      if (setObj.done) {
        if (navigator.vibrate) navigator.vibrate(35);
        const allExDone = exLog.sets.every((s) => s.done);
        const nextEx = wk.exercises[eIdx + 1];
        let nextLabel = '';
        let onDone = null;

        if (!allExDone) {
          const nextS = exLog.sets.findIndex((s) => !s.done);
          nextLabel = `Série ${nextS + 1} · ${exLog.variantName} (${exLog.sets[nextS].weight} kg × ${exLog.sets[nextS].reps})`;
        } else if (nextEx) {
          nextLabel = `Exercice suivant : #${eIdx + 2} ${nextEx.name} (${nextEx.variantName})`;
          onDone = () => {
            if (state.activeWorkout) {
              liveAnimClass = 'ex-slide-next';
              state.activeWorkout.activeIndex = eIdx + 1;
              persistAndRender(true);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          };
        } else {
          nextLabel = 'Dernière série terminée ! Prêt pour le bilan de séance.';
        }

        persistAndRender(true);
        if (!exLog.isCardio) {
          startRestTimer(exLog.restSec || 90, nextLabel, onDone);
        } else if (onDone) {
          onDone();
        }
      } else {
        persistAndRender(true);
      }
    });
  });
}

// ----------------------------------------------------------------------------
// Chronomètre de repos immersif (anneau SVG + Web Audio + vibration + auto-next)
// ----------------------------------------------------------------------------
function startRestTimer(seconds, nextLabel, onDone) {
  stopRestTimer(true);
  restState = {
    total: Math.max(10, Number(seconds) || 90),
    remaining: Math.max(10, Number(seconds) || 90),
    nextLabel: nextLabel || 'Série suivante',
    minimized: false,
    onDone: onDone || null
  };
  mountRestOverlay();
  updateRestVisuals();

  restInterval = setInterval(() => {
    if (!restState) return;
    restState.remaining -= 1;
    if (restState.remaining <= 0) {
      const cb = restState.onDone;
      stopRestTimer();
      playBeep(920, 170, 3);
      if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
      showToast('Repos terminé — c’est parti !');
      if (cb) cb();
      return;
    }
    updateRestVisuals();
  }, 1000);
}

function stopRestTimer(immediate = false) {
  if (restInterval) {
    clearInterval(restInterval);
    restInterval = null;
  }
  restState = null;
  const mini = document.getElementById('rest-mini-banner');
  if (mini) mini.hidden = true;

  const ov = document.getElementById('rest-overlay');
  if (!ov || ov.hidden) return;
  if (immediate) {
    ov.classList.remove('is-entering', 'is-closing');
    ov.hidden = true;
    ov.innerHTML = '';
    return;
  }
  ov.classList.remove('is-entering');
  ov.classList.add('is-closing');
  setTimeout(() => {
    if (!restState) {
      ov.classList.remove('is-closing');
      ov.hidden = true;
      ov.innerHTML = '';
    }
  }, 185);
}

function setRestMinimized(minimized) {
  if (!restState) return;
  restState.minimized = minimized;
  const ov = document.getElementById('rest-overlay');
  const mini = document.getElementById('rest-mini-banner');
  if (minimized) {
    if (ov) {
      ov.classList.remove('is-entering');
      ov.classList.add('is-closing');
      setTimeout(() => {
        if (restState?.minimized) {
          ov.hidden = true;
          ov.classList.remove('is-closing');
        }
      }, 180);
    }
    if (mini) mini.hidden = false;
  } else {
    if (mini) mini.hidden = true;
    if (ov) {
      ov.hidden = false;
      ov.classList.remove('is-closing');
      ov.classList.add('is-entering');
    }
  }
  updateRestVisuals();
}

function mountRestOverlay() {
  const ov = document.getElementById('rest-overlay');
  if (!ov || !restState) return;
  const r = 82;
  const c = 2 * Math.PI * r;
  ov.hidden = false;
  ov.classList.remove('is-closing');
  ov.classList.add('is-entering');

  ov.innerHTML = `
    <div class="rest-card">
      <div class="rest-minimize-row">
        <span class="badge badge-amber">Récupération inter-séries</span>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-rest-minimize" title="Réduire le chrono">
          ${svgIcon('minimize', 14)} Réduire
        </button>
      </div>
      <div class="rest-ring-wrap">
        <svg class="rest-ring-svg" viewBox="0 0 190 190">
          <circle cx="95" cy="95" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="10"/>
          <circle id="rest-ring-progress" class="rest-ring-progress" cx="95" cy="95" r="${r}" fill="none" stroke="#F59E0B" stroke-width="10"
            stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="0" stroke-linecap="round"/>
        </svg>
        <div class="rest-time-big" id="rest-time-big">${formatDuration(restState.remaining)}</div>
      </div>
      <div class="rest-next-box">
        <div class="rest-next-label">À suivre</div>
        <div style="margin-top:3px;font-weight:600;color:var(--text-primary);">${esc(restState.nextLabel)}</div>
      </div>
      <div class="rest-controls">
        <button type="button" class="btn btn-secondary" id="btn-rest-minus">−15s</button>
        <button type="button" class="btn btn-secondary" id="btn-rest-plus">+30s</button>
        <button type="button" class="btn btn-primary" id="btn-rest-skip">Passer</button>
      </div>
    </div>
  `;

  ov.querySelector('#btn-rest-minimize')?.addEventListener('click', () => setRestMinimized(true));
  ov.querySelector('#btn-rest-minus')?.addEventListener('click', () => {
    if (!restState) return;
    restState.remaining = Math.max(1, restState.remaining - 15);
    updateRestVisuals();
  });
  ov.querySelector('#btn-rest-plus')?.addEventListener('click', () => {
    if (!restState) return;
    restState.remaining += 30;
    restState.total = Math.max(restState.total, restState.remaining);
    updateRestVisuals();
  });
  ov.querySelector('#btn-rest-skip')?.addEventListener('click', () => {
    const cb = restState?.onDone;
    stopRestTimer();
    if (cb) cb();
  });
}

function updateRestVisuals() {
  if (!restState) return;
  const r = 82;
  const c = 2 * Math.PI * r;
  const ratio = Math.max(0, Math.min(1, restState.remaining / restState.total));
  const offset = c * (1 - ratio);

  const ring = document.getElementById('rest-ring-progress');
  if (ring) {
    ring.setAttribute('stroke-dashoffset', offset.toFixed(1));
    ring.setAttribute('stroke', restState.remaining <= 10 ? '#22C55E' : '#F59E0B');
  }
  const timeEl = document.getElementById('rest-time-big');
  if (timeEl) timeEl.textContent = formatDuration(restState.remaining);

  const miniTxt = document.getElementById('rest-mini-text');
  if (miniTxt) miniTxt.textContent = `Repos · ${formatDuration(restState.remaining)}`;
}

// ----------------------------------------------------------------------------
// Bilan de fin de séance (Durée, Tonnage, PR PR, RPE, Note -> Archivage + Jour ON)
// ----------------------------------------------------------------------------
function formatSignedDelta(val, unit = '', dec = 0) {
  if (val === null || val === undefined) return '';
  const sign = val > 0 ? '+' : '';
  const cls = val > 0 ? 'delta-pos' : val < 0 ? 'delta-neg' : 'delta-flat';
  const numStr = dec > 0 ? formatNumberFr(val, dec) : Math.round(val).toLocaleString('fr-FR');
  return `<span class="${cls}">${sign}${numStr}${unit}</span>`;
}

function renderComparisonCardHTML(comp, sessionId) {
  const title = comp.hasPrev
    ? `Comparatif vs ${esc(sessionId)} du ${formatDateFr(comp.prevDate)}`
    : 'Bilan exercice par exercice';
  const sub = comp.hasPrev
    ? `Tonnage : ${formatSignedDelta(comp.tonnageDeltaKg, ' kg')} (${comp.tonnageDeltaPct > 0 ? '+' : ''}${formatNumberFr(comp.tonnageDeltaPct || 0, 1)} %) · Séries : ${formatSignedDelta(comp.setsDelta)}`
    : 'Première occurrence enregistrée — servira de référence comparative la prochaine fois.';

  return `
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">${svgIcon('trendingUp', 15)} ${title}</h3>
          <div class="section-sub">${sub}</div>
        </div>
      </div>
      <div class="history-list">
        ${comp.exercises.map((item) => {
          const bestTxt = item.curStats.bestSet
            ? (item.isCardio
                ? `${item.curStats.bestSet.reps} min · Pente ${item.curStats.bestSet.weight}`
                : `${item.curStats.bestSet.weight} kg × ${item.curStats.bestSet.reps} (e1RM ${formatNumberFr(item.curStats.best1RM, 1)} kg)`)
            : 'Aucune série cochée';
          const deltaParts = [];
          if (item.tonDelta !== null) deltaParts.push(`Vol. ${formatSignedDelta(item.tonDelta, ' kg')}`);
          if (item.rmDelta !== null && item.rmDelta !== 0) deltaParts.push(`1RM ${formatSignedDelta(item.rmDelta, ' kg', 1)}`);

          return `
            <div class="comp-row">
              <div class="comp-main">
                <div class="comp-title">${esc(item.name)} <span style="color:var(--text-muted);font-weight:500;">· ${esc(item.variantKey)}</span></div>
                <div class="comp-meta">
                  ${bestTxt}${deltaParts.length ? ` · ${deltaParts.join(' · ')}` : ''}
                </div>
              </div>
              <span class="${item.badgeClass}">${esc(item.statusLabel)}</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function openWorkoutDetailModal(workout) {
  const prior = state.workouts.filter((w) => (w.completedAt || 0) < (workout.completedAt || 0));
  const comp = computeWorkoutComparison(prior, workout);

  openModal(`${workout.sessionName || workout.sessionId} · ${formatDateFr(workout.date)}`, `
    <div class="visbody-stats-grid">
      <div class="stat-tile">
        <div class="stat-tile-label">Durée</div>
        <div class="stat-tile-val">${formatDuration(workout.durationSec)}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Séries</div>
        <div class="stat-tile-val">${comp.curDoneSets}</div>
        ${comp.setsDelta !== null ? `<div class="stat-tile-delta">${formatSignedDelta(comp.setsDelta)} vs préc.</div>` : ''}
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Tonnage</div>
        <div class="stat-tile-val">${comp.curTonnage.toLocaleString('fr-FR')} kg</div>
        ${comp.tonnageDeltaKg !== null ? `<div class="stat-tile-delta">${formatSignedDelta(comp.tonnageDeltaKg, ' kg')}</div>` : ''}
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">RPE · Cycle</div>
        <div class="stat-tile-val">RPE ${workout.rpe || '—'}</div>
        <div class="stat-tile-delta">${esc(CYCLES[workout.cycle]?.shortLabel || '')}</div>
      </div>
    </div>

    ${renderComparisonCardHTML(comp, workout.sessionId)}

    ${workout.notes ? `
      <div class="callout">
        <span class="callout-icon">${svgIcon('text', 14)}</span>
        <div><strong>Note :</strong> ${esc(workout.notes)}</div>
      </div>
    ` : ''}
  `);
}

function renderSeanceSummary(el) {
  const wk = state.activeWorkout;
  const durationSec = Math.max(60, Math.floor((Date.now() - wk.startedAt) / 1000));
  const doneSets = countDoneSets(wk);
  const tonnageKg = computeWorkoutTonnage(wk);
  const newPRs = detectNewPRs(state.workouts, wk);
  const comp = computeWorkoutComparison(state.workouts, wk);

  el.innerHTML = `
    <div class="card hero-card">
      <span class="badge badge-green">Séance terminée</span>
      <h2 class="hero-title" style="margin-top:6px;">${esc(wk.sessionName)}</h2>
      <p class="hero-desc">L’archivage mettra à jour la fatigue 96h, vos PR, les paliers et basculera Nutrition en <strong>Jour ON</strong>.</p>

      <div class="visbody-stats-grid" style="margin-top:14px;">
        <div class="stat-tile">
          <div class="stat-tile-label">Durée</div>
          <div class="stat-tile-val">${formatDuration(durationSec)}</div>
          <div class="stat-tile-delta">${esc(CYCLES[wk.cycle]?.shortLabel || '')}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Séries validées</div>
          <div class="stat-tile-val">${doneSets}</div>
          <div class="stat-tile-delta">${comp.setsDelta !== null ? `${formatSignedDelta(comp.setsDelta)} vs ${formatDateFr(comp.prevDate).slice(0, 5)}` : 'Première séance'}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Tonnage total</div>
          <div class="stat-tile-val">${tonnageKg.toLocaleString('fr-FR')} kg</div>
          <div class="stat-tile-delta">${comp.tonnageDeltaKg !== null ? `${formatSignedDelta(comp.tonnageDeltaKg, ' kg')} (${comp.tonnageDeltaPct > 0 ? '+' : ''}${formatNumberFr(comp.tonnageDeltaPct || 0, 1)} %)` : 'Base initiale'}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-label">Nouveaux PR</div>
          <div class="stat-tile-val" style="color:var(--amber);">${newPRs.length}</div>
          <div class="stat-tile-delta">Formule Epley</div>
        </div>
      </div>
    </div>

    ${renderComparisonCardHTML(comp, wk.sessionId)}

    ${newPRs.length > 0 ? `
      <div class="card">
        <div class="section-header"><h3 class="section-title">${svgIcon('trophy', 16)} Nouveaux Records (1RM Epley)</h3></div>
        <div class="history-list">
          ${newPRs.map((pr) => `
            <div class="food-item-row">
              <div class="food-item-main">
                <div class="food-item-name">${esc(pr.name)} · ${esc(pr.variantName)}</div>
                <div class="food-item-macros">Série : ${pr.weight} kg × ${pr.reps} → <strong>1RM estimé ${formatNumberFr(pr.new1RM, 1)} kg</strong> ${pr.prev1RM > 0 ? `(ancien : ${formatNumberFr(pr.prev1RM, 1)} kg)` : '(premier repère)'}</div>
              </div>
              <span class="badge badge-amber">${svgIcon('trophy', 12)} PR</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Ressenti global (RPE 1–10) & Note</h3>
          <div class="section-sub">Le RPE pondère directement le modèle de fatigue 96h.</div>
        </div>
        <span class="badge badge-amber" id="rpe-badge-val">RPE ${wk.rpe || 8}</span>
      </div>

      <input type="range" id="summary-rpe" min="1" max="10" step="1" value="${wk.rpe || 8}" style="padding:0;accent-color:var(--amber);margin-bottom:12px;">

      <label class="field-label" for="summary-notes">Note technique / articulaire (optionnel)</label>
      <textarea id="summary-notes" rows="3" placeholder="Ex : épaule droite nickel, bon ressenti sur le Leg Curl pré-fatigue…">${esc(wk.notes || '')}</textarea>

      <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-secondary" id="btn-back-live">← Retour Live</button>
        <button type="button" class="btn btn-success" id="btn-archive-workout">${svgIcon('check', 15)} Archiver la séance</button>
      </div>
    </div>
  `;

  el.querySelector('#summary-rpe')?.addEventListener('input', (e) => {
    wk.rpe = Number(e.target.value);
    const b = el.querySelector('#rpe-badge-val');
    if (b) b.textContent = `RPE ${wk.rpe}`;
  });
  el.querySelector('#summary-notes')?.addEventListener('input', (e) => {
    wk.notes = e.target.value;
  });
  el.querySelector('#btn-back-live')?.addEventListener('click', () => {
    wk.inSummary = false;
    runViewTransition(() => persistAndRender(true));
  });
  el.querySelector('#btn-archive-workout')?.addEventListener('click', () => {
    const completed = {
      ...wk,
      completedAt: Date.now(),
      durationSec,
      doneSets,
      tonnageKg,
      newPRsCount: newPRs.length
    };
    delete completed.inSummary;
    delete completed.activeIndex;

    state.workouts.push(completed);
    learnRatiosFromWorkout(state, completed);

    if (!state.nutritionDays[completed.date]) {
      state.nutritionDays[completed.date] = { items: [], waterMl: 0, modeOverride: null };
    }
    if (state.nutritionDays[completed.date].modeOverride === 'OFF') {
      state.nutritionDays[completed.date].modeOverride = null;
    }

    state.activeWorkout = null;
    StorageEngine.save(state);
    showToast(`Séance ${completed.sessionId} archivée ! Nutrition basculée en Jour ON.`);
    switchTab('accueil');
  });
}

// ============================================================================
// ONGLET 3 · NUTRITION LIBRE (0 repas pré-rempli, CIQUAL + OFF + Scan)
// ============================================================================
function renderNutrition() {
  const el = document.getElementById('tab-nutrition');
  if (!el) return;

  const dateKey = state.prefs.nutritionDate || toDateKey();
  const { latest } = getLatestVisbodyPair(state);
  const trainingDay = isTrainingDate(state, dateKey);
  const targets = computeNutritionTargets(latest, trainingDay);
  const dayData = getDayNutrition(state, dateKey);
  const totals = computeDayTotals(dayData);
  const favs = state.nutritionFavorites || [];

  const pct = (val, max) => Math.min(100, max > 0 ? Math.round((val / max) * 100) : 0);
  const waterPct = pct(totals.waterMl, targets.waterMl);

  const isFav = (name) => favs.some((f) => f.name.toLowerCase() === name.toLowerCase());

  el.innerHTML = `
    <!-- Sélecteur Date & Bascule ON / OFF -->
    <div class="card">
      <div class="date-switcher">
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="icon-btn" id="btn-nutri-prev" aria-label="Jour précédent">‹</button>
          <div>
            <div style="font-weight:800;font-size:15px;">${formatDateFr(dateKey)}${dateKey === toDateKey() ? ' · Aujourd’hui' : ''}</div>
            <div style="font-size:11px;color:var(--text-muted);">Calibré sur Visbody du ${formatDateFr(latest.date)}</div>
          </div>
          <button type="button" class="icon-btn" id="btn-nutri-next" aria-label="Jour suivant">›</button>
        </div>

        <div class="day-mode-toggle" title="Bascule manuelle Jour ON / Jour OFF">
          <button type="button" class="day-mode-btn ${trainingDay ? 'active' : ''}" data-day-mode="ON">Jour ON</button>
          <button type="button" class="day-mode-btn ${!trainingDay ? 'active' : ''}" data-day-mode="OFF">Jour OFF</button>
        </div>
      </div>

      <!-- Barres Macros -->
      <div class="macro-bars">
        <div>
          <div class="macro-row-head">
            <span><strong>Calories</strong></span>
            <span><strong>${totals.kcal}</strong> / ${targets.kcal} kcal (${Math.max(0, targets.kcal - totals.kcal)} rest.)</span>
          </div>
          <div class="macro-track"><div class="macro-fill" style="width:${pct(totals.kcal, targets.kcal)}%;background:var(--amber)"></div></div>
        </div>

        <div class="form-grid-2" style="grid-template-columns:repeat(3,1fr);">
          <div>
            <div class="macro-row-head"><span>Protéines</span><span>${Math.round(totals.p)}/${targets.proteinG}g</span></div>
            <div class="macro-track"><div class="macro-fill" style="width:${pct(totals.p, targets.proteinG)}%;background:var(--green)"></div></div>
          </div>
          <div>
            <div class="macro-row-head"><span>Glucides</span><span>${Math.round(totals.c)}/${targets.carbsG}g</span></div>
            <div class="macro-track"><div class="macro-fill" style="width:${pct(totals.c, targets.carbsG)}%;background:var(--blue)"></div></div>
          </div>
          <div>
            <div class="macro-row-head"><span>Lipides</span><span>${Math.round(totals.f)}/${targets.fatG}g</span></div>
            <div class="macro-track"><div class="macro-fill" style="width:${pct(totals.f, targets.fatG)}%;background:#F97316"></div></div>
          </div>
        </div>
      </div>

      <!-- Hydratation rapide -->
      <div style="margin-top:13px;padding-top:11px;border-top:1px solid var(--border);">
        <div class="water-row">
          <div style="font-size:13px;">
            ${svgIcon('droplet', 15)} <strong>Hydratation :</strong> <span class="tabular">${formatNumberFr(totals.waterMl / 1000, 2)} / ${formatNumberFr(targets.waterMl / 1000, 1)} L</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-secondary btn-sm" data-water="-250">−250 ml</button>
            <button type="button" class="btn btn-secondary btn-sm" data-water="250">+250 ml</button>
            <button type="button" class="btn btn-primary btn-sm" data-water="500">+500 ml</button>
          </div>
        </div>
        <div class="macro-track" style="margin-top:7px;"><div class="macro-fill" style="width:${waterPct}%;background:var(--blue)"></div></div>
      </div>
    </div>

    <!-- 3 Modes de saisie ultra-rapide + Mes Favoris -->
    <div class="card">
      <div class="nutri-input-tabs">
        <button type="button" class="nutri-tab-btn ${nutriSubTab === 'text' ? 'active' : ''}" data-ntab="text">${svgIcon('text', 15)}<span>Texte</span></button>
        <button type="button" class="nutri-tab-btn ${nutriSubTab === 'off' ? 'active' : ''}" data-ntab="off">${svgIcon('barcode', 15)}<span>Scan</span></button>
        <button type="button" class="nutri-tab-btn ${nutriSubTab === 'ciqual' ? 'active' : ''}" data-ntab="ciqual">${svgIcon('scale', 15)}<span>CIQUAL</span></button>
        <button type="button" class="nutri-tab-btn ${nutriSubTab === 'favs' ? 'active' : ''}" data-ntab="favs">${svgIcon('star', 15)}<span>Favoris (${favs.length})</span></button>
      </div>

      <div id="nutri-panel-body"></div>
    </div>

    <!-- Journal du jour (vierge par défaut) -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Journal du ${formatDateFr(dateKey)}</h3>
          <div class="section-sub">${dayData.items.length} entrée(s) enregistrée(s)</div>
        </div>
        ${dayData.items.length > 0 ? '<button type="button" class="btn btn-ghost btn-sm" id="btn-clear-day-food">Vider le jour</button>' : ''}
      </div>

      ${dayData.items.length === 0
        ? '<div class="empty-state">Journal vierge pour cette journée. Utilisez le parseur texte CIQUAL, le scan code-barres Open Food Facts ou la saisie au gramme ci-dessus.</div>'
        : `<div class="history-list">
            ${dayData.items.map((item) => `
              <div class="food-item-row">
                <div class="food-item-main">
                  <div class="food-item-name">${esc(item.name)} <span style="color:var(--text-muted);font-weight:500;">(${item.grams} g)</span></div>
                  <div class="food-item-macros">${item.kcal} kcal · P ${item.p}g · G ${item.c}g · L ${item.f}g</div>
                </div>
                <div class="food-item-actions">
                  <button type="button" class="icon-btn ${isFav(item.name) ? 'fav-active' : ''}" data-toggle-fav="${esc(item.id)}" title="Ajouter / retirer des favoris">${svgIcon(isFav(item.name) ? 'starFill' : 'star', 15)}</button>
                  <button type="button" class="icon-btn" data-del-food="${esc(item.id)}" title="Supprimer">${svgIcon('x', 15)}</button>
                </div>
              </div>
            `).join('')}
          </div>`
      }
    </div>

    <!-- Graphique Adhérence 7 jours -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Adhérence calories & protéines (7 jours)</h3>
          <div class="section-sub">Comparaison au réel vs cibles dynamiques ON/OFF</div>
        </div>
      </div>
      <div class="chart-box" id="chart-adherence-wrap">
        <canvas id="chart-adherence"></canvas>
      </div>
    </div>
  `;

  renderNutritionSubPanel(el.querySelector('#nutri-panel-body'), dateKey);
  renderAdherenceChart();

  // Bindings Nutrition
  const shiftDate = (delta) => {
    const d = new Date(`${dateKey}T12:00:00`);
    d.setDate(d.getDate() + delta);
    state.prefs.nutritionDate = toDateKey(d);
    persistAndRender(true);
  };
  el.querySelector('#btn-nutri-prev')?.addEventListener('click', () => shiftDate(-1));
  el.querySelector('#btn-nutri-next')?.addEventListener('click', () => shiftDate(1));

  el.querySelectorAll('[data-day-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ensureNutritionDay(dateKey);
      state.nutritionDays[dateKey].modeOverride = btn.dataset.dayMode;
      persistAndRender(true);
      showToast(`Mode basculé en Jour ${btn.dataset.dayMode}.`);
    });
  });

  el.querySelectorAll('[data-water]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ensureNutritionDay(dateKey);
      const cur = Number(state.nutritionDays[dateKey].waterMl) || 0;
      state.nutritionDays[dateKey].waterMl = Math.max(0, cur + Number(btn.dataset.water));
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-ntab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (nutriSubTab === 'off' && btn.dataset.ntab !== 'off') stopBarcodeScanner();
      nutriSubTab = btn.dataset.ntab;
      renderNutrition();
    });
  });

  el.querySelector('#btn-clear-day-food')?.addEventListener('click', () => {
    if (!confirm('Vider toutes les entrées alimentaires de cette journée ?')) return;
    ensureNutritionDay(dateKey);
    state.nutritionDays[dateKey].items = [];
    persistAndRender(true);
  });

  el.querySelectorAll('[data-del-food]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ensureNutritionDay(dateKey);
      state.nutritionDays[dateKey].items = state.nutritionDays[dateKey].items.filter((i) => i.id !== btn.dataset.delFood);
      persistAndRender(true);
    });
  });

  el.querySelectorAll('[data-toggle-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = dayData.items.find((i) => i.id === btn.dataset.toggleFav);
      if (!item) return;
      toggleFavoriteItem(item);
      persistAndRender(true);
    });
  });
}

function ensureNutritionDay(dateKey) {
  if (!state.nutritionDays[dateKey]) {
    state.nutritionDays[dateKey] = { items: [], waterMl: 0, modeOverride: null };
  }
}

function addFoodItemsToDate(dateKey, items) {
  ensureNutritionDay(dateKey);
  for (const it of items) {
    state.nutritionDays[dateKey].items.push({
      id: `fd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: it.name,
      grams: Math.round(Number(it.grams) || 100),
      kcal: Math.round(Number(it.kcal) || 0),
      p: Math.round((Number(it.p) || 0) * 10) / 10,
      c: Math.round((Number(it.c) || 0) * 10) / 10,
      f: Math.round((Number(it.f) || 0) * 10) / 10,
      source: it.source || 'Libre'
    });
  }
  persistAndRender(true);
}

function toggleFavoriteItem(item) {
  const idx = state.nutritionFavorites.findIndex((f) => f.name.toLowerCase() === item.name.toLowerCase());
  if (idx >= 0) {
    state.nutritionFavorites.splice(idx, 1);
    showToast('Retiré de Mes Favoris.');
  } else {
    state.nutritionFavorites.push({
      id: `fav-${Date.now()}`,
      name: item.name,
      grams: item.grams,
      kcal: item.kcal,
      p: item.p,
      c: item.c,
      f: item.f
    });
    showToast('Ajouté à Mes Favoris.');
  }
}

function renderNutritionSubPanel(container, dateKey) {
  if (!container) return;

  if (nutriSubTab === 'text') {
    container.innerHTML = `
      <label class="field-label" for="ciqual-text-input">Saisie rapide texte (parseur déterministe 60 aliments CIQUAL hors-ligne)</label>
      <textarea id="ciqual-text-input" rows="2" placeholder="Ex : 200g poulet, 150g riz basmati, 1 cas huile olive, 2 oeufs"></textarea>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:9px;flex-wrap:wrap;">
        <span style="font-size:11.5px;color:var(--text-muted);">Unités reconnues : g, kg, ml, cl, cas, cac, tranche, scoop, pot, unité</span>
        <button type="button" class="btn btn-primary btn-sm" id="btn-parse-ciqual">Analyser & vérifier →</button>
      </div>
    `;
    container.querySelector('#btn-parse-ciqual')?.addEventListener('click', () => {
      const val = container.querySelector('#ciqual-text-input')?.value || '';
      const res = parseFrenchFoodText(val);
      if (res.parsed.length === 0) {
        showToast('Aucun aliment CIQUAL reconnu. Essayez « 200g poulet, 150g riz basmati ».');
        return;
      }
      openCiqualReviewModal(res, dateKey);
    });
    return;
  }

  if (nutriSubTab === 'off') {
    container.innerHTML = `
      <div id="qr-scanner-region" class="scanner-box" hidden></div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-start-scan">${svgIcon('camera', 14)} Ouvrir caméra (Code-barres)</button>
        <button type="button" class="btn btn-danger btn-sm" id="btn-stop-scan" hidden>${svgIcon('stop', 13)} Arrêter caméra</button>
      </div>
      <div style="display:flex;gap:7px;margin-bottom:10px;">
        <input type="text" id="off-query-input" placeholder="Nom produit ou code-barres EAN (Open Food Facts)…">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-off-search">Chercher</button>
      </div>
      ${offLoading ? '<div class="empty-state">Recherche sur Open Food Facts…</div>' : ''}
      ${offError ? `<div class="callout callout-red" style="margin-bottom:8px;"><span class="callout-icon">${svgIcon('alert', 14)}</span><div>${esc(offError)}</div></div>` : ''}
      <div class="history-list" id="off-results-list">
        ${offResults.map((p, idx) => `
          <div class="food-item-row" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <div class="food-item-main">
                <div class="food-item-name">${esc(p.name)}</div>
                <div class="food-item-macros">Pour 100 g : ${p.kcal} kcal · P ${p.p}g · G ${p.c}g · L ${p.f}g</div>
              </div>
            </div>
            <div style="display:flex;gap:7px;align-items:center;">
              <input type="number" min="1" step="5" value="${p.servingSize || 100}" data-off-grams="${idx}" style="max-width:95px;padding:7px 9px;" inputmode="numeric">
              <span style="font-size:12px;color:var(--text-muted);">g</span>
              <button type="button" class="btn btn-primary btn-sm" style="margin-left:auto;" data-add-off="${idx}">+ Ajouter</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    const scannerBox = container.querySelector('#qr-scanner-region');
    const startBtn = container.querySelector('#btn-start-scan');
    const stopBtn = container.querySelector('#btn-stop-scan');

    startBtn?.addEventListener('click', async () => {
      scannerBox.hidden = false;
      stopBtn.hidden = false;
      startBtn.hidden = true;
      try {
        await startBarcodeScanner('qr-scanner-region', async (code) => {
          scannerBox.hidden = true;
          stopBtn.hidden = true;
          startBtn.hidden = false;
          showToast(`Code scanné : ${code}`);
          await runOffLookup(code);
        });
      } catch (err) {
        scannerBox.hidden = true;
        stopBtn.hidden = true;
        startBtn.hidden = false;
        showToast(err.message || 'Caméra indisponible.');
      }
    });

    stopBtn?.addEventListener('click', async () => {
      await stopBarcodeScanner();
      scannerBox.hidden = true;
      stopBtn.hidden = true;
      startBtn.hidden = false;
    });

    const runOffLookup = async (raw) => {
      const q = String(raw || '').trim();
      if (!q) return;
      offLoading = true;
      offError = '';
      renderNutrition();
      try {
        if (/^\d{8,14}$/.test(q)) {
          const prod = await fetchOpenFoodFactsBarcode(q);
          offResults = [prod];
        } else {
          offResults = await searchOpenFoodFacts(q);
          if (offResults.length === 0) offError = 'Aucun produit trouvé sur Open Food Facts.';
        }
      } catch (err) {
        offError = err.message || 'Erreur réseau Open Food Facts.';
        offResults = [];
      } finally {
        offLoading = false;
        renderNutrition();
      }
    };

    container.querySelector('#btn-off-search')?.addEventListener('click', () => {
      runOffLookup(container.querySelector('#off-query-input')?.value);
    });
    container.querySelector('#off-query-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runOffLookup(e.target.value);
    });

    container.querySelectorAll('[data-add-off]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.addOff);
        const prod = offResults[idx];
        const grams = Number(container.querySelector(`[data-off-grams="${idx}"]`)?.value) || 100;
        const scaled = scaleFoodMacros(prod, grams);
        addFoodItemsToDate(dateKey, [{ name: prod.name, ...scaled, source: 'OFF' }]);
        showToast(`${prod.name} (${scaled.grams} g) ajouté.`);
      });
    });
    return;
  }

  if (nutriSubTab === 'ciqual') {
    container.innerHTML = `
      <div class="card-elevated" style="margin-bottom:10px;">
        <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">Compositeur CIQUAL au gramme (60 aliments français)</div>
        <input type="text" id="ciqual-search" placeholder="Filtrer : poulet, skyr, riz, oeuf, avocat…" style="margin-bottom:8px;">
        <div style="display:grid;grid-template-columns:1fr 90px;gap:8px;margin-bottom:8px;">
          <select id="ciqual-select">
            ${CIQUAL_FOODS.map((f) => `<option value="${f.id}">${esc(f.name)} (${f.kcal} kcal / 100g)</option>`).join('')}
          </select>
          <input type="number" id="ciqual-grams" value="150" min="1" step="5" inputmode="numeric">
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span id="ciqual-live-preview" style="font-size:12px;color:var(--amber);font-weight:700;"></span>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-ciqual">+ Ajouter</button>
        </div>
      </div>

      <div class="card-elevated">
        <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">Saisie libre (4P + 4G + 9L calculé automatiquement)</div>
        <input type="text" id="free-name" placeholder="Nom de l’aliment ou plat" style="margin-bottom:8px;">
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px;">
          <div><label class="field-label">Poids (g)</label><input type="number" id="free-g" value="100" min="1"></div>
          <div><label class="field-label">Prot (g)</label><input type="number" id="free-p" value="0" min="0" step="0.5"></div>
          <div><label class="field-label">Gluc (g)</label><input type="number" id="free-c" value="0" min="0" step="0.5"></div>
          <div><label class="field-label">Lip (g)</label><input type="number" id="free-f" value="0" min="0" step="0.5"></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span id="free-kcal-preview" style="font-size:12.5px;font-weight:700;color:var(--green);">Total : 0 kcal</span>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-add-free">+ Ajouter saisie libre</button>
        </div>
      </div>
    `;

    const sel = container.querySelector('#ciqual-select');
    const gramsInp = container.querySelector('#ciqual-grams');
    const preview = container.querySelector('#ciqual-live-preview');

    const updateCiqualPreview = () => {
      const food = CIQUAL_FOODS.find((f) => f.id === sel.value) || CIQUAL_FOODS[0];
      const sc = scaleFoodMacros(food, Number(gramsInp.value) || 0);
      preview.textContent = `${sc.kcal} kcal · P ${sc.p}g · G ${sc.c}g · L ${sc.f}g`;
    };
    updateCiqualPreview();

    container.querySelector('#ciqual-search')?.addEventListener('input', (e) => {
      const matches = searchCiqualFoods(e.target.value);
      sel.innerHTML = matches.map((f) => `<option value="${f.id}">${esc(f.name)} (${f.kcal} kcal / 100g)</option>`).join('');
      updateCiqualPreview();
    });
    sel?.addEventListener('change', updateCiqualPreview);
    gramsInp?.addEventListener('input', updateCiqualPreview);

    container.querySelector('#btn-add-ciqual')?.addEventListener('click', () => {
      const food = CIQUAL_FOODS.find((f) => f.id === sel.value);
      if (!food) return;
      const sc = scaleFoodMacros(food, Number(gramsInp.value) || 100);
      addFoodItemsToDate(dateKey, [{ name: food.name, ...sc, source: 'CIQUAL' }]);
      showToast(`${food.name} (${sc.grams} g) ajouté.`);
    });

    const updateFreePreview = () => {
      const k = computeKcalFromMacros(
        container.querySelector('#free-p')?.value,
        container.querySelector('#free-c')?.value,
        container.querySelector('#free-f')?.value
      );
      const out = container.querySelector('#free-kcal-preview');
      if (out) out.textContent = `Total auto : ${k} kcal`;
    };
    ['#free-p', '#free-c', '#free-f'].forEach((id) => {
      container.querySelector(id)?.addEventListener('input', updateFreePreview);
    });
    container.querySelector('#btn-add-free')?.addEventListener('click', () => {
      const name = (container.querySelector('#free-name')?.value || '').trim();
      if (!name) { showToast('Saisissez un nom d’aliment.'); return; }
      const p = parseFloat(container.querySelector('#free-p').value) || 0;
      const c = parseFloat(container.querySelector('#free-c').value) || 0;
      const f = parseFloat(container.querySelector('#free-f').value) || 0;
      const g = parseFloat(container.querySelector('#free-g').value) || 100;
      const kcal = computeKcalFromMacros(p, c, f);
      addFoodItemsToDate(dateKey, [{ name, grams: g, kcal, p, c, f, source: 'Libre' }]);
      showToast(`${name} ajouté (${kcal} kcal).`);
    });
    return;
  }

  // Onglet Mes Favoris (vide par défaut)
  const favs = state.nutritionFavorites || [];
  if (favs.length === 0) {
    container.innerHTML = '<div class="empty-state">Aucun favori enregistré. Appuyez sur l’étoile à côté d’un aliment du journal pour le sauvegarder ici en 1 tap.</div>';
    return;
  }
  container.innerHTML = `
    <div class="history-list">
      ${favs.map((fav) => `
        <div class="food-item-row">
          <div class="food-item-main">
            <div class="food-item-name">${esc(fav.name)} (${fav.grams} g)</div>
            <div class="food-item-macros">${fav.kcal} kcal · P ${fav.p}g · G ${fav.c}g · L ${fav.f}g</div>
          </div>
          <div class="food-item-actions">
            <button type="button" class="btn btn-primary btn-sm" data-add-fav="${esc(fav.id)}">+ Ajouter</button>
            <button type="button" class="icon-btn" data-remove-fav="${esc(fav.id)}" title="Retirer">${svgIcon('x', 14)}</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  container.querySelectorAll('[data-add-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fav = favs.find((f) => f.id === btn.dataset.addFav);
      if (!fav) return;
      addFoodItemsToDate(dateKey, [{ ...fav, source: 'Favori' }]);
      showToast(`${fav.name} ajouté au journal.`);
    });
  });
  container.querySelectorAll('[data-remove-fav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.nutritionFavorites = state.nutritionFavorites.filter((f) => f.id !== btn.dataset.removeFav);
      persistAndRender(true);
    });
  });
}

function openCiqualReviewModal(parseRes, dateKey) {
  const items = parseRes.parsed.map((x) => ({ ...x }));

  const renderModal = () => {
    openModal('Vérification CIQUAL (éditable)', `
      ${parseRes.unmatched.length > 0 ? `
        <div class="callout callout-amber">
          <span class="callout-icon">${svgIcon('alert', 14)}</span>
          <div>Non reconnus (ignorés) : <strong>${esc(parseRes.unmatched.join(', '))}</strong></div>
        </div>
      ` : ''}
      <div class="history-list" id="ciqual-review-list">
        ${items.map((it, idx) => `
          <div class="card-elevated" style="display:flex;flex-direction:column;gap:7px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong style="font-size:13.5px;">${esc(it.name)}</strong>
              <button type="button" class="icon-btn" data-rev-del="${idx}">${svgIcon('x', 14)}</button>
            </div>
            <div style="display:grid;grid-template-columns:95px 1fr;gap:8px;align-items:center;">
              <div>
                <label class="field-label">Grammes</label>
                <input type="number" min="1" step="5" value="${it.grams}" data-rev-g="${idx}" inputmode="numeric">
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary);font-variant-numeric:tabular-nums;" id="rev-m-${idx}">
                <strong style="color:var(--amber);">${it.kcal} kcal</strong> · P ${it.p}g · G ${it.c}g · L ${it.f}g
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <button type="button" class="btn btn-primary btn-full" id="btn-confirm-ciqual-batch">
        ${svgIcon('check', 15)} Ajouter ${items.length} aliment(s) au journal
      </button>
    `);

    const root = document.getElementById('modal-root');
    root.querySelectorAll('[data-rev-g]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.revG);
        const sc = scaleFoodMacros(items[idx].per100g, Number(inp.value) || 0);
        Object.assign(items[idx], sc);
        const mEl = root.querySelector(`#rev-m-${idx}`);
        if (mEl) mEl.innerHTML = `<strong style="color:var(--amber);">${sc.kcal} kcal</strong> · P ${sc.p}g · G ${sc.c}g · L ${sc.f}g`;
      });
    });
    root.querySelectorAll('[data-rev-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        items.splice(Number(btn.dataset.revDel), 1);
        if (items.length === 0) closeModal();
        else renderModal();
      });
    });
    root.querySelector('#btn-confirm-ciqual-batch')?.addEventListener('click', () => {
      addFoodItemsToDate(dateKey, items);
      closeModal();
      showToast(`${items.length} aliment(s) CIQUAL ajoutés.`);
    });
  };

  renderModal();
}

// ============================================================================
// ONGLET 4 · VISBODY 100 % RÉEL, OCR LOCAL TESSERACT.JS & OUTILS
// ============================================================================
function renderVisbody() {
  const el = document.getElementById('tab-visbody');
  if (!el) return;

  const { latest, prev, sorted } = getLatestVisbodyPair(state);
  const clinical = computeVisbodyMetrics(latest, prev, state.profile);
  const targetsOn = computeNutritionTargets(latest, true);
  const targetsOff = computeNutritionTargets(latest, false);
  const deltaStr = (cur, old, dec = 1, unit = '') => {
    if (!old && old !== 0) return 'Mesure initiale';
    const d = Number(cur) - Number(old);
    const sign = d > 0 ? '+' : '';
    return `${sign}${formatNumberFr(d, dec)}${unit} vs ${formatDateFr(prev.date)}`;
  };

  // Liste des exercices pour le sélecteur 1RM
  const allExercises = WORKOUT_PROGRAM.flatMap((s) => s.exercises.filter((e) => !e.isCardio));

  el.innerHTML = `
    <!-- Actions OCR Local & Saisie Manuelle -->
    <div class="card">
      <div class="section-header" style="margin-bottom:10px;">
        <div>
          <h2 class="section-title" style="font-size:17px;">Suivi Visbody 3D · 100 % mesures réelles</h2>
          <div class="section-sub">${sorted.length} bilan(s) réel(s) · zéro projection théorique · recalibrage auto des macros</div>
        </div>
      </div>

      <div class="grid-2-mobile-stack">
        <label class="btn btn-primary" for="visbody-ocr-file" style="cursor:pointer;">
          ${svgIcon('camera', 16)} Scanner photo Visbody (OCR)
        </label>
        <input type="file" id="visbody-ocr-file" accept="image/*" hidden>
        <button type="button" class="btn btn-secondary" id="btn-visbody-manual">${svgIcon('plus', 15)} Saisie manuelle</button>
      </div>
      <div id="ocr-progress-box" hidden style="margin-top:10px;">
        <div style="font-size:12px;color:var(--amber);font-weight:700;margin-bottom:5px;" id="ocr-progress-label">Préparation OCR…</div>
        <div class="macro-track"><div class="macro-fill" id="ocr-progress-bar" style="width:0%;background:var(--amber)"></div></div>
      </div>
    </div>

    <!-- Alerte Bruit Hydrique Automatique -->
    ${clinical.waterNoiseAlert ? `
      <div class="callout callout-red">
        <span class="callout-icon">${svgIcon('droplet', 14)}</span>
        <div>
          <strong>Alerte Bruit Hydrique / Digestif détectée :</strong> ${esc(clinical.waterNoiseReason)}.
          Une hausse rapide du poids total avec ECW élevé traduit une rétention extracellulaire, pas une prise de masse grasse réelle.
        </div>
      </div>
    ` : ''}

    <!-- Encart Clinique Anti-IMC (FFMI & Poids cible réaliste) -->
    <div class="card hero-card">
      <div class="section-header" style="margin-bottom:8px;">
        <div>
          <span class="badge badge-amber">Analyse clinique anti-IMC · 190 cm</span>
          <h3 class="section-title" style="margin-top:5px;">FFMI normalisé : ${formatNumberFr(clinical.ffmiNormalized, 1)} (brut ${formatNumberFr(clinical.ffmiRaw, 1)})</h3>
        </div>
      </div>
      <p style="margin:0 0 10px;font-size:13px;color:var(--text-secondary);">
        À <strong>${formatNumberFr(latest.ffm, 1)} kg de masse hors graisse (FFM)</strong>, un IMC standard « normal » de 25 (${formatNumberFr(clinical.bmi25Weight, 1)} kg) est <strong>physiologiquement absurde</strong>.
        Votre poids cible athlétique réaliste à <strong>12–15 % MG</strong> se situe entre <strong>${formatNumberFr(clinical.targetFfm12, 1)} et ${formatNumberFr(clinical.targetFfm15, 1)} kg</strong> (base FFM) ou <strong>${formatNumberFr(clinical.targetLean12, 1)}–${formatNumberFr(clinical.targetLean15, 1)} kg</strong> (base Lean Mass).
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        <span class="badge badge-green">Cible ON : ${targetsOn.kcal} kcal · ${targetsOn.proteinG}g P</span>
        <span class="badge">Cible OFF : ${targetsOff.kcal} kcal · ${targetsOff.proteinG}g P</span>
      </div>
    </div>

    <!-- Tuiles métriques dernier bilan -->
    <div class="visbody-stats-grid">
      <div class="stat-tile">
        <div class="stat-tile-label">Poids réel (${formatDateFr(latest.date)})</div>
        <div class="stat-tile-val">${formatNumberFr(latest.weight, 1)} kg</div>
        <div class="stat-tile-delta">${deltaStr(latest.weight, prev?.weight, 1, ' kg')}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Muscle squelettique (SMM)</div>
        <div class="stat-tile-val" style="color:var(--green);">${formatNumberFr(latest.smm, 1)} kg</div>
        <div class="stat-tile-delta">${deltaStr(latest.smm, prev?.smm, 1, ' kg')}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">Masse grasse</div>
        <div class="stat-tile-val">${formatNumberFr(latest.fatMass, 1)} kg (${formatNumberFr(latest.bfp, 1)} %)</div>
        <div class="stat-tile-delta">${deltaStr(latest.bfp, prev?.bfp, 1, ' %')}</div>
      </div>
      <div class="stat-tile">
        <div class="stat-tile-label">ECW / TBW & Viscérale</div>
        <div class="stat-tile-val" style="color:${clinical.waterNoiseAlert ? 'var(--red)' : 'var(--text-primary)'};">${formatNumberFr(latest.ecwRatio, 3)}</div>
        <div class="stat-tile-delta">Viscérale : ${formatNumberFr(latest.visceralFat, 1)} · BMR ${Math.round(latest.bmr)} kcal</div>
      </div>
    </div>

    <!-- Comparateur Segmentaire Gauche vs Droite -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Symétrie segmentaire (Lean Mass)</h3>
          <div class="section-sub">Dernier bilan du ${formatDateFr(latest.date)}</div>
        </div>
        <span class="badge ${Math.abs(clinical.armDeltaG) >= 200 ? 'badge-amber' : 'badge-green'}">Écart bras : ${clinical.armDeltaG} g</span>
      </div>
      <div class="seg-compare">
        <div class="seg-card">
          <strong style="font-size:13px;">Bras (G vs D)</strong>
          <div class="seg-bars">
            <div class="seg-bar-row">
              <div class="seg-bar-top"><span>Gauche</span><strong>${formatNumberFr(latest.leftArm, 2)} kg</strong></div>
              <div class="macro-track"><div class="macro-fill" style="width:${Math.min(100, (latest.leftArm / Math.max(latest.leftArm, latest.rightArm)) * 100)}%;background:var(--amber)"></div></div>
            </div>
            <div class="seg-bar-row">
              <div class="seg-bar-top"><span>Droit · Cible</span><strong>${formatNumberFr(latest.rightArm, 2)} kg</strong></div>
              <div class="macro-track"><div class="macro-fill" style="width:${Math.min(100, (latest.rightArm / Math.max(latest.leftArm, latest.rightArm)) * 100)}%;background:var(--blue)"></div></div>
            </div>
          </div>
          <div style="font-size:11px;color:var(--amber);margin-top:8px;">
            Bras G +${formatNumberFr(clinical.armDeltaPct, 1)} % · toujours débuter par le Bras Droit.
          </div>
        </div>

        <div class="seg-card">
          <strong style="font-size:13px;">Jambes (G vs D)</strong>
          <div class="seg-bars">
            <div class="seg-bar-row">
              <div class="seg-bar-top"><span>Gauche</span><strong>${formatNumberFr(latest.leftLeg, 2)} kg</strong></div>
              <div class="macro-track"><div class="macro-fill" style="width:${Math.min(100, (latest.leftLeg / Math.max(latest.leftLeg, latest.rightLeg)) * 100)}%;background:var(--green)"></div></div>
            </div>
            <div class="seg-bar-row">
              <div class="seg-bar-top"><span>Droite</span><strong>${formatNumberFr(latest.rightLeg, 2)} kg</strong></div>
              <div class="macro-track"><div class="macro-fill" style="width:${Math.min(100, (latest.rightLeg / Math.max(latest.leftLeg, latest.rightLeg)) * 100)}%;background:var(--green)"></div></div>
            </div>
          </div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:8px;">
            Écart : ${clinical.legDeltaG > 0 ? '+' : ''}${clinical.legDeltaG} g (${formatNumberFr(Math.abs(clinical.legDeltaPct), 1)} %) · équilibré.
          </div>
        </div>
      </div>
    </div>

    <!-- 4 Graphiques analytiques (Chart.js 4 + repli SVG natif hors-ligne) -->
    <div class="charts-desktop-grid">
      <div class="card">
        <div class="section-header"><h3 class="section-title">1. Poids / SMM / Masse grasse (réel)</h3></div>
        <div class="chart-box" id="chart-comp-wrap"><canvas id="chart-comp"></canvas></div>
      </div>

      <div class="card">
        <div class="section-header"><h3 class="section-title">2. Graisse viscérale & Ratio ECW/TBW</h3></div>
        <div class="chart-box" id="chart-visc-wrap"><canvas id="chart-visc"></canvas></div>
      </div>

      <div class="card">
        <div class="section-header">
          <h3 class="section-title">3. Tonnage & 1RM Epley</h3>
        </div>
        <select id="select-1rm-ex" style="margin-bottom:10px;font-size:13px;padding:8px 10px;">
          ${allExercises.map((e) => `<option value="${e.id}" ${e.id === selected1rmExerciseId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
        </select>
        <div class="chart-box" id="chart-perf-wrap"><canvas id="chart-perf"></canvas></div>
      </div>

      <div class="card">
        <div class="section-header"><h3 class="section-title">4. Volume 7j vs MEV / MAV / MRV</h3></div>
        <div class="chart-box chart-box-tall" id="chart-vol-wrap"><canvas id="chart-vol"></canvas></div>
      </div>
    </div>

    <!-- Historique des bilans Visbody -->
    <div class="card">
      <div class="section-header"><h3 class="section-title">Historique des bilans Visbody</h3></div>
      <div class="history-list">
        ${[...sorted].reverse().map((s) => `
          <div class="history-item">
            <div class="history-info">
              <div class="history-title">${formatDateFr(s.date)} ${s.time ? `(${s.time})` : ''} · Score ${s.score ?? '—'}</div>
              <div class="history-meta">
                ${formatNumberFr(s.weight, 1)} kg · FFM ${formatNumberFr(s.ffm, 1)} · SMM ${formatNumberFr(s.smm, 1)} · MG ${formatNumberFr(s.bfp, 1)} % · ECW/TBW ${formatNumberFr(s.ecwRatio, 3)}
              </div>
            </div>
            ${sorted.length > 1 ? `<button type="button" class="btn btn-danger btn-sm" data-del-scan="${esc(s.id)}">Suppr.</button>` : ''}
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Outils & Sauvegarde (Disques, Export/Import JSON, Export CSV Excel) -->
    <div class="card">
      <div class="section-header">
        <div>
          <h3 class="section-title">Outils & Sauvegarde locale</h3>
          <div class="section-sub">Stockage IndexedDB + miroir localStorage · export complet sans serveur</div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-vis-plates">${svgIcon('disc', 14)} Disques &amp; RIR</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-csv">${svgIcon('table', 14)} Export CSV</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">${svgIcon('download', 14)} Export JSON</button>
        <label class="btn btn-secondary btn-sm" for="import-json-file" style="cursor:pointer;">${svgIcon('upload', 14)} Import JSON</label>
        <input type="file" id="import-json-file" accept=".json,application/json" hidden>
      </div>
    </div>
  `;

  renderVisbodyCharts(sorted);

  // Bindings Visbody
  el.querySelector('#visbody-ocr-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const pBox = el.querySelector('#ocr-progress-box');
    const pLbl = el.querySelector('#ocr-progress-label');
    const pBar = el.querySelector('#ocr-progress-bar');
    if (pBox) pBox.hidden = false;

    try {
      const { rawText, extracted } = await runVisbodyOcr(file, (pct, msg) => {
        if (pLbl) pLbl.textContent = msg;
        if (pBar) pBar.style.width = `${pct}%`;
      });
      if (pBox) pBox.hidden = true;
      openVisbodyEditModal(extracted, rawText);
    } catch (err) {
      if (pBox) pBox.hidden = true;
      showToast(err.message || 'Erreur OCR — utilisez la saisie manuelle.');
      openVisbodyEditModal({}, '');
    } finally {
      e.target.value = '';
    }
  });

  el.querySelector('#btn-visbody-manual')?.addEventListener('click', () => {
    openVisbodyEditModal({}, '');
  });

  el.querySelector('#select-1rm-ex')?.addEventListener('change', (e) => {
    selected1rmExerciseId = e.target.value;
    renderPerfChart();
  });

  el.querySelectorAll('[data-del-scan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.visbodyScans.length <= 1) return;
      if (!confirm('Supprimer ce bilan Visbody ? Les cibles nutritionnelles seront recalibrées sur le bilan précédent.')) return;
      state.visbodyScans = state.visbodyScans.filter((s) => s.id !== btn.dataset.delScan);
      persistAndRender(true);
      showToast('Bilan supprimé et macros recalibrées.');
    });
  });

  el.querySelector('#btn-vis-plates')?.addEventListener('click', openPlateCalculatorModal);
  el.querySelector('#btn-export-json')?.addEventListener('click', () => {
    downloadFile(`kinetiks-pro-backup-${toDateKey()}.json`, buildExportJSON(state), 'application/json');
    showToast('Sauvegarde JSON téléchargée.');
  });
  el.querySelector('#btn-export-csv')?.addEventListener('click', () => {
    downloadFile(`kinetiks-pro-export-${toDateKey()}.csv`, buildExportCSV(state), 'text/csv;charset=utf-8');
    showToast('Export CSV Excel (UTF-8 BOM, ;) téléchargé.');
  });
  el.querySelector('#import-json-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      state = parseImportJSON(txt);
      persistAndRender(false);
      showToast('Import JSON réussi — toutes les données sont restaurées.');
    } catch (err) {
      showToast(err.message || 'Fichier JSON invalide.');
    } finally {
      e.target.value = '';
    }
  });
}

// ============================================================================
// GRAPHIQUES (Chart.js 4 MIT + Repli SVG natif hors-ligne)
// ============================================================================
function destroyChart(id) {
  if (chartInstances[id]) {
    chartInstances[id].destroy();
    delete chartInstances[id];
  }
}

function destroyInactiveCharts(activeTab) {
  if (activeTab !== 'nutrition') destroyChart('adherence');
  if (activeTab !== 'visbody') {
    ['comp', 'visc', 'perf', 'vol'].forEach(destroyChart);
  }
}

function renderSvgBarFallback(wrapEl, labels, values, color = '#F59E0B', unit = '') {
  if (!wrapEl) return;
  const max = Math.max(1, ...values);
  const w = 360;
  const h = 180;
  const barW = Math.max(12, Math.floor((w - 30) / Math.max(1, labels.length)) - 8);
  wrapEl.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:190px;display:block;">
      ${values.map((v, i) => {
        const bh = Math.round((v / max) * 125);
        const x = 18 + i * ((w - 28) / Math.max(1, labels.length));
        const y = 148 - bh;
        return `
          <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="4" fill="${color}" opacity="0.88"/>
          <text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" fill="#9BA7BD" font-size="9.5">${v}${unit}</text>
          <text x="${x + barW / 2}" y="166" text-anchor="middle" fill="#66738A" font-size="9">${esc(labels[i])}</text>
        `;
      }).join('')}
    </svg>
  `;
}

function renderAdherenceChart() {
  const days = computeAdherence7d(state, state.prefs.nutritionDate || toDateKey());
  const wrap = document.getElementById('chart-adherence-wrap');
  const canvas = document.getElementById('chart-adherence');
  destroyChart('adherence');

  if (!window.Chart || !canvas) {
    renderSvgBarFallback(wrap, days.map((d) => d.label), days.map((d) => d.kcalPct), '#F59E0B', '%');
    return;
  }

  chartInstances.adherence = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels: days.map((d) => `${d.label} (${d.mode})`),
      datasets: [
        { label: 'Calories (% cible)', data: days.map((d) => d.kcalPct), backgroundColor: 'rgba(245,158,11,0.78)', borderRadius: 6 },
        { label: 'Protéines (% cible)', data: days.map((d) => d.proteinPct), backgroundColor: 'rgba(34,197,94,0.78)', borderRadius: 6 }
      ]
    },
    options: {
      ...baseChartOptions('%'),
      scales: {
        x: { ticks: { color: '#9BA7BD', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { beginAtZero: true, suggestedMax: 100, ticks: { color: '#9BA7BD', callback: (v) => `${v}%` }, grid: { color: 'rgba(255,255,255,0.05)' } }
      }
    }
  });
}

function renderVisbodyCharts(sortedScans) {
  const labels = sortedScans.map((s) => formatDateFr(s.date));

  // 1. Poids / SMM / Masse grasse
  destroyChart('comp');
  const cComp = document.getElementById('chart-comp');
  if (window.Chart && cComp) {
    chartInstances.comp = new window.Chart(cComp, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Poids (kg)', data: sortedScans.map((s) => s.weight), borderColor: '#F3F6FC', backgroundColor: '#F3F6FC', tension: 0.25, pointRadius: 5 },
          { label: 'SMM Muscle (kg)', data: sortedScans.map((s) => s.smm), borderColor: '#22C55E', backgroundColor: '#22C55E', tension: 0.25, pointRadius: 5 },
          { label: 'Masse grasse (kg)', data: sortedScans.map((s) => s.fatMass), borderColor: '#F59E0B', backgroundColor: '#F59E0B', tension: 0.25, pointRadius: 5 }
        ]
      },
      options: baseChartOptions(' kg')
    });
  } else {
    renderSvgBarFallback(document.getElementById('chart-comp-wrap'), labels, sortedScans.map((s) => s.weight), '#F59E0B', 'kg');
  }

  // 2. Graisse viscérale & ECW/TBW
  destroyChart('visc');
  const cVisc = document.getElementById('chart-visc');
  if (window.Chart && cVisc) {
    chartInstances.visc = new window.Chart(cVisc, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Graisse viscérale',
            data: sortedScans.map((s) => s.visceralFat),
            backgroundColor: 'rgba(245,158,11,0.75)',
            borderRadius: 6,
            yAxisID: 'y'
          },
          {
            type: 'line',
            label: 'ECW/TBW (seuil 0,371)',
            data: sortedScans.map((s) => s.ecwRatio),
            borderColor: '#EF4444',
            backgroundColor: '#EF4444',
            yAxisID: 'y1',
            pointRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#9BA7BD', boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#9BA7BD', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#9BA7BD' }, grid: { color: 'rgba(255,255,255,0.05)' }, suggestedMin: 10 },
          y1: { position: 'right', ticks: { color: '#FCA5A5' }, grid: { drawOnChartArea: false }, min: 0.35, max: 0.39 }
        }
      }
    });
  } else {
    renderSvgBarFallback(document.getElementById('chart-visc-wrap'), labels, sortedScans.map((s) => s.visceralFat), '#EF4444');
  }

  // 3. Tonnage & 1RM
  renderPerfChart();

  // 4. Volume 7j vs MEV / MAV / MRV
  destroyChart('vol');
  const volData = computeWeeklyVolumeByMuscle(state.workouts);
  const cVol = document.getElementById('chart-vol');
  if (window.Chart && cVol) {
    chartInstances.vol = new window.Chart(cVol, {
      type: 'bar',
      data: {
        labels: volData.map((v) => v.label),
        datasets: [
          { label: 'Séries 7j', data: volData.map((v) => v.sets), backgroundColor: '#F59E0B', borderRadius: 4, barPercentage: 0.72 },
          { label: 'MEV (min)', data: volData.map((v) => v.mev), backgroundColor: 'rgba(34,197,94,0.28)', borderColor: '#22C55E', borderWidth: 1, borderRadius: 3, barPercentage: 0.72 },
          { label: 'MAV (cible)', data: volData.map((v) => v.mav), backgroundColor: 'rgba(56,189,248,0.22)', borderColor: '#38BDF8', borderWidth: 1, borderRadius: 3, barPercentage: 0.72 }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#9BA7BD', boxWidth: 11, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#9BA7BD', callback: (v) => `${v} s.` }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#E2E8F0', font: { size: 11 } }, grid: { display: false } }
        }
      }
    });
  } else {
    renderSvgBarFallback(document.getElementById('chart-vol-wrap'), volData.map((v) => v.label.slice(0, 4)), volData.map((v) => v.sets), '#F59E0B');
  }
}

function renderPerfChart() {
  destroyChart('perf');
  const wrap = document.getElementById('chart-perf-wrap');
  const sortedWk = [...state.workouts].sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));
  const rmHist = getExercise1RMHistory(state.workouts, selected1rmExerciseId);

  if (sortedWk.length === 0 && rmHist.length === 0) {
    if (wrap) wrap.innerHTML = '<div class="empty-state">Archivez vos premières séances pour afficher les courbes réelles de tonnage et 1RM Epley.</div>';
    return;
  }

  if (wrap && !wrap.querySelector('canvas')) {
    wrap.innerHTML = '<canvas id="chart-perf"></canvas>';
  }
  const cPerf = document.getElementById('chart-perf');

  if (!window.Chart || !cPerf) {
    renderSvgBarFallback(
      wrap,
      sortedWk.map((w) => formatDateFr(w.date).slice(0, 5)),
      sortedWk.map((w) => Math.round((w.tonnageKg || 0) / 100) / 10),
      '#38BDF8',
      't'
    );
    return;
  }

  const dates = Array.from(new Set([...sortedWk.map((w) => w.date), ...rmHist.map((r) => r.date)])).sort();
  const tonnageByDate = dates.map((d) => {
    const match = sortedWk.filter((w) => w.date === d);
    return Math.round(match.reduce((a, w) => a + (w.tonnageKg || 0), 0) / 100) / 10;
  });
  const rmByDate = dates.map((d) => {
    const found = rmHist.find((r) => r.date === d);
    return found ? found.value : null;
  });

  chartInstances.perf = new window.Chart(cPerf, {
    type: 'bar',
    data: {
      labels: dates.map((d) => formatDateFr(d).slice(0, 5)),
      datasets: [
        { label: 'Tonnage (tonnes)', data: tonnageByDate, backgroundColor: 'rgba(56,189,248,0.55)', borderRadius: 5, yAxisID: 'y' },
        { type: 'line', label: '1RM Epley (kg)', data: rmByDate, borderColor: '#F59E0B', backgroundColor: '#F59E0B', spanGaps: true, pointRadius: 4, yAxisID: 'y1' }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#9BA7BD', boxWidth: 12, font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: '#9BA7BD' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { ticks: { color: '#38BDF8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y1: { position: 'right', ticks: { color: '#F59E0B' }, grid: { drawOnChartArea: false } }
      }
    }
  });
}

function baseChartOptions(unit = '') {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#9BA7BD', boxWidth: 12, font: { size: 11 } } }
    },
    scales: {
      x: { ticks: { color: '#9BA7BD', font: { size: 11 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
      y: { ticks: { color: '#9BA7BD', callback: (v) => `${v}${unit}` }, grid: { color: 'rgba(255,255,255,0.05)' } }
    }
  };
}

// ============================================================================
// MODALES RÉUTILISABLES (Disques & 1RM, Éditeur Variante edition, Visbody OCR/Manuel)
// ============================================================================
function openModal(title, bodyHTML) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.hidden = false;
  root.innerHTML = `
    <div class="modal-sheet">
      <div class="modal-header">
        <h3 class="modal-title">${esc(title)}</h3>
        <button type="button" class="modal-close" id="btn-close-modal" aria-label="Fermer">${svgIcon('x', 16)}</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
    </div>
  `;
  root.querySelector('#btn-close-modal')?.addEventListener('click', closeModal);
  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root || root.hidden) return;
  root.classList.add('is-closing');
  setTimeout(() => {
    root.classList.remove('is-closing');
    root.hidden = true;
    root.innerHTML = '';
  }, 190);
}

// 1. Modale Calculateur de Disques par côté + 1RM Epley
function openPlateCalculatorModal(prefill = null) {
  const initW = prefill && Number(prefill.weight) > 0 ? Number(prefill.weight) : 100;
  const initRmW = prefill && Number(prefill.weight) > 0 ? Number(prefill.weight) : 80;
  const initReps = prefill && Number(prefill.reps) > 0 ? Number(prefill.reps) : 8;
  let selectedRir = prefill && Number.isFinite(Number(prefill.rir)) ? Math.min(4, Math.max(0, Math.round(Number(prefill.rir)))) : 2;

  openModal('Disques · 1RM & Calculateur RIR', `
    <div class="card-elevated">
      <div style="font-weight:700;font-size:13.5px;margin-bottom:9px;">Disques par côté</div>
      <div class="form-grid-2" style="margin-bottom:9px;">
        <div>
          <label class="field-label" for="plate-target-w">Charge totale (kg)</label>
          <input type="number" id="plate-target-w" value="${initW}" min="0" step="2.5" inputmode="decimal">
        </div>
        <div>
          <label class="field-label" for="plate-bar-w">Type de barre</label>
          <select id="plate-bar-w">
            <option value="20">Olympique (20 kg)</option>
            <option value="10">EZ / Smith (10 kg)</option>
            <option value="0">Machine (0 kg)</option>
          </select>
        </div>
      </div>
      <div id="plate-visual-out"></div>
    </div>

    <div class="card-elevated">
      <div style="font-weight:700;font-size:13.5px;margin-bottom:4px;">Estimateur 1RM ajusté RIR (Epley-Zourdos)</div>
      <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:9px;">
        Calibre vos charges S1–S2 (RIR 2), S3 (RIR 1→0) et S4 Décharge (RIR 3–4).
      </div>
      <div class="form-grid-2" style="margin-bottom:9px;">
        <div>
          <label class="field-label" for="rm-w">Charge soulevée (kg)</label>
          <input type="number" id="rm-w" value="${initRmW}" min="1" step="2.5" inputmode="decimal">
        </div>
        <div>
          <label class="field-label" for="rm-r">Reps réalisées</label>
          <input type="number" id="rm-r" value="${initReps}" min="1" max="20" step="1" inputmode="numeric">
        </div>
      </div>

      <label class="field-label">RIR ressenti (répétitions en réserve)</label>
      <div class="rir-picker" id="rm-rir-picker">
        <button type="button" class="rir-pick-btn ${selectedRir === 0 ? 'active' : ''}" data-rir-val="0"><span>RIR 0</span><small>Échec</small></button>
        <button type="button" class="rir-pick-btn ${selectedRir === 1 ? 'active' : ''}" data-rir-val="1"><span>RIR 1</span><small>RPE 9</small></button>
        <button type="button" class="rir-pick-btn ${selectedRir === 2 ? 'active' : ''}" data-rir-val="2"><span>RIR 2</span><small>RPE 8</small></button>
        <button type="button" class="rir-pick-btn ${selectedRir === 3 ? 'active' : ''}" data-rir-val="3"><span>RIR 3</span><small>RPE 7</small></button>
        <button type="button" class="rir-pick-btn ${selectedRir === 4 ? 'active' : ''}" data-rir-val="4"><span>RIR 4</span><small>Déch.</small></button>
      </div>
      <div id="rm-out"></div>
    </div>
  `);

  const root = document.getElementById('modal-root');
  const updatePlates = () => {
    const w = parseFloat(root.querySelector('#plate-target-w').value) || 0;
    const bar = parseFloat(root.querySelector('#plate-bar-w').value) || 0;
    const res = computePlateBreakdown(w, bar);
    const cls = (p) => `plate-${String(p).replace('.', '_')}`;
    const discs = res.platesPerSide.map((p) => `<div class="plate-disc ${cls(p)}">${p}</div>`).join('');
    root.querySelector('#plate-visual-out').innerHTML = `
      <div class="plate-bar-visual">
        ${res.platesPerSide.slice().reverse().map((p) => `<div class="plate-disc ${cls(p)}">${p}</div>`).join('')}
        <div class="bar-collar"></div>
        <div class="bar-shaft"></div>
        <div class="bar-collar"></div>
        ${discs}
      </div>
      <div style="margin-top:8px;font-size:12.5px;color:var(--text-secondary);font-variant-numeric:tabular-nums;">
        <strong>Par côté (${formatNumberFr(res.perSideTarget, 2)} kg) :</strong>
        ${res.platesPerSide.length ? res.platesPerSide.map((p) => `${p} kg`).join(' + ') : 'Aucun disque'}
        ${res.remainderPerSide > 0 ? `<br><span style="color:var(--amber);">Reste non chargeable : ${res.remainderPerSide} kg/côté (total atteint : ${res.achievedTotal} kg)</span>` : ''}
      </div>
    `;
  };

  const update1RM = () => {
    const w = parseFloat(root.querySelector('#rm-w').value) || 0;
    const r = parseInt(root.querySelector('#rm-r').value, 10) || 1;
    const rm = calcEpley1RM(w, r, selectedRir);
    const rirLevels = [
      { rir: 0, tag: 'RIR 0', sub: 'Échec' },
      { rir: 1, tag: 'RIR 1', sub: 'S3' },
      { rir: 2, tag: 'RIR 2', sub: 'S1–S2' },
      { rir: 3, tag: 'RIR 3', sub: 'Léger' },
      { rir: 4, tag: 'RIR 4', sub: 'Déch.' }
    ];
    const pcts = [95, 90, 85, 80, 75];

    root.querySelector('#rm-out').innerHTML = `
      <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <div style="font-size:19px;font-weight:800;color:var(--amber);">1RM réel : ${formatNumberFr(rm, 1)} kg</div>
        <span class="badge">RPE ${10 - selectedRir} · ${r + selectedRir} reps max</span>
      </div>

      <div style="font-size:11.5px;font-weight:700;color:var(--text-secondary);margin-bottom:4px;">Charges cibles pour ${r} reps (palier 2,5 kg)</div>
      <div class="rir-grid">
        ${rirLevels.map((lv) => {
          const targetW = calcLoadForRepsAndRIR(rm, r, lv.rir, 2.5);
          return `
            <div class="rir-cell ${lv.rir === selectedRir ? 'is-active' : ''}">
              <div style="color:var(--amber);font-weight:800;">${lv.tag}</div>
              <strong>${formatNumberFr(targetW, 1)}</strong>
              <div style="font-size:9.5px;color:var(--text-muted);">${lv.sub}</div>
            </div>
          `;
        }).join('')}
      </div>

      <div style="font-size:11.5px;font-weight:700;color:var(--text-secondary);margin:10px 0 4px;">Repères % du 1RM</div>
      <div class="rir-grid">
        ${pcts.map((p) => `
          <div class="rir-cell">
            <div style="color:var(--text-muted);">${p} %</div>
            <strong>${formatNumberFr(roundToStep(rm * (p / 100), 2.5), 1)}</strong>
          </div>
        `).join('')}
      </div>
    `;
  };

  root.querySelector('#plate-target-w').addEventListener('input', updatePlates);
  root.querySelector('#plate-bar-w').addEventListener('change', updatePlates);
  root.querySelector('#rm-w').addEventListener('input', update1RM);
  root.querySelector('#rm-r').addEventListener('input', update1RM);
  root.querySelectorAll('[data-rir-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRir = Number(btn.dataset.rirVal);
      root.querySelectorAll('[data-rir-val]').forEach((b) => b.classList.toggle('active', b === btn));
      update1RM();
    });
  });
  updatePlates();
  update1RM();
}

// 2. Modale d'Édition d'une des 3 Variantes A/B/C par groupe musculaire (Bouton edition)
async function openVariantEditorModal(exerciseId, variantKey) {
  const found = getExerciseById(exerciseId);
  if (!found) return;
  const ex = found.exercise;
  const defaultMuscle = ex.primaryMuscles[0] || 'chest';

  // Exclure automatiquement les 2 autres variantes déjà présentes dans le trio
  const siblingIds = new Set();
  for (const k of ['A', 'B', 'C']) {
    if (k === variantKey) continue;
    const v = getEffectiveVariant(state, ex, k);
    if (v.freeDbId) siblingIds.add(v.freeDbId);
  }

  openModal(`Remplacer Variante ${variantKey} · ${ex.name}`, `
    <div class="form-grid-2">
      <div>
        <label class="field-label" for="vedit-muscle">Groupe musculaire</label>
        <select id="vedit-muscle">
          <option value="all">Tous les muscles (873 exos)</option>
          ${MUSCLE_ORDER.map((m) => `<option value="${m}" ${m === defaultMuscle ? 'selected' : ''}>${esc(MUSCLE_GROUPS[m].label)}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="field-label" for="vedit-search">Rechercher</label>
        <input type="text" id="vedit-search" placeholder="Ex : cable, press, curl…">
      </div>
    </div>
    <div style="font-size:11.5px;color:var(--text-muted);">
      Les 2 autres variantes du trio sont automatiquement exclues (zéro doublon).
    </div>
    <div id="vedit-results" class="catalog-grid">
      <div class="empty-state" style="grid-column:1/-1;">Chargement du catalogue open source (873 exercices)…</div>
    </div>
  `);

  await ensureCatalogLoaded();
  const root = document.getElementById('modal-root');
  if (!root || root.hidden) return;

  const muscleSel = root.querySelector('#vedit-muscle');
  const searchInp = root.querySelector('#vedit-search');
  const grid = root.querySelector('#vedit-results');

  const renderResults = () => {
    const matches = searchCatalogByMuscle(muscleSel.value, searchInp.value, siblingIds, 36);
    if (matches.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Aucun exercice correspondant dans ce groupe musculaire.</div>';
      return;
    }
    grid.innerHTML = matches.map((item) => `
      <button type="button" class="catalog-card" data-pick-catalog="${esc(item.id)}" data-pick-name="${esc(item.name)}" data-pick-eq="${esc(item.equipment || 'Machine')}">
        ${renderExerciseMediaHTML({ freeDbId: item.id, name: item.name, searchKey: item.name }, muscleSel.value === 'all' ? defaultMuscle : muscleSel.value, 'oss-loop')}
        <div class="catalog-card-body">
          <div class="catalog-card-name">${esc(item.name)}</div>
          <div class="catalog-card-meta">${esc(item.equipment || 'body only')} · ${esc((item.primaryMuscles || []).join(', '))}</div>
        </div>
      </button>
    `).join('');

    hydrateMediaBoxes(grid, 'oss-loop');

    grid.querySelectorAll('[data-pick-catalog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const newId = btn.dataset.pickCatalog;
        const newName = btn.dataset.pickName;
        const newEq = btn.dataset.pickEq;
        const eqLow = newEq.toLowerCase();
        const step = eqLow.includes('dumbbell') ? 2 : (eqLow.includes('sled') || eqLow.includes('press')) ? 5 : 2.5;

        if (!state.customVariants[exerciseId]) state.customVariants[exerciseId] = {};
        state.customVariants[exerciseId][variantKey] = {
          name: newName,
          freeDbId: newId,
          searchKey: newName.toLowerCase(),
          gifQuery: newName.toLowerCase(),
          equipment: newEq,
          step
        };

        // Mettre aussi à jour si une séance Live utilise déjà cet exercice sur ce slot
        if (state.activeWorkout) {
          const liveEx = state.activeWorkout.exercises.find((e) => e.exerciseId === exerciseId);
          if (liveEx && liveEx.variantKey === variantKey) {
            liveEx.variantName = newName;
            liveEx.freeDbId = newId;
            liveEx.step = step;
          }
        }

        closeModal();
        persistAndRender(true);
        showToast(`Variante ${variantKey} remplacée par « ${newName} ».`);
      });
    });
  };

  muscleSel.addEventListener('change', renderResults);
  searchInp.addEventListener('input', renderResults);
  renderResults();
}

// 3. Modale de confirmation / saisie manuelle Visbody (recalibre automatiquement macros)
function openVisbodyEditModal(prefill = {}, rawOcrText = '') {
  const { latest } = getLatestVisbodyPair(state);
  const val = (k, fallback = '') => (prefill[k] !== null && prefill[k] !== undefined ? prefill[k] : fallback);
  const isOcr = Boolean(rawOcrText);

  openModal(isOcr ? 'Confirmer le scan Visbody (OCR local)' : '+ Nouveau bilan Visbody 3D', `
    ${isOcr ? `
      <div class="callout callout-green">
        <span class="callout-icon">${svgIcon('check', 14)}</span>
        <div><strong>${prefill.detectedCount || 0} métrique(s) extraites localement</strong> par Tesseract.js. Vérifiez et corrigez si besoin avant d’enregistrer.</div>
      </div>
    ` : ''}

    <form id="visbody-form" style="display:flex;flex-direction:column;gap:10px;">
      <div class="form-grid-2">
        <div><label class="field-label">Date</label><input type="date" name="date" value="${esc(val('date', toDateKey()))}" required></div>
        <div><label class="field-label">Heure</label><input type="text" name="time" value="${esc(val('time', '17:00'))}" placeholder="17:00"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">Poids (kg) *</label><input type="number" step="0.1" name="weight" value="${esc(val('weight', latest.weight))}" required></div>
        <div><label class="field-label">Score Visbody</label><input type="number" step="1" name="score" value="${esc(val('score', latest.score))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">FFM hors graisse (kg) *</label><input type="number" step="0.1" name="ffm" value="${esc(val('ffm', latest.ffm))}" required></div>
        <div><label class="field-label">Lean Mass (kg)</label><input type="number" step="0.1" name="leanMass" value="${esc(val('leanMass', latest.leanMass))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">Muscle SMM (kg) *</label><input type="number" step="0.1" name="smm" value="${esc(val('smm', latest.smm))}" required></div>
        <div><label class="field-label">Masse grasse (kg)</label><input type="number" step="0.1" name="fatMass" value="${esc(val('fatMass', latest.fatMass))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">% Masse grasse (BFP)</label><input type="number" step="0.1" name="bfp" value="${esc(val('bfp', latest.bfp))}"></div>
        <div><label class="field-label">BMR (kcal/j) *</label><input type="number" step="0.5" name="bmr" value="${esc(val('bmr', latest.bmr))}" required></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">Graisse viscérale</label><input type="number" step="0.5" name="visceralFat" value="${esc(val('visceralFat', latest.visceralFat))}"></div>
        <div><label class="field-label">WHR (Taille/Hanche)</label><input type="number" step="0.01" name="whr" value="${esc(val('whr', latest.whr))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">Eau totale TBW (kg)</label><input type="number" step="0.1" name="tbw" value="${esc(val('tbw', latest.tbw))}"></div>
        <div><label class="field-label">Ratio ECW/TBW</label><input type="number" step="0.001" name="ecwRatio" value="${esc(val('ecwRatio', latest.ecwRatio))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">ICW (kg)</label><input type="number" step="0.1" name="icw" value="${esc(val('icw', latest.icw))}"></div>
        <div><label class="field-label">ECW (kg)</label><input type="number" step="0.1" name="ecw" value="${esc(val('ecw', latest.ecw))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">Bras Gauche (kg)</label><input type="number" step="0.01" name="leftArm" value="${esc(val('leftArm', latest.leftArm))}"></div>
        <div><label class="field-label">Bras Droit (kg)</label><input type="number" step="0.01" name="rightArm" value="${esc(val('rightArm', latest.rightArm))}"></div>
      </div>
      <div class="form-grid-2">
        <div><label class="field-label">Jambe Gauche (kg)</label><input type="number" step="0.01" name="leftLeg" value="${esc(val('leftLeg', latest.leftLeg))}"></div>
        <div><label class="field-label">Jambe Droite (kg)</label><input type="number" step="0.01" name="rightLeg" value="${esc(val('rightLeg', latest.rightLeg))}"></div>
      </div>

      ${isOcr ? `
        <details class="warmup-details">
          <summary>Voir le texte brut OCR lu</summary>
          <pre style="white-space:pre-wrap;font-size:11px;color:var(--text-muted);max-height:140px;overflow:auto;margin:8px 0 0;">${esc(rawOcrText)}</pre>
        </details>
      ` : ''}

      <button type="submit" class="btn btn-primary btn-full">${svgIcon('check', 15)} Enregistrer le bilan & recalibrer</button>
    </form>
  `);

  document.getElementById('visbody-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const num = (k, d = 0) => {
      const v = parseFloat(fd.get(k));
      return Number.isFinite(v) ? v : d;
    };
    const weight = num('weight');
    const ffm = num('ffm');
    const fatMass = num('fatMass', Math.round((weight - ffm) * 10) / 10);
    const h = (state.profile.heightCm || 190) / 100;

    const newScan = {
      id: `visbody-${fd.get('date')}-${Date.now()}`,
      date: String(fd.get('date') || toDateKey()),
      time: String(fd.get('time') || ''),
      score: num('score', 76),
      weight,
      ffm,
      leanMass: num('leanMass', Math.round(ffm * 0.94 * 10) / 10),
      smm: num('smm'),
      fatMass,
      bfp: num('bfp', Math.round((fatMass / weight) * 1000) / 10),
      bmi: Math.round((weight / (h * h)) * 10) / 10,
      whr: num('whr', 1.0),
      visceralFat: num('visceralFat', 17),
      bmr: num('bmr', 2350),
      tbw: num('tbw', 67),
      icw: num('icw', 42),
      ecw: num('ecw', 25),
      ecwRatio: num('ecwRatio', 0.37),
      leftArm: num('leftArm', latest.leftArm),
      rightArm: num('rightArm', latest.rightArm),
      leftLeg: num('leftLeg', latest.leftLeg),
      rightLeg: num('rightLeg', latest.rightLeg),
      source: isOcr ? 'OCR Visbody' : 'Saisie manuelle'
    };

    state.visbodyScans.push(newScan);
    closeModal();
    persistAndRender(true);
    showToast('Bilan Visbody enregistré · cibles calories et protéines recalibrées !');
  });
}

// ============================================================================
// INITIALISATION IMMÉDIATE (0 ms — jamais bloqué sur « Initialisation… »)
// ============================================================================
function bootstrap() {
  // Navigation tabs (mobile + desktop)
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Top utility bar

  document.getElementById('btn-plates-tool')?.addEventListener('click', () => openPlateCalculatorModal());
  document.getElementById('btn-resume-live')?.addEventListener('click', () => switchTab('seance'));
  document.getElementById('btn-expand-rest')?.addEventListener('click', () => setRestMinimized(false));
  document.getElementById('btn-mini-skip-rest')?.addEventListener('click', () => {
    const cb = restState?.onDone;
    stopRestTimer(true);
    if (cb) cb();
  });

  // Verrouillage anti-zoom iOS Safari (pinch-to-zoom & double-tap zoom) sans bloquer les taps rapides sur +/-
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', (e) => {
    if (!e.target.closest('input, textarea')) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 && !e.target.closest('#body3d-viewport')) {
      e.preventDefault();
    }
  }, { passive: false });

  // Réacquisition automatique du Screen Wake Lock au retour sur la PWA
  document.addEventListener('visibilitychange', () => syncScreenWakeLock());

  // 1. Rendu synchrone immédiat
  updateShellChrome();
  renderTab(state.prefs.activeTab || 'accueil');
  startGlobalMediaLoop();
  startLiveTicker();

  // 2. Réconciliation IndexedDB en arrière-plan (non bloquante)
  StorageEngine.reconcileFromIdb(state).then((newerState) => {
    if (newerState) {
      state = newerState;
      updateShellChrome();
      renderTab(state.prefs.activeTab || 'accueil');
    }
  });

  // 3. Préchargement non bloquant du catalogue 873 exercices open source
  ensureCatalogLoaded().then(() => {
    if (state.prefs.activeTab === 'seance') renderSeance();
  });

  // 4. Enregistrement Service Worker PWA hors-ligne
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

bootstrap();
