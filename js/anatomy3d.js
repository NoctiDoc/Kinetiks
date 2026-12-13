// ============================================================================
// Kinetiks Pro — Moteur Anatomique 3D Médical Z-Anatomy (male.glb + manifest.json)
// - Charge automatiquement ./assets/anatomy/male.glb (126 régions musculaires réelles,
//   normales 2K fibres musculaires préservées, compression Meshopt)
// - Cartographie exacte 126 régions Z-Anatomy -> 12 groupes musculaires Kinetiks Pro
// - Rendu instantané Studio 2.5D pendant le premier chargement du .glb + progression en %
// - Cache RAM + Cache Service Worker hors-ligne pour un affichage quasi-instantané ensuite
// - Orbit 360° tactile iOS-safe, presets Face/Dos/3-4/Auto, morphing 60fps Récup/Volume/Force
// ============================================================================

const DEFAULT_MANIFEST_URL = './assets/anatomy/manifest.json';
const DEFAULT_GLB_URL = './assets/anatomy/male.glb';

const GLB_IDB_NAME = 'kinetiks_pro_glb_store';
const GLB_IDB_STORE = 'models';
const GLB_IDB_KEY = 'customBodyGlb';

// Cache mémoire inter-onglets (évite tout re-téléchargement quand on revient sur Accueil)
let cachedManifest = null;
let cachedDefaultGlbBuffer = null;
let threeBundlePromise = null;

async function loadThreeBundle() {
  if (!threeBundlePromise) {
    threeBundlePromise = Promise.all([
      import('three'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/environments/RoomEnvironment.js')
    ]).then(async ([THREE, gltfMod, meshoptMod, envMod]) => {
      const MeshoptDecoder = meshoptMod.MeshoptDecoder || meshoptMod.default;
      if (MeshoptDecoder && MeshoptDecoder.ready) {
        await MeshoptDecoder.ready;
      }
      return {
        THREE,
        GLTFLoader: gltfMod.GLTFLoader,
        MeshoptDecoder,
        RoomEnvironment: envMod.RoomEnvironment
      };
    }).catch((err) => {
      threeBundlePromise = null;
      throw err;
    });
  }
  return threeBundlePromise;
}

// ----------------------------------------------------------------------------
// IndexedDB pour un éventuel .glb custom importé manuellement
// ----------------------------------------------------------------------------
function openGlbIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponible'));
    const req = indexedDB.open(GLB_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(GLB_IDB_STORE)) {
        req.result.createObjectStore(GLB_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomGlbBuffer(arrayBuffer, fileName = 'custom.glb') {
  const db = await openGlbIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GLB_IDB_STORE, 'readwrite');
    tx.objectStore(GLB_IDB_STORE).put({ buffer: arrayBuffer, fileName, ts: Date.now() }, GLB_IDB_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function loadCustomGlbBuffer() {
  try {
    const db = await openGlbIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(GLB_IDB_STORE, 'readonly');
      const req = tx.objectStore(GLB_IDB_STORE).get(GLB_IDB_KEY);
      req.onsuccess = () => { db.close(); resolve(req.result || null); };
      req.onerror = () => { db.close(); resolve(null); };
    });
  } catch {
    return null;
  }
}

export async function clearCustomGlbBuffer() {
  try {
    const db = await openGlbIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(GLB_IDB_STORE, 'readwrite');
      tx.objectStore(GLB_IDB_STORE).delete(GLB_IDB_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  } catch {}
}

// ----------------------------------------------------------------------------
// Cartographie exacte 18 familles Z-Anatomy (126 régions) -> 12 groupes Kinetiks Pro
// ----------------------------------------------------------------------------
const ATLAS_FAMILY_TO_KINETIKS = {
  chest: 'chest',
  'front-shoulders': 'shoulders',
  'rear-shoulders': 'shoulders',
  traps: 'traps',
  'traps-middle': 'traps',
  lats: 'back',
  lowerback: 'back',
  abdominals: 'abs',
  obliques: 'abs',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  glutes: 'glutes',
  quads: 'quads',
  adductors: 'quads',
  hamstrings: 'hamstrings',
  calves: 'calves',
  tibialis: 'calves'
};

function mapAtlasRegionToKinetiks(region) {
  if (!region) return null;
  // Grand rond (teres major) appartient biomécaniquement au dos/tirage
  if (region.region === 'teres-major-muscle') return 'back';
  return ATLAS_FAMILY_TO_KINETIKS[region.muscle] || null;
}

const FALLBACK_NAME_RULES = [
  { key: 'chest', re: /pectoral|chest/i },
  { key: 'shoulders', re: /deltoid|supraspinatus|infraspinatus|teres-minor/i },
  { key: 'traps', re: /trapez/i },
  { key: 'back', re: /latissim|teres-major|iliocost|longissim|spinalis|rhomboid|erector/i },
  { key: 'abs', re: /rectus-abdom|obliqu/i },
  { key: 'biceps', re: /biceps-brach|brachialis/i },
  { key: 'triceps', re: /triceps/i },
  { key: 'forearms', re: /brachiorad|flexor-carp|extensor-carp|extensor-digit|flexor-digit|pronator|supinator|palmaris|pollicis/i },
  { key: 'glutes', re: /glute|tensor-fasc/i },
  { key: 'quads', re: /rectus-femor|vastus-|adductor|gracilis|pectineus|sartorius/i },
  { key: 'hamstrings', re: /biceps-femor|semimembran|semitendin/i },
  { key: 'calves', re: /gastrocnem|soleus|tibialis|achilles/i }
];

function classifyMeshByName(name) {
  const s = String(name || '').toLowerCase();
  if (!s || s.startsWith('context-')) return null;
  for (const r of FALLBACK_NAME_RULES) {
    if (r.re.test(s)) return r.key;
  }
  return null;
}

// ----------------------------------------------------------------------------
// Écorché Studio 2.5D léger affiché instantanément pendant le téléchargement du .glb
// (ou en repli complet si WebGL est désactivé)
// ----------------------------------------------------------------------------
function mirrorPathX(d, cx = 150) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g);
  if (!tokens) return d;
  const out = [];
  let cmd = '';
  let argIdx = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^[A-Za-z]$/.test(t)) { cmd = t; argIdx = 0; out.push(t); continue; }
    const num = parseFloat(t);
    if (cmd === 'Z' || cmd === 'z') { out.push(t); continue; }
    if (['M', 'L', 'T', 'C', 'S', 'Q'].includes(cmd)) {
      out.push(String(argIdx % 2 === 0 ? Math.round((2 * cx - num) * 10) / 10 : num));
    } else if (cmd === 'H') {
      out.push(String(Math.round((2 * cx - num) * 10) / 10));
    } else {
      out.push(t);
    }
    argIdx++;
  }
  return out.join(' ');
}

