// ============================================================================
// Kinetiks Pro — Moteur Anatomique 3D WebGL (Three.js ESM + Écorché Sculpté)
// - 36 chefs musculaires 3D paramétriques regroupés en 12 groupes Kinetiks Pro
// - Texture procédurale de fibres musculaires striées (Canvas2D, 0 image externe)
// - Morphing fluide des couleurs/glow (Récupération / Volume / Force)
// - Orbit tactile 360° respectant le scroll vertical iOS + Raycasting clic muscle
// - Repli automatique 2.5D SVG sculpté haute définition si WebGL indisponible
// ============================================================================

const THREE_CDN_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

let threeModulePromise = null;
function loadThree() {
  if (!threeModulePromise) {
    threeModulePromise = import(THREE_CDN_URL);
  }
  return threeModulePromise;
}

// ----------------------------------------------------------------------------
// Génération procédurale d'une texture striée de fibres musculaires (512x512)
// ----------------------------------------------------------------------------
function createMuscleFiberTexture(THREE) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Base neutre gris moyen
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Faisceaux longitudinaux + micro-stries de fibres musculaires
  for (let x = 0; x < size; x += 3) {
    const wave = Math.sin((x / size) * Math.PI * 26) * 28 + Math.sin((x / size) * Math.PI * 72) * 14;
    const v = Math.max(28, Math.min(230, Math.round(128 + wave)));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, 0, 3, size);
  }

  // Subtiles variations tendineuses aux extrémités haut/bas (v=0 et v=1)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, 'rgba(215,220,230,0.48)');
  grad.addColorStop(0.14, 'rgba(128,128,128,0.0)');
  grad.addColorStop(0.86, 'rgba(128,128,128,0.0)');
  grad.addColorStop(1.0, 'rgba(215,220,230,0.48)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

// ----------------------------------------------------------------------------
// Générateur de maillage anatomique lissé le long d'une spline 3D (Catmull-Rom)
// Permet de sculpter des ventres musculaires réalistes (fusiformes, éventails)
// ----------------------------------------------------------------------------
function createSculptedLoftGeometry(THREE, ctrlPoints, ctrlRadii, options = {}) {
  const lengthSegs = options.lengthSegs || 22;
  const radialSegs = options.radialSegs || 16;
  const capEnds = options.capEnds !== false;
  const flattenZ = options.flattenZ || 1.0;

  const curvePts = ctrlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.5);

  const rCurveX = new THREE.CatmullRomCurve3(
    ctrlRadii.map((r, i) => new THREE.Vector3(i / Math.max(1, ctrlRadii.length - 1), r[0], r[1]))
  );

  const positions = [];
  const uvs = [];
  const indices = [];

  const upRefA = new THREE.Vector3(0, 0, 1);
  const upRefB = new THREE.Vector3(1, 0, 0);
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const pos = new THREE.Vector3();

  // Anneaux le long du muscle
  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const rSample = rCurveX.getPoint(t);

    // Taper doux aux extrémités si capEnds pour un rendu tendineux naturel
    let endScale = 1.0;
    if (capEnds) {
      if (i === 0 || i === lengthSegs) endScale = 0.08;
      else if (i === 1 || i === lengthSegs - 1) endScale = 0.62;
    }

    const rx = Math.max(0.0015, rSample.y * endScale);
    const rz = Math.max(0.0015, rSample.z * endScale * flattenZ);

    const ref = Math.abs(tangent.z) < 0.85 ? upRefA : upRefB;
    normal.crossVectors(ref, tangent).normalize();
    binormal.crossVectors(tangent, normal).normalize();

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const angle = u * Math.PI * 2;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);

      pos.copy(center)
        .addScaledVector(normal, ca * rx)
        .addScaledVector(binormal, sa * rz);

      positions.push(pos.x, pos.y, pos.z);
      uvs.push(u, t);
    }
  }

  const ringStride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ----------------------------------------------------------------------------