const SILHOUETTE_PATH = `
  M 150 22 C 164 22 173 33 173 50 C 173 63 168 74 162 80 L 164 96
  C 174 103 192 108 212 114 C 226 119 235 130 237 148 C 240 166 244 188 249 212
  C 254 234 261 256 266 278 C 271 294 275 308 273 324 C 271 334 264 338 260 331
  C 256 322 254 308 250 296 C 243 272 234 246 226 222 C 221 206 216 190 212 174
  C 208 186 203 206 199 224 C 196 242 197 262 201 282 C 206 308 209 338 205 372
  C 202 396 196 416 193 434 C 197 458 197 488 190 520 C 186 538 183 552 184 562
  C 188 570 194 576 191 582 C 186 588 172 588 166 582 C 163 576 164 564 164 554
  C 161 524 157 488 159 452 C 160 434 159 418 156 398 C 154 374 153 346 151 316
  L 149 316 C 147 346 146 374 144 398 C 141 418 140 434 141 452 C 143 488 139 524 136 554
  C 136 564 137 576 134 582 C 128 588 114 588 109 582 C 106 576 112 570 116 562
  C 117 552 114 538 110 520 C 103 488 103 458 107 434 C 104 416 98 396 95 372
  C 91 338 94 308 99 282 C 103 262 104 242 101 224 C 97 206 92 186 88 174
  C 84 190 79 206 74 222 C 66 246 57 272 50 296 C 46 308 44 322 40 331
  C 36 338 29 334 27 324 C 25 308 29 294 34 278 C 39 256 46 234 51 212
  C 56 188 60 166 63 148 C 65 130 74 119 88 114 C 108 108 126 103 136 96
  L 138 80 C 132 74 127 63 127 50 C 127 33 136 22 150 22 Z
`;

const FRONT_25D = [
  { key: 'traps', d: 'M 150 96 L 164 96 C 174 103 188 108 202 113 C 190 118 176 118 164 114 C 157 111 153 107 150 104 Z' },
  { key: 'shoulders', d: 'M 203 114 C 221 118 232 129 235 148 C 236 161 232 172 223 177 C 216 170 212 157 210 144 C 208 132 206 122 203 114 Z' },
  { key: 'chest', d: 'M 152 116 C 168 116 188 118 202 122 C 207 135 208 150 205 164 C 198 175 182 181 164 179 C 156 178 152 173 152 166 Z' },
  { key: 'biceps', d: 'M 223 177 C 231 174 236 184 238 198 C 240 212 238 224 231 232 C 223 226 218 210 216 194 C 215 185 218 179 223 177 Z' },
  { key: 'forearms', d: 'M 237 228 C 245 234 252 252 256 270 C 258 282 256 292 251 294 C 244 282 238 264 233 246 C 231 237 233 230 237 228 Z' },
  { key: 'abs', d: 'M 152 184 C 162 184 171 186 174 194 C 175 202 171 208 162 209 L 152 209 Z' },
  { key: 'abs', d: 'M 152 213 L 172 213 C 174 221 173 230 168 235 L 152 235 Z' },
  { key: 'abs', d: 'M 152 239 L 170 239 C 171 248 169 258 164 263 L 152 263 Z' },
  { key: 'abs', d: 'M 152 267 L 166 267 C 166 280 161 295 153 305 L 152 305 Z' },
  { key: 'abs', d: 'M 178 192 C 186 196 194 214 196 234 C 197 254 195 272 188 286 C 178 280 173 266 173 246 C 174 226 175 206 178 192 Z' },
  { key: 'quads', d: 'M 192 292 C 202 308 206 336 203 366 C 200 388 195 404 188 412 C 183 392 182 362 184 334 C 186 314 188 300 192 292 Z' },
  { key: 'quads', d: 'M 172 296 C 180 296 186 312 186 340 C 186 368 182 396 176 414 C 169 398 166 372 166 344 C 166 318 168 302 172 296 Z' },
  { key: 'quads', d: 'M 161 344 C 166 352 168 372 168 392 C 168 408 164 418 158 416 C 154 404 153 386 154 368 C 155 355 158 348 161 344 Z' },
  { key: 'calves', d: 'M 189 448 C 194 460 194 484 190 508 C 187 524 183 534 180 532 C 179 514 180 492 183 472 C 185 460 187 452 189 448 Z' }
];