// Définition anatomique complète (Homme athlétique 1,90 m — coordonnées normalisées)
// Corps central graphite sombre + 36 chefs musculaires sculptés (12 groupes)
// ----------------------------------------------------------------------------
function buildAnatomicalBody(THREE, fiberTexture) {
  const root = new THREE.Group();

  // Matériau graphite mat pour le squelette/fascia/tête/mains/pieds (style Tekio / Écorché studio)
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1B222E'),
    roughness: 0.56,
    metalness: 0.14,
    clearcoat: 0.22,
    clearcoatRoughness: 0.5,
    emissive: new THREE.Color('#090D14'),
    emissiveIntensity: 0.3
  });

  const jointMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#151B24'),
    roughness: 0.68,
    metalness: 0.18
  });

  const addBasePart = (pts, rads, bilateral = false, mat = baseMat, opts = {}) => {
    const sides = bilateral ? [-1, 1] : [1];
    for (const s of sides) {
      const p = bilateral ? pts.map(([x, y, z]) => [x * s, y, z]) : pts;
      const mesh = new THREE.Mesh(createSculptedLoftGeometry(THREE, p, rads, opts), mat);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.userData = { isBase: true };
      root.add(mesh);
    }
  };

  // --- 1. TÊTE SCULPTÉE (crâne, mâchoire, cou, oreilles) ---
  addBasePart(
    [[0, 0.935, -0.005], [0, 0.875, 0.006], [0, 0.80, 0.020], [0, 0.735, 0.024], [0, 0.695, 0.010]],
    [[0.024, 0.028], [0.072, 0.090], [0.068, 0.088], [0.052, 0.074], [0.024, 0.036]],
    false, baseMat, { lengthSegs: 20, radialSegs: 20 }
  );
  // Arcade sourcilière / nez subtil
  const brow = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 12), baseMat);
  brow.scale.set(1.06, 0.52, 0.75);
  brow.position.set(0, 0.82, 0.044);
  root.add(brow);
  // Oreilles discrètes
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), jointMat);
    ear.scale.set(0.45, 1.35, 0.75);
    ear.position.set(0.070 * s, 0.805, -0.004);
    root.add(ear);
  }
  // Cou + tendons sterno-cléido-mastoïdiens
  addBasePart(
    [[0, 0.715, -0.008], [0, 0.64, -0.006], [0, 0.565, -0.002]],
    [[0.046, 0.048], [0.050, 0.052], [0.074, 0.066]],
    false, baseMat, { capEnds: false }
  );
  addBasePart(
    [[0.034, 0.70, -0.015], [0.028, 0.635, 0.022], [0.012, 0.575, 0.048]],
    [[0.010, 0.010], [0.013, 0.013], [0.009, 0.009]],
    true, jointMat
  );

  // --- 2. CAGE THORACIQUE, TRONC & BASSIN (fascia interne sans aucun jour) ---
  addBasePart(
    [[0, 0.575, -0.012], [0, 0.46, -0.004], [0, 0.32, -0.008], [0, 0.17, -0.004], [0, 0.04, -0.006], [0, -0.065, -0.008]],
    [[0.158, 0.088], [0.162, 0.104], [0.132, 0.092], [0.122, 0.086], [0.134, 0.088], [0.092, 0.070]],
    false, baseMat, { lengthSegs: 26, radialSegs: 22 }
  );
  // Clavicules apparentes (relief studio)
  addBasePart(
    [[0.012, 0.558, 0.072], [0.095, 0.562, 0.064], [0.175, 0.565, 0.016]],
    [[0.011, 0.009], [0.012, 0.010], [0.013, 0.011]],
    true, jointMat
  );

  // --- 3. ÂME INTERNE DES BRAS, COUDES & MAINS ---
  addBasePart(
    [[0.195, 0.52, -0.005], [0.238, 0.42, -0.002], [0.264, 0.28, -0.002], [0.282, 0.165, 0.0]],
    [[0.036, 0.036], [0.040, 0.038], [0.035, 0.034], [0.030, 0.028]],
    true, jointMat, { capEnds: false }
  );
  addBasePart(
    [[0.282, 0.17, 0.0], [0.312, 0.06, 0.014], [0.344, -0.075, 0.022]],
    [[0.028, 0.026], [0.028, 0.026], [0.019, 0.015]],
    true, jointMat, { capEnds: false }
  );
  // Mains sculptées (paume + doigts fuselés)
  addBasePart(
    [[0.345, -0.075, 0.022], [0.362, -0.132, 0.026], [0.369, -0.205, 0.020]],
    [[0.020, 0.012], [0.029, 0.014], [0.018, 0.007]],
    true, baseMat
  );
  // Pouce
  addBasePart(
    [[0.342, -0.098, 0.030], [0.336, -0.135, 0.046], [0.338, -0.162, 0.052]],
    [[0.009, 0.008], [0.008, 0.008], [0.005, 0.005]],
    true, baseMat
  );

  // --- 4. ÂME INTERNE DES CUISSES, GENOUX, TIBIAS & PIEDS ---
  addBasePart(
    [[0.098, -0.02, -0.004], [0.108, -0.24, 0.0], [0.108, -0.48, 0.006]],
    [[0.072, 0.068], [0.064, 0.064], [0.046, 0.048]],
    true, jointMat, { capEnds: false }
  );
  // Rotules sculptées (détail anatomique fort)
  for (const s of [-1, 1]) {
    const patella = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), baseMat);
    patella.scale.set(0.95, 1.15, 0.65);
    patella.position.set(0.106 * s, -0.495, 0.046);
    root.add(patella);
  }
  // Tibia / cheville
  addBasePart(
    [[0.108, -0.48, 0.006], [0.108, -0.66, 0.004], [0.108, -0.865, -0.002]],
    [[0.044, 0.046], [0.036, 0.040], [0.027, 0.030]],
    true, baseMat, { capEnds: false }
  );
  // Pieds sculptés
  addBasePart(
    [[0.108, -0.875, -0.024], [0.112, -0.902, 0.042], [0.118, -0.912, 0.118]],
    [[0.028, 0.024], [0.037, 0.020], [0.034, 0.011]],
    true, baseMat
  );

  // --- 5. MATÉRIAUX PAR GROUPE MUSCULAIRE (12 groupes, transitions animées) ---
  const muscleGroups3D = {};
  const muscleKeys = [
    'chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes',
    'biceps', 'triceps', 'traps', 'abs', 'calves', 'forearms'
  ];

  for (const key of muscleKeys) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#10B981'),
      emissive: new THREE.Color('#10B981'),
      emissiveIntensity: 0.24,
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.32,
      clearcoatRoughness: 0.35,
      bumpMap: fiberTexture,
      bumpScale: 0.0085
    });
    muscleGroups3D[key] = {
      key,
      material: mat,
      meshes: [],
      targetColor: new THREE.Color('#10B981'),
      targetEmissive: new THREE.Color('#10B981'),
      targetEmissiveIntensity: 0.24
    };
  }

  const addMuscle = (groupKey, pts, rads, bilateral = true, opts = {}) => {
    const grp = muscleGroups3D[groupKey];
    const sides = bilateral ? [-1, 1] : [1];
    for (const s of sides) {
      const p = bilateral ? pts.map(([x, y, z]) => [x * s, y, z]) : pts;
      const geo = createSculptedLoftGeometry(THREE, p, rads, { lengthSegs: 20, radialSegs: 16, ...opts });
      const mesh = new THREE.Mesh(geo, grp.material);
      mesh.userData = { muscleKey: groupKey, side: s < 0 ? 'left' : 'right' };
      root.add(mesh);
      grp.meshes.push(mesh);
    }
  };

  // === PECTORAUX (Faisceau claviculaire + Faisceau sternocostal en éventail) ===
  addMuscle('chest',
    [[0.015, 0.515, 0.094], [0.082, 0.502, 0.114], [0.152, 0.515, 0.082], [0.195, 0.510, 0.036]],
    [[0.022, 0.014], [0.044, 0.028], [0.036, 0.024], [0.014, 0.012]]
  );
  addMuscle('chest',
    [[0.016, 0.422, 0.100], [0.088, 0.428, 0.124], [0.152, 0.456, 0.090], [0.194, 0.494, 0.038]],
    [[0.026, 0.016], [0.054, 0.032], [0.044, 0.026], [0.015, 0.012]]
  );
  // Bas pecs contour net
  addMuscle('chest',
    [[0.022, 0.382, 0.096], [0.092, 0.390, 0.112], [0.150, 0.428, 0.082]],
    [[0.016, 0.012], [0.032, 0.022], [0.024, 0.016]]
  );

  // === ÉPAULES (Deltoïdes : antérieur, latéral, postérieur en goutte d'eau) ===
  addMuscle('shoulders',
    [[0.162, 0.562, 0.028], [0.220, 0.512, 0.040], [0.238, 0.442, 0.018], [0.232, 0.368, 0.008]],
    [[0.018, 0.016], [0.038, 0.035], [0.034, 0.030], [0.012, 0.012]]
  );
  addMuscle('shoulders',
    [[0.178, 0.572, -0.012], [0.238, 0.512, -0.010], [0.248, 0.442, -0.008], [0.238, 0.366, -0.004]],
    [[0.020, 0.018], [0.043, 0.040], [0.036, 0.032], [0.014, 0.012]]
  );
  addMuscle('shoulders',
    [[0.152, 0.552, -0.068], [0.214, 0.502, -0.058], [0.234, 0.440, -0.036], [0.232, 0.376, -0.016]],
    [[0.016, 0.014], [0.036, 0.030], [0.030, 0.025], [0.012, 0.010]]
  );

  // === TRAPÈZES (Collier supérieur + losange moyen/inférieur) ===
  addMuscle('traps',
    [[0.038, 0.652, -0.042], [0.095, 0.594, -0.046], [0.168, 0.566, -0.022]],
    [[0.020, 0.018], [0.038, 0.032], [0.022, 0.018]]
  );
  addMuscle('traps',
    [[0.014, 0.592, -0.084], [0.066, 0.486, -0.104], [0.046, 0.362, -0.094], [0.010, 0.250, -0.076]],
    [[0.018, 0.014], [0.048, 0.025], [0.036, 0.020], [0.012, 0.010]]
  );

  // === DOS / DORSAUX (Grand dorsal en V + Grand rond + Érecteurs spinaux) ===
  addMuscle('back',
    [[0.186, 0.462, -0.044], [0.170, 0.366, -0.078], [0.132, 0.244, -0.088], [0.068, 0.118, -0.078]],
    [[0.022, 0.018], [0.056, 0.033], [0.054, 0.028], [0.024, 0.014]]
  );
  // Infraspinatus / Teres major
  addMuscle('back',
    [[0.084, 0.495, -0.094], [0.145, 0.468, -0.082], [0.194, 0.456, -0.046]],
    [[0.024, 0.018], [0.038, 0.024], [0.020, 0.016]]
  );
  // Érecteurs du rachis (colonnes lombaires)
  addMuscle('back',
    [[0.036, 0.335, -0.086], [0.040, 0.200, -0.090], [0.035, 0.068, -0.082]],
    [[0.020, 0.016], [0.027, 0.021], [0.022, 0.016]]
  );

  // === ABDOMINAUX & OBLIQUES (Grand droit 8-pack sculpté + Obliques externes) ===
  const absPads = [
    [0.352, 0.286, 0.035, 0.106],
    [0.278, 0.210, 0.035, 0.112],
    [0.202, 0.132, 0.033, 0.110],
    [0.124, 0.008, 0.029, 0.104]
  ];
  for (const [y1, y2, w, zPeak] of absPads) {
    addMuscle('abs',
      [[0.038, y1, zPeak - 0.010], [0.040, (y1 + y2) / 2, zPeak], [0.034, y2, zPeak - 0.012]],
      [[0.022, 0.010], [w, 0.019], [0.018, 0.010]],
      true, { lengthSegs: 12, radialSegs: 12 }
    );
  }
  // Obliques externes + Dentelés
  addMuscle('abs',
    [[0.130, 0.355, 0.044], [0.134, 0.225, 0.052], [0.134, 0.104, 0.048], [0.116, 0.006, 0.044]],
    [[0.018, 0.026], [0.030, 0.046], [0.030, 0.044], [0.018, 0.026]]
  );

  // === BICEPS (Chef long + Chef court + Brachial) ===
  addMuscle('biceps',
    [[0.232, 0.432, 0.024], [0.258, 0.328, 0.035], [0.276, 0.228, 0.024], [0.284, 0.168, 0.012]],
    [[0.016, 0.016], [0.034, 0.033], [0.026, 0.024], [0.012, 0.012]]
  );
  addMuscle('biceps',
    [[0.214, 0.422, 0.020], [0.242, 0.325, 0.026], [0.268, 0.224, 0.018]],
    [[0.014, 0.014], [0.026, 0.025], [0.016, 0.015]]
  );

  // === TRICEPS (Fer à cheval : chef latéral + chef long) ===
  addMuscle('triceps',
    [[0.234, 0.440, -0.024], [0.266, 0.348, -0.032], [0.282, 0.242, -0.024], [0.286, 0.172, -0.015]],
    [[0.018, 0.016], [0.036, 0.032], [0.026, 0.022], [0.012, 0.012]]
  );
  addMuscle('triceps',
    [[0.212, 0.448, -0.030], [0.244, 0.340, -0.038], [0.270, 0.236, -0.026], [0.282, 0.172, -0.016]],
    [[0.016, 0.016], [0.034, 0.032], [0.026, 0.024], [0.012, 0.012]]
  );

  // === AVANT-BRAS (Brachioradial + Fléchisseurs / Extenseurs) ===
  addMuscle('forearms',
    [[0.286, 0.205, 0.016], [0.314, 0.105, 0.026], [0.334, 0.012, 0.026], [0.348, -0.072, 0.024]],
    [[0.022, 0.022], [0.034, 0.030], [0.024, 0.022], [0.014, 0.012]]
  );
  addMuscle('forearms',
    [[0.284, 0.175, -0.010], [0.310, 0.088, -0.006], [0.332, -0.005, 0.008], [0.346, -0.072, 0.016]],
    [[0.020, 0.018], [0.029, 0.026], [0.022, 0.020], [0.012, 0.010]]
  );

  // === FESSIERS (Grand fessier bombé + Moyen fessier latéral) ===
  addMuscle('glutes',
    [[0.076, 0.084, -0.072], [0.088, -0.008, -0.114], [0.086, -0.102, -0.096], [0.088, -0.152, -0.056]],
    [[0.038, 0.024], [0.074, 0.054], [0.066, 0.044], [0.028, 0.018]]
  );
  addMuscle('glutes',
    [[0.128, 0.072, -0.040], [0.146, -0.005, -0.052], [0.144, -0.088, -0.038]],
    [[0.026, 0.022], [0.042, 0.036], [0.026, 0.022]]
  );

  // === QUADRICEPS (Droit fémoral + Vaste externe + Vaste interne / VMO) ===
  // Rectus femoris (central)
  addMuscle('quads',
    [[0.096, -0.012, 0.056], [0.108, -0.220, 0.092], [0.110, -0.392, 0.070], [0.106, -0.474, 0.044]],
    [[0.024, 0.022], [0.044, 0.040], [0.034, 0.030], [0.015, 0.014]]
  );
  // Vastus lateralis (galbe externe puissant)
  addMuscle('quads',
    [[0.140, -0.035, 0.016], [0.158, -0.232, 0.028], [0.146, -0.394, 0.024], [0.126, -0.478, 0.016]],
    [[0.028, 0.032], [0.048, 0.056], [0.040, 0.046], [0.016, 0.018]]
  );
  // Vastus medialis (goutte VMO au-dessus du genou interne)
  addMuscle('quads',
    [[0.066, -0.112, 0.026], [0.070, -0.282, 0.044], [0.076, -0.412, 0.050], [0.092, -0.478, 0.032]],
    [[0.018, 0.020], [0.035, 0.036], [0.039, 0.036], [0.016, 0.016]]
  );

  // === ISCHIO-JAMBIERS (Biceps fémoral + Semi-tendineux) ===
  addMuscle('hamstrings',
    [[0.120, -0.102, -0.048], [0.132, -0.272, -0.066], [0.130, -0.422, -0.048], [0.122, -0.502, -0.026]],
    [[0.028, 0.026], [0.042, 0.044], [0.032, 0.032], [0.014, 0.014]]
  );
  addMuscle('hamstrings',
    [[0.072, -0.102, -0.048], [0.076, -0.272, -0.064], [0.082, -0.422, -0.046], [0.090, -0.502, -0.026]],
    [[0.026, 0.024], [0.040, 0.042], [0.030, 0.030], [0.014, 0.014]]
  );

  // === MOLLETS (Jumeaux interne & externe en diamant + Soléaire) ===
  addMuscle('calves',
    [[0.094, -0.526, -0.022], [0.086, -0.630, -0.060], [0.098, -0.742, -0.040], [0.105, -0.844, -0.022]],
    [[0.018, 0.016], [0.035, 0.038], [0.025, 0.024], [0.012, 0.012]]
  );
  addMuscle('calves',
    [[0.122, -0.526, -0.020], [0.134, -0.622, -0.056], [0.120, -0.742, -0.038], [0.110, -0.844, -0.022]],
    [[0.018, 0.016], [0.033, 0.036], [0.023, 0.022], [0.012, 0.012]]
  );

  return { root, muscleGroups3D };
}