function render25DPlaceholderSVG(heatmapData, selectedMuscle) {
  const muscles = heatmapData?.muscles || {};
  const paths = FRONT_25D.map((item) => {
    const col = muscles[item.key]?.color || '#10B981';
    const dL = mirrorPathX(item.d, 150);
    const cls = `ec-muscle ${selectedMuscle === item.key ? 'is-selected' : ''}`;
    return `
      <g class="ec-muscle-pair" data-ec-muscle="${item.key}">
        <path class="${cls}" d="${item.d}" fill="${col}"/>
        <path class="${cls}" d="${dL}" fill="${col}"/>
      </g>
    `;
  }).join('');

  return `
    <div class="ecorche-3d-stage">
      <svg class="ecorche-svg" viewBox="0 0 300 600" aria-label="Aperçu anatomique">
        <defs>
          <linearGradient id="ec_fb_body" x1="18%" y1="0%" x2="82%" y2="100%">
            <stop offset="0%" stop-color="#333E52"/>
            <stop offset="50%" stop-color="#1E2634"/>
            <stop offset="100%" stop-color="#0D1119"/>
          </linearGradient>
        </defs>
        <path d="${SILHOUETTE_PATH}" fill="url(#ec_fb_body)" stroke="rgba(255,255,255,0.16)" stroke-width="1.3"/>
        ${paths}
      </svg>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// Fetch avec barre de progression en %
// ----------------------------------------------------------------------------
async function fetchArrayBufferWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) throw new Error('Fichier .glb absent (réponse HTML)');

  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) {
    const buf = await res.arrayBuffer();
    onProgress(100);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(Math.min(96, Math.round((loaded / total) * 96)));
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const ch of chunks) {
    combined.set(ch, offset);
    offset += ch.byteLength;
  }
  onProgress(100);
  return combined.buffer;
}

// ----------------------------------------------------------------------------
// Classe Contrôleur 3D Médical Z-Anatomy (WebGL Three.js + Morphing temps réel)
// ----------------------------------------------------------------------------
export class Anatomy3DViewer {
  constructor(container, options = {}) {
    this.container = container;
    this.onSelectMuscle = options.onSelectMuscle || (() => {});
    this.onEngineChange = options.onEngineChange || (() => {});
    this.onLoadProgress = options.onLoadProgress || (() => {});

    this.selectedMuscle = null;
    this.selectedRegionLabel = null;
    this.disposed = false;
    this.currentData = null;
    this.engineMode = 'loading'; // 'loading' | 'glb3d' | 'fallback25d'

    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.envTarget = null;
    this.modelRoot = null;
    this.modelMeshes = [];
    this.muscleGroups3D = null;
    this.pedestalRing = null;
    this.ambientGlow = null;
    this.rafId = null;

    // Caméra orbitale amortie autour du centre du corps (Y ≈ 1.0 m)
    this.centerY = 1.0;
    this.theta = 0.22;         // léger 3/4 dynamique au démarrage (comme Anatomy Atlas)
    this.targetTheta = 0.22;
    this.phi = 0.04;
    this.targetPhi = 0.04;
    this.distance = 3.55;
    this.targetDistance = 3.55;
    this.autoSpin = false;

    this.isDragging = false;
    this.dragMoved = false;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.clockTime = 0;

    this.resizeObserver = null;
    this.boundHandlers = [];
  }

  async init(initialData) {
    this.currentData = initialData;

    // 1. Afficher un aperçu instantané 2.5D en 0 ms (zéro écran noir pendant le chargement)
    this._renderFallback25D();
    this.onLoadProgress(5, 'Chargement du modèle 3D Z-Anatomy…');

    try {
      // 2. Charger manifest.json (mis en cache RAM)
      if (!cachedManifest) {
        try {
          const mRes = await fetch(DEFAULT_MANIFEST_URL);
          if (mRes.ok) cachedManifest = await mRes.json();
        } catch {}
      }

      // 3. Priorité au .glb custom importé (IndexedDB), sinon ./assets/anatomy/male.glb
      const custom = await loadCustomGlbBuffer();
      if (this.disposed) return;

      if (custom && custom.buffer) {
        this.onLoadProgress(55, `Initialisation 3D (${custom.fileName})…`);
        await this.loadGlbArrayBuffer(custom.buffer, custom.fileName, cachedManifest);
        return;
      }

      if (!cachedDefaultGlbBuffer) {
        cachedDefaultGlbBuffer = await fetchArrayBufferWithProgress(DEFAULT_GLB_URL, (pct) => {
          if (!this.disposed) {
            this.onLoadProgress(pct, pct < 96 ? `Téléchargement anatomie 3D… ${pct} %` : 'Décodage maillage 3D…');
          }
        });
      }
      if (this.disposed) return;

      this.onLoadProgress(98, 'Préparation des 126 régions musculaires…');
      await this.loadGlbArrayBuffer(cachedDefaultGlbBuffer, 'Z-Anatomy 3D', cachedManifest);
    } catch (err) {
      if (this.disposed) return;
      console.warn('Kinetiks 3D WebGL fallback -> 2.5D:', err?.message || err);
      this.engineMode = 'fallback25d';
      this.onLoadProgress(null, '');
      this._renderFallback25D();
      this.onEngineChange({ mode: 'fallback25d', label: 'Studio 2.5D (hors-ligne)' });
    }
  }

  async loadGlbArrayBuffer(arrayBuffer, label = 'Z-Anatomy 3D', manifest = null) {
    const { THREE, GLTFLoader, MeshoptDecoder, RoomEnvironment } = await loadThreeBundle();
    if (this.disposed) return;

    this._cleanupWebGL();
    this.THREE = THREE;

    const loader = new GLTFLoader();
    if (MeshoptDecoder) {
      loader.setMeshoptDecoder(MeshoptDecoder);
    }

    // GLTFLoader.parse consomme un ArrayBuffer -> passer une slice si réutilisé
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(arrayBuffer.slice(0), '', resolve, reject);
    });
    if (this.disposed) return;

    this._initGlbScene(THREE, RoomEnvironment, gltf.scene, manifest);
    this.engineMode = 'glb3d';
    this.updateData(this.currentData, true);
    this.onLoadProgress(null, '');
    this._animate();
    this.onEngineChange({ mode: 'glb3d', label });
  }

  async importGlbFile(file) {
    if (!file) return;
    this.onLoadProgress(40, `Lecture de ${file.name}…`);
    const buffer = await file.arrayBuffer();
    await saveCustomGlbBuffer(buffer, file.name);
    await this.loadGlbArrayBuffer(buffer, file.name, cachedManifest);
  }

  async resetToDefaultGlb() {
    await clearCustomGlbBuffer();
    if (cachedDefaultGlbBuffer) {
      await this.loadGlbArrayBuffer(cachedDefaultGlbBuffer, 'Z-Anatomy 3D', cachedManifest);
    } else {
      await this.init(this.currentData);
    }
  }

  _initGlbScene(THREE, RoomEnvironment, rawScene, manifest) {
    const w = Math.max(280, this.container.clientWidth || 340);
    const h = Math.max(380, this.container.clientHeight || 440);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    this.container.innerHTML = '';
    renderer.domElement.className = 'anatomy-3d-canvas';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    // Environnement studio subtil (met en valeur les normales 2K des fibres musculaires)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(room, 0.045);
    scene.environment = this.envTarget.texture;
    scene.environmentIntensity = 0.42;
    room.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 30);
    this.camera = camera;

    // Éclairage studio 3 points + rim-light cinématique (style Dark Obsidian)
    const keyLight = new THREE.DirectionalLight('#FFF5EB', 2.25);
    keyLight.position.set(-1.8, 4.2, 3.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#CBE4FF', 0.95);
    fillLight.position.set(3.2, 2.0, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#F1F5F9', 1.65);
    rimLight.position.set(0.8, 2.8, -3.6);
    scene.add(rimLight);

    scene.add(new THREE.HemisphereLight('#E2ECFF', '#121824', 0.45));

    const glowLight = new THREE.PointLight('#10B981', 1.4, 6.0);
    glowLight.position.set(0, 0.55, 1.5);
    scene.add(glowLight);
    this.ambientGlow = glowLight;

    // Index des 126 régions du manifest.json par meshName
    const regionByMeshName = new Map();
    if (manifest && Array.isArray(manifest.regions)) {
      for (const r of manifest.regions) {
        for (const mn of r.meshNames || []) {
          regionByMeshName.set(mn, r);
        }
      }
    }

    // Groupes de matériaux clonés (préservent les 2K normalMap & roughnessMap du GLB !)
    const muscleKeys = [
      'chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes',
      'biceps', 'triceps', 'traps', 'abs', 'calves', 'forearms'
    ];
    const groups3D = {};
    for (const k of muscleKeys) {
      groups3D[k] = {
        key: k,
        muscleMaterials: [], // matériaux striés colorés dynamiquement
        tendonMaterials: [], // tendons liés au groupe (légèrement teintés)
        meshes: [],
        targetColor: new THREE.Color('#10B981'),
        targetEmissive: new THREE.Color('#10B981'),
        targetEmissiveIntensity: 0.22
      };
    }

    // Teintes studio Dark Obsidian pour la tête, mains, pieds, os & tendons
    const darkSurfaceColor = new THREE.Color('#252E3D');
    const darkBoneColor = new THREE.Color('#303A4B');
    const darkTendonColor = new THREE.Color('#475569');

    const clonedMatCache = new Map();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.modelMeshes = [];

    rawScene.updateMatrixWorld(true);
    rawScene.traverse((obj) => {
      if (!obj.isMesh) return;
      this.modelMeshes.push(obj);

      // Résolution par ancêtre (crucial : Blender exporte les objets multi-matériaux en parent + primitives)
      let region = null;
      let cur = obj;
      while (cur && !region) {
        region = regionByMeshName.get(cur.name) || null;
        cur = cur.parent;
      }

      const kGroup = region ? mapAtlasRegionToKinetiks(region) : (classifyMeshByName(obj.name) || classifyMeshByName(obj.parent?.name));
      obj.userData.muscleKey = kGroup || null;
      obj.userData.regionLabel = region?.label || null;
      obj.userData.regionSide = region?.side || null;

      if (kGroup && groups3D[kGroup]) {
        groups3D[kGroup].meshes.push(obj);
      }

      const originals = Array.isArray(obj.material) ? obj.material : [obj.material];
      const clones = originals.map((orig) => {
        if (!orig) return orig;
        const isMuscleMat = /muscle/i.test(orig.name || '');
        const isTendonMat = /tendon|aponeurosis/i.test(orig.name || '');
        const isBoneMat = /bone|cartilage/i.test(orig.name || '');
        const cacheKey = `${orig.uuid}:${kGroup || 'ctx'}`;

        if (clonedMatCache.has(cacheKey)) {
          return clonedMatCache.get(cacheKey);
        }

        const mat = orig.clone();
        for (const mapKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
          if (mat[mapKey]) mat[mapKey].anisotropy = maxAniso;
        }

        if (kGroup && groups3D[kGroup] && isMuscleMat) {
          // Préserve normalMap 2K & roughnessMap 2K des fibres musculaires !
          mat.color = new THREE.Color('#10B981');
          mat.emissive = new THREE.Color('#10B981');
          mat.emissiveIntensity = 0.22;
          if (mat.normalScale) mat.normalScale.multiplyScalar(1.15);
          groups3D[kGroup].muscleMaterials.push(mat);
        } else if (isTendonMat) {
          mat.color = darkTendonColor.clone();
          mat.roughness = 0.58;
          mat.metalness = 0.12;
          if (kGroup && groups3D[kGroup]) {
            groups3D[kGroup].tendonMaterials.push(mat);
          }
        } else if (isBoneMat) {
          mat.color = darkBoneColor.clone();
          mat.roughness = 0.65;
          mat.metalness = 0.1;
        } else {
          // Tête, mains, pieds & surface neutre -> graphite sombre studio
          mat.color = darkSurfaceColor.clone();
          mat.roughness = 0.56;
          mat.metalness = 0.16;
        }

        clonedMatCache.set(cacheKey, mat);
        return mat;
      });

      obj.material = Array.isArray(obj.material) ? clones : clones[0];
    });

    // Calcul du cadrage exact sur la boîte englobante réelle du modèle
    const box = new THREE.Box3().setFromObject(rawScene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Recentre X/Z à 0 et pose les pieds exactement à Y = 0
    rawScene.position.x -= center.x;
    rawScene.position.z -= center.z;
    rawScene.position.y -= box.min.y;

    this.centerY = size.y * 0.51;
    this.modelRoot = rawScene;
    this.muscleGroups3D = groups3D;
    scene.add(rawScene);

    // Distance caméra optimale selon ratio largeur/hauteur du conteneur
    this._fitCameraDistance(size);

    // Socle orbital lumineux sous les pieds (Y = 0.002)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.44, 64),
      new THREE.MeshBasicMaterial({ color: '#10B981', transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.003;
    scene.add(ring);
    this.pedestalRing = ring;

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 0.258, 64),
      new THREE.MeshBasicMaterial({ color: '#9BA7BD', transparent: true, opacity: 0.18, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.002;
    scene.add(innerRing);

    this._bindInteractions(renderer.domElement);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.renderer || !this.camera || !this.container) return;
        const nw = this.container.clientWidth;
        const nh = this.container.clientHeight;
        if (nw < 40 || nh < 40) return;
        this.camera.aspect = nw / nh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(nw, nh, false);
        this._fitCameraDistance(size);
      });
      this.resizeObserver.observe(this.container);
    }
  }

  _fitCameraDistance(size) {
    if (!this.camera) return;
    const halfFov = (this.camera.fov * Math.PI) / 360;
    const distY = (size.y * 0.58) / Math.tan(halfFov);
    const distX = (size.x * 0.65) / (Math.tan(halfFov) * Math.max(0.45, this.camera.aspect));
    const best = Math.max(distY, distX);
    this.distance = best;
    this.targetDistance = best;
  }

  _bindInteractions(dom) {
    const add = (el, ev, fn, opts) => {
      el.addEventListener(ev, fn, opts);
      this.boundHandlers.push([el, ev, fn, opts]);
    };

    const onDown = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      this.isDragging = true;
      this.dragMoved = false;
      this.pointerStartX = pt.clientX;
      this.pointerStartY = pt.clientY;
      this.lastX = pt.clientX;
      this.lastY = pt.clientY;
    };

    const onMove = (e) => {
      if (!this.isDragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - this.lastX;
      const dy = pt.clientY - this.lastY;
      const tdx = Math.abs(pt.clientX - this.pointerStartX);
      const tdy = Math.abs(pt.clientY - this.pointerStartY);

      // Respecte le scroll vertical natif sur iPhone si le geste est vertical
      if (e.touches && tdy > tdx * 1.25 && tdx < 12) return;
      if (e.cancelable && tdx > 6) e.preventDefault();

      if (tdx > 5 || tdy > 5) {
        this.dragMoved = true;
        this.autoSpin = false;
      }

      this.targetTheta -= dx * 0.0115;
      this.targetPhi = Math.max(-0.28, Math.min(0.36, this.targetPhi + dy * 0.0045));
      this.lastX = pt.clientX;
      this.lastY = pt.clientY;
    };

    const onUp = (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved) {
        const pt = e.changedTouches ? e.changedTouches[0] : e;
        this._raycast(pt.clientX, pt.clientY);
      }
    };

    const onWheel = (e) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
      // Zoom molette seulement si Ctrl ou survol explicite avec pincement trackpad
      if (e.ctrlKey) {
        e.preventDefault();
        this.targetDistance = Math.max(1.4, Math.min(5.2, this.targetDistance + e.deltaY * 0.004));
      }
    };

    add(dom, 'mousedown', onDown);
    add(window, 'mousemove', onMove);
    add(window, 'mouseup', onUp);
    add(dom, 'touchstart', onDown, { passive: true });
    add(dom, 'touchmove', onMove, { passive: false });
    add(dom, 'touchend', onUp, { passive: true });
    add(dom, 'wheel', onWheel, { passive: false });
  }

  _raycast(clientX, clientY) {
    if (!this.THREE || !this.camera || !this.renderer || !this.modelMeshes.length) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new this.THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const rc = new this.THREE.Raycaster();
    rc.setFromCamera(ndc, this.camera);
    // Inclut tous les meshes pour que la tête/os/avant-plan occultent l'arrière-plan
    const hits = rc.intersectObjects(this.modelMeshes, false);
    const first = hits[0]?.object;
    const hitKey = first?.userData?.muscleKey || null;
    const regionLabel = first?.userData?.regionLabel || null;
    const regionSide = first?.userData?.regionSide || null;
    this.selectMuscle(hitKey, regionLabel, regionSide);
  }

  selectMuscle(muscleKey, regionLabel = null, regionSide = null) {
    if (this.selectedMuscle === muscleKey && !regionLabel) {
      this.selectedMuscle = null;
      this.selectedRegionLabel = null;
    } else {
      this.selectedMuscle = muscleKey;
      this.selectedRegionLabel = regionLabel
        ? `${regionLabel}${regionSide === 'left' ? ' (G)' : regionSide === 'right' ? ' (D)' : ''}`
        : null;
    }
    if (this.engineMode !== 'glb3d') {
      this._renderFallback25D();
    }
    this.onSelectMuscle(this.selectedMuscle, this.selectedRegionLabel);
  }

  setView(preset) {
    if (preset === 'front') {
      this.autoSpin = false;
      this.targetTheta = 0;
      this.targetPhi = 0.04;
    } else if (preset === 'back') {
      this.autoSpin = false;
      this.targetTheta = Math.PI;
      this.targetPhi = 0.04;
    } else if (preset === 'threeQuarter') {
      this.autoSpin = false;
      this.targetTheta = 0.55;
      this.targetPhi = 0.06;
    } else if (preset === 'toggleSpin') {
      this.autoSpin = !this.autoSpin;
    }
    return this.autoSpin;
  }

  zoom(factor) {
    this.targetDistance = Math.max(1.35, Math.min(5.2, this.targetDistance * factor));
  }

  updateData(heatmapData, instant = false) {
    this.currentData = heatmapData;
    if (this.engineMode !== 'glb3d') {
      this._renderFallback25D();
      return;
    }
    if (!this.muscleGroups3D || !heatmapData) return;

    const muscles = heatmapData.muscles || {};
    for (const [key, grp] of Object.entries(this.muscleGroups3D)) {
      const m = muscles[key];
      const hex = m?.color || '#10B981';
      const glow = m?.glowIntensity ?? 0.22;
      grp.targetColor.set(hex);
      grp.targetEmissive.set(hex);
      grp.targetEmissiveIntensity = glow;

      if (instant) {
        for (const mat of grp.muscleMaterials) {
          mat.color.copy(grp.targetColor);
          mat.emissive.copy(grp.targetEmissive);
          mat.emissiveIntensity = glow;
        }
      }
    }

    if (this.pedestalRing && heatmapData.accentColor) {
      this.pedestalRing.material.color.set(heatmapData.accentColor);
    }
    if (this.ambientGlow && heatmapData.accentColor) {
      this.ambientGlow.color.set(heatmapData.accentColor);
    }
  }

  _animate() {
    if (this.disposed || this.engineMode !== 'glb3d') return;
    this.rafId = requestAnimationFrame(() => this._animate());

    this.clockTime += 0.016;
    if (this.autoSpin && !this.isDragging) {
      this.targetTheta += 0.006;
    }

    this.theta += (this.targetTheta - this.theta) * 0.1;
    this.phi += (this.targetPhi - this.phi) * 0.1;
    this.distance += (this.targetDistance - this.distance) * 0.1;

    const cx = Math.sin(this.theta) * Math.cos(this.phi) * this.distance;
    const cy = Math.sin(this.phi) * this.distance + this.centerY;
    const cz = Math.cos(this.theta) * Math.cos(this.phi) * this.distance;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, this.centerY, 0);

    const pulse = 0.5 + 0.5 * Math.sin(this.clockTime * 5.0);
    for (const [key, grp] of Object.entries(this.muscleGroups3D || {})) {
      const isSel = this.selectedMuscle === key;
      const isDimmed = Boolean(this.selectedMuscle && !isSel);
      const targetIntensity = isSel
        ? grp.targetEmissiveIntensity + 0.34 + pulse * 0.22
        : isDimmed
          ? 0.05
          : grp.targetEmissiveIntensity;

      for (const mat of grp.muscleMaterials) {
        if (isDimmed) {
          mat.color.lerp(new this.THREE.Color('#1F2937'), 0.08);
        } else {
          mat.color.lerp(grp.targetColor, 0.09);
        }
        mat.emissive.lerp(grp.targetEmissive, 0.09);
        mat.emissiveIntensity += (targetIntensity - mat.emissiveIntensity) * 0.12;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  _renderFallback25D() {
    if (!this.container) return;
    this.container.innerHTML = render25DPlaceholderSVG(this.currentData, this.selectedMuscle);
    this.container.querySelectorAll('[data-ec-muscle]').forEach((g) => {
      g.addEventListener('click', () => this.selectMuscle(g.dataset.ecMuscle));
    });
  }

  _cleanupWebGL() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    if (this.resizeObserver) this.resizeObserver.disconnect();
    this.resizeObserver = null;
    for (const [el, ev, fn, opts] of this.boundHandlers) {
      el.removeEventListener(ev, fn, opts);
    }
    this.boundHandlers = [];
    if (this.envTarget) {
      this.envTarget.dispose();
      this.envTarget = null;
    }
    if (this.modelRoot) {
      this.modelRoot.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.geometry?.dispose?.();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          for (const v of Object.values(m)) {
            if (v && v.isTexture) v.dispose();
          }
          m.dispose?.();
        }
      });
      this.modelRoot = null;
    }
    this.modelMeshes = [];
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement?.remove();
      this.renderer = null;
    }
  }

  dispose() {
    this.disposed = true;
    this._cleanupWebGL();
  }
}