// ----------------------------------------------------------------------------
// Socle orbital 3D lumineux sous les pieds (rappelle le plateau de la vidéo)
// ----------------------------------------------------------------------------
function buildOrbitalPedestal(THREE) {
  const group = new THREE.Group();
  group.position.y = -0.935;

  const ringOuter = new THREE.Mesh(
    new THREE.RingGeometry(0.41, 0.425, 64),
    new THREE.MeshBasicMaterial({ color: '#10B981', transparent: true, opacity: 0.34, side: THREE.DoubleSide })
  );
  ringOuter.rotation.x = -Math.PI / 2;
  group.add(ringOuter);

  const ringInner = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.268, 64),
    new THREE.MeshBasicMaterial({ color: '#9BA7BD', transparent: true, opacity: 0.16, side: THREE.DoubleSide })
  );
  ringInner.rotation.x = -Math.PI / 2;
  group.add(ringInner);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.41, 48),
    new THREE.MeshBasicMaterial({ color: '#0B1219', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.002;
  group.add(disc);

  return { group, ringOuter };
}

// ----------------------------------------------------------------------------
// Classe Contrôleur 3D (WebGL + Transitions Fluides + Repli 2.5D SVG Sculpté)
// ----------------------------------------------------------------------------
export class Anatomy3DViewer {
  constructor(container, options = {}) {
    this.container = container;
    this.onSelectMuscle = options.onSelectMuscle || (() => {});
    this.selectedMuscle = null;
    this.disposed = false;
    this.isFallback = false;

    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.bodyRoot = null;
    this.muscleGroups3D = null;
    this.pedestal = null;
    this.ambientGlowLight = null;
    this.rafId = null;

    // Caméra orbitale amortie (0 dépendance OrbitControls externe)
    this.theta = 0.0;        // 0 = Face, Math.PI = Dos
    this.targetTheta = 0.0;
    this.phi = 0.06;         // légère élévation verticale
    this.targetPhi = 0.06;
    this.distance = 2.78;
    this.targetDistance = 2.78;
    this.autoSpin = false;
    this.isDragging = false;
    this.dragMoved = false;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.clockTime = 0;

    this.currentData = null;
    this.resizeObserver = null;
    this.boundHandlers = [];
  }

  async init(initialData) {
    this.currentData = initialData;
    try {
      const THREE = await loadThree();
      if (this.disposed) return;
      this.THREE = THREE;
      this._initWebGL(THREE);
      this.updateData(initialData, true);
      this._animate();
    } catch (err) {
      if (this.disposed) return;
      console.warn('Kinetiks 3D fallback -> 2.5D Sculpted SVG:', err?.message || err);
      this.isFallback = true;
      this._render25DFallback(initialData);
    }
  }

  _initWebGL(THREE) {
    const w = Math.max(280, this.container.clientWidth || 340);
    const h = Math.max(360, this.container.clientHeight || 420);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    this.container.innerHTML = '';
    renderer.domElement.className = 'anatomy-3d-canvas';
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 20);
    camera.position.set(0, 0.06, this.distance);
    this.camera = camera;

    // Éclairage studio 3 points + rim-light pour sculpter le relief musculaire
    const hemi = new THREE.HemisphereLight('#DCE8FF', '#090C12', 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.05);
    keyLight.position.set(2.2, 3.0, 2.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#93C5FD', 0.85);
    fillLight.position.set(-2.6, 1.2, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#E2E8F0', 1.45);
    rimLight.position.set(0.0, 2.2, -3.2);
    scene.add(rimLight);

    const glowLight = new THREE.PointLight('#10B981', 1.35, 5.5);
    glowLight.position.set(0, -0.35, 1.35);
    scene.add(glowLight);
    this.ambientGlowLight = glowLight;

    // Corps anatomique 3D sculpté
    const fiberTex = createMuscleFiberTexture(THREE);
    const { root, muscleGroups3D } = buildAnatomicalBody(THREE, fiberTex);
    this.bodyRoot = root;
    this.muscleGroups3D = muscleGroups3D;
    scene.add(root);

    // Socle orbital lumineux
    const ped = buildOrbitalPedestal(THREE);
    this.pedestal = ped;
    scene.add(ped.group);

    this._bindInteractions(renderer.domElement);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this._handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  _handleResize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 40 || h < 40) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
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
      const totalDx = Math.abs(pt.clientX - this.pointerStartX);
      const totalDy = Math.abs(pt.clientY - this.pointerStartY);

      // Sur iPhone, laisser passer le scroll vertical si geste surtout vertical
      if (e.touches && totalDy > totalDx * 1.25 && totalDx < 12) {
        return;
      }
      if (e.cancelable && totalDx > 6) e.preventDefault();

      if (totalDx > 5 || totalDy > 5) {
        this.dragMoved = true;
        this.autoSpin = false;
      }

      this.targetTheta -= dx * 0.0115;
      this.targetPhi = Math.max(-0.26, Math.min(0.32, this.targetPhi + dy * 0.0045));
      this.lastX = pt.clientX;
      this.lastY = pt.clientY;
    };

    const onUp = (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved) {
        const pt = e.changedTouches ? e.changedTouches[0] : e;
        this._raycastMuscle(pt.clientX, pt.clientY);
      }
    };

    add(dom, 'mousedown', onDown);
    add(window, 'mousemove', onMove);
    add(window, 'mouseup', onUp);
    add(dom, 'touchstart', onDown, { passive: true });
    add(dom, 'touchmove', onMove, { passive: false });
    add(dom, 'touchend', onUp, { passive: true });
  }

  _raycastMuscle(clientX, clientY) {
    if (!this.THREE || !this.camera || !this.renderer || !this.muscleGroups3D) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new this.THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new this.THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);

    const allMuscleMeshes = [];
    for (const g of Object.values(this.muscleGroups3D)) {
      allMuscleMeshes.push(...g.meshes);
    }

    const hits = raycaster.intersectObjects(allMuscleMeshes, false);
    if (hits.length > 0) {
      const hitKey = hits[0].object.userData?.muscleKey;
      if (hitKey) {
        this.selectMuscle(hitKey);
        return;
      }
    }
    this.selectMuscle(null);
  }

  selectMuscle(muscleKey) {
    this.selectedMuscle = this.selectedMuscle === muscleKey ? null : muscleKey;
    if (this.isFallback && this.currentData) {
      this._render25DFallback(this.currentData);
    }
    this.onSelectMuscle(this.selectedMuscle);
  }

  setView(preset) {
    if (preset === 'front') {
      this.autoSpin = false;
      this.targetTheta = 0;
      this.targetPhi = 0.05;
    } else if (preset === 'back') {
      this.autoSpin = false;
      this.targetTheta = Math.PI;
      this.targetPhi = 0.05;
    } else if (preset === 'threeQuarter') {
      this.autoSpin = false;
      this.targetTheta = 0.62;
      this.targetPhi = 0.08;
    } else if (preset === 'toggleSpin') {
      this.autoSpin = !this.autoSpin;
    }
    return this.autoSpin;
  }

  // Met à jour les couleurs cibles avec interpolation fluide (morphing style vidéo)
  updateData(heatmapData, instant = false) {
    this.currentData = heatmapData;
    if (this.isFallback) {
      this._render25DFallback(heatmapData);
      return;
    }
    if (!this.THREE || !this.muscleGroups3D || !heatmapData) return;

    const THREE = this.THREE;
    const muscles = heatmapData.muscles || {};
    for (const [key, grp] of Object.entries(this.muscleGroups3D)) {
      const m = muscles[key];
      const hex = m?.color || '#253042';
      const glow = m?.glowIntensity ?? 0.24;
      grp.targetColor.set(hex);
      grp.targetEmissive.set(hex);
      grp.targetEmissiveIntensity = glow;

      if (instant) {
        grp.material.color.copy(grp.targetColor);
        grp.material.emissive.copy(grp.targetEmissive);
        grp.material.emissiveIntensity = glow;
      }
    }

    if (this.pedestal && heatmapData.accentColor) {
      this.pedestal.ringOuter.material.color.set(heatmapData.accentColor);
    }
    if (this.ambientGlowLight && heatmapData.accentColor) {
      this.ambientGlowLight.color.set(heatmapData.accentColor);
    }
  }

  _animate() {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._animate());

    this.clockTime += 0.016;
    if (this.autoSpin && !this.isDragging) {
      this.targetTheta += 0.0065;
    }

    // Damping fluide caméra
    this.theta += (this.targetTheta - this.theta) * 0.1;
    this.phi += (this.targetPhi - this.phi) * 0.1;
    this.distance += (this.targetDistance - this.distance) * 0.1;

    const cx = Math.sin(this.theta) * Math.cos(this.phi) * this.distance;
    const cy = Math.sin(this.phi) * this.distance + 0.04;
    const cz = Math.cos(this.theta) * Math.cos(this.phi) * this.distance;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 0.01, 0);

    // Respiration subtile du torse + morphing couleur/glow 60fps
    if (this.bodyRoot) {
      this.bodyRoot.position.y = Math.sin(this.clockTime * 1.4) * 0.004;
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.clockTime * 5.2);
    for (const [key, grp] of Object.entries(this.muscleGroups3D)) {
      grp.material.color.lerp(grp.targetColor, 0.09);
      grp.material.emissive.lerp(grp.targetEmissive, 0.09);

      const isSel = this.selectedMuscle === key;
      const targetIntensity = isSel
        ? grp.targetEmissiveIntensity + 0.35 + pulse * 0.25
        : this.selectedMuscle
          ? grp.targetEmissiveIntensity * 0.42
          : grp.targetEmissiveIntensity;

      grp.material.emissiveIntensity += (targetIntensity - grp.material.emissiveIntensity) * 0.12;
    }

    this.renderer.render(this.scene, this.camera);
  }

  // Repli 2.5D anatomique sculpté avec dégradés sphériques & halo si WebGL absent
  _render25DFallback(data) {
    const m = data?.muscles || {};
    const c = (k) => m[k]?.color || '#253042';
    const selCls = (k) => (this.selectedMuscle === k ? 'is-selected' : '');

    this.container.innerHTML = `
      <div class="anatomy-25d-fallback">
        <div class="anatomy-figure">
          <div class="anatomy-figure-label">Face · 2.5D</div>
          <svg class="anatomy-svg" viewBox="0 0 200 380" aria-label="Anatomie face">
            <defs>
              <radialGradient id="g-body-dark" cx="45%" cy="30%" r="70%">
                <stop offset="0%" stop-color="#2D3748"/>
                <stop offset="100%" stop-color="#0F141D"/>
              </radialGradient>
              <filter id="f-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.6" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>
            <ellipse cx="100" cy="28" rx="16" ry="21" fill="url(#g-body-dark)"/>
            <path d="M90,48 L110,48 L112,62 L88,62 Z" fill="url(#g-body-dark)"/>
            <path class="muscle-shape ${selCls('traps')}" data-m25="traps" fill="${c('traps')}" d="M72,62 C82,53 90,50 100,50 C110,50 118,53 128,62 L118,72 L82,72 Z"/>
            <path class="muscle-shape ${selCls('shoulders')}" data-m25="shoulders" fill="${c('shoulders')}" filter="url(#f-glow)" d="M48,74 C50,60 64,58 74,66 L71,92 C58,96 47,87 48,74 Z"/>
            <path class="muscle-shape ${selCls('shoulders')}" data-m25="shoulders" fill="${c('shoulders')}" filter="url(#f-glow)" d="M152,74 C150,60 136,58 126,66 L129,92 C142,96 153,87 152,74 Z"/>
            <path class="muscle-shape ${selCls('chest')}" data-m25="chest" fill="${c('chest')}" filter="url(#f-glow)" d="M73,70 C84,68 95,69 99,74 L99,108 C86,112 72,104 69,92 Z"/>
            <path class="muscle-shape ${selCls('chest')}" data-m25="chest" fill="${c('chest')}" filter="url(#f-glow)" d="M127,70 C116,68 105,69 101,74 L101,108 C114,112 128,104 131,92 Z"/>
            <path class="muscle-shape ${selCls('biceps')}" data-m25="biceps" fill="${c('biceps')}" d="M47,94 C55,90 64,95 65,106 L59,140 C50,141 44,132 45,118 Z"/>
            <path class="muscle-shape ${selCls('biceps')}" data-m25="biceps" fill="${c('biceps')}" d="M153,94 C145,90 136,95 135,106 L141,140 C150,141 156,132 155,118 Z"/>
            <path class="muscle-shape ${selCls('forearms')}" data-m25="forearms" fill="${c('forearms')}" d="M45,142 L59,143 L52,190 L40,187 Z"/>
            <path class="muscle-shape ${selCls('forearms')}" data-m25="forearms" fill="${c('forearms')}" d="M155,142 L141,143 L148,190 L160,187 Z"/>
            <path class="muscle-shape ${selCls('abs')}" data-m25="abs" fill="${c('abs')}" d="M78,112 L122,112 L117,178 L100,189 L83,178 Z"/>
            <path class="muscle-shape ${selCls('quads')}" data-m25="quads" fill="${c('quads')}" filter="url(#f-glow)" d="M67,185 C80,186 91,192 98,198 L95,274 L72,275 C62,248 61,214 67,185 Z"/>
            <path class="muscle-shape ${selCls('quads')}" data-m25="quads" fill="${c('quads')}" filter="url(#f-glow)" d="M133,185 C120,186 109,192 102,198 L105,274 L128,275 C138,248 139,214 133,185 Z"/>
            <path class="muscle-shape ${selCls('calves')}" data-m25="calves" fill="${c('calves')}" d="M72,290 L94,290 L89,356 L76,356 C68,334 68,310 72,290 Z"/>
            <path class="muscle-shape ${selCls('calves')}" data-m25="calves" fill="${c('calves')}" d="M128,290 L106,290 L111,356 L124,356 C132,334 132,310 128,290 Z"/>
          </svg>
        </div>
        <div class="anatomy-figure">
          <div class="anatomy-figure-label">Dos · 2.5D</div>
          <svg class="anatomy-svg" viewBox="0 0 200 380" aria-label="Anatomie dos">
            <ellipse cx="100" cy="28" rx="16" ry="21" fill="url(#g-body-dark)"/>
            <path class="muscle-shape ${selCls('traps')}" data-m25="traps" fill="${c('traps')}" d="M84,50 L116,50 L132,68 L100,112 L68,68 Z"/>
            <path class="muscle-shape ${selCls('shoulders')}" data-m25="shoulders" fill="${c('shoulders')}" d="M48,74 C50,60 63,58 72,68 L70,92 C58,95 47,87 48,74 Z"/>
            <path class="muscle-shape ${selCls('shoulders')}" data-m25="shoulders" fill="${c('shoulders')}" d="M152,74 C150,60 137,58 128,68 L130,92 C142,95 153,87 152,74 Z"/>
            <path class="muscle-shape ${selCls('back')}" data-m25="back" fill="${c('back')}" filter="url(#f-glow)" d="M70,74 L99,112 L99,170 L77,168 C68,138 64,104 70,74 Z"/>
            <path class="muscle-shape ${selCls('back')}" data-m25="back" fill="${c('back')}" filter="url(#f-glow)" d="M130,74 L101,112 L101,170 L123,168 C132,138 136,104 130,74 Z"/>
            <path class="muscle-shape ${selCls('triceps')}" data-m25="triceps" fill="${c('triceps')}" d="M46,94 C55,91 64,95 65,106 L59,140 C50,141 44,132 45,118 Z"/>
            <path class="muscle-shape ${selCls('triceps')}" data-m25="triceps" fill="${c('triceps')}" d="M154,94 C145,91 136,95 135,106 L141,140 C150,141 156,132 155,118 Z"/>
            <path class="muscle-shape ${selCls('forearms')}" data-m25="forearms" fill="${c('forearms')}" d="M45,142 L59,143 L52,190 L40,187 Z"/>
            <path class="muscle-shape ${selCls('forearms')}" data-m25="forearms" fill="${c('forearms')}" d="M155,142 L141,143 L148,190 L160,187 Z"/>
            <path class="muscle-shape ${selCls('glutes')}" data-m25="glutes" fill="${c('glutes')}" filter="url(#f-glow)" d="M71,172 L99,172 L99,218 C82,222 69,212 68,194 Z"/>
            <path class="muscle-shape ${selCls('glutes')}" data-m25="glutes" fill="${c('glutes')}" filter="url(#f-glow)" d="M129,172 L101,172 L101,218 C118,222 131,212 132,194 Z"/>
            <path class="muscle-shape ${selCls('hamstrings')}" data-m25="hamstrings" fill="${c('hamstrings')}" d="M68,218 L98,220 L95,278 L72,278 C64,258 64,236 68,218 Z"/>
            <path class="muscle-shape ${selCls('hamstrings')}" data-m25="hamstrings" fill="${c('hamstrings')}" d="M132,218 L102,220 L105,278 L128,278 C136,258 136,236 132,218 Z"/>
            <path class="muscle-shape ${selCls('calves')}" data-m25="calves" fill="${c('calves')}" d="M71,288 L94,288 L89,356 L76,356 C67,334 66,308 71,288 Z"/>
            <path class="muscle-shape ${selCls('calves')}" data-m25="calves" fill="${c('calves')}" d="M129,288 L106,288 L111,356 L124,356 C133,334 134,308 129,288 Z"/>
          </svg>
        </div>
      </div>
    `;

    this.container.querySelectorAll('[data-m25]').forEach((node) => {
      node.addEventListener('click', () => this.selectMuscle(node.dataset.m25));
    });
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    for (const [el, ev, fn, opts] of this.boundHandlers) {
      el.removeEventListener(ev, fn, opts);
    }
    this.boundHandlers = [];
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement?.remove();
    }
  }
}
