// ============================================================================
// Kinetiks Pro — OCR Local Visbody 3D (Tesseract.js lazy-load, 0 clé API)
// Extrait les métriques par expressions régulières ciblées et renvoie un objet
// éditable pour confirmation obligatoire avant enregistrement.
// ============================================================================

const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let tesseractLoadPromise = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TESSERACT_CDN;
    s.async = true;
    s.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else reject(new Error('Tesseract.js introuvable après chargement.'));
    };
    s.onerror = () => reject(new Error('Échec de chargement de Tesseract.js (connexion requise au premier scan).'));
    document.head.appendChild(s);
  }).finally(() => {
    tesseractLoadPromise = null;
  });
  return tesseractLoadPromise;
}

export async function runVisbodyOcr(imageFile, onProgress = () => {}) {
  onProgress(5, 'Chargement du moteur OCR local Tesseract.js…');
  const Tesseract = await loadTesseract();

  onProgress(15, 'Initialisation OCR (local dans le navigateur)…');
  const result = await Tesseract.recognize(imageFile, 'eng+fra', {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        const pct = Math.min(95, Math.round(25 + m.progress * 70));
        onProgress(pct, `Lecture optique du rapport Visbody… ${pct} %`);
      } else if (m.status) {
        onProgress(20, `Préparation OCR (${m.status})…`);
      }
    }
  });

  onProgress(100, 'Extraction déterministe des métriques terminée.');
  const rawText = result?.data?.text || '';
  const extracted = parseVisbodyOcrText(rawText);
  return { rawText, extracted };
}

function toFloat(str) {
  if (str === null || str === undefined) return null;
  const cleaned = String(str)
    .replace(/\s+/g, '')
    .replace(',', '.')
    .replace(/[^\d.]/g, '');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : null;
}

function findMetric(text, patterns, minVal, maxVal) {
  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const val = toFloat(m[1]);
      if (val !== null && val >= minVal && val <= maxVal) {
        return val;
      }
    }
  }
  return null;
}

export function parseVisbodyOcrText(rawText) {
  const text = String(rawText || '')
    .replace(/\r/g, '\n')
    .replace(/[|]/g, ' ');

  // Date & heure (YYYY-MM-DD ou DD/MM/YYYY)
  let date = null;
  const isoDate = text.match(/\b(20\d{2})[-/.](\d{2})[-/.](\d{2})\b/);
  const frDate = text.match(/\b(\d{2})[-/.](\d{2})[-/.](20\d{2})\b/);
  if (isoDate) date = `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
  else if (frDate) date = `${frDate[3]}-${frDate[2]}-${frDate[1]}`;

  const timeMatch = text.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/);
  const time = timeMatch ? `${String(timeMatch[1]).padStart(2, '0')}:${timeMatch[2]}` : '';

  const score = findMetric(text, [
    /(?:body\s*score|score\s*corporel|score)\D{0,18}(\d{2,3})\b/i
  ], 30, 100);

  const weight = findMetric(text, [
    /(?:weight|poids)\D{0,22}(\d{2,3}[.,]\d)/i,
    /(?:weight|poids)\D{0,16}(\d{2,3})\s*kg/i
  ], 40, 250);

  const smm = findMetric(text, [
    /(?:skeletal\s*muscle\s*mass|smm|masse\s*musculaire\s*squelettique)\D{0,24}(\d{2}[.,]\d)/i
  ], 15, 90);

  const ffm = findMetric(text, [
    /(?:fat\s*free\s*mass|ffm|masse\s*hors\s*graisse)\D{0,24}(\d{2,3}[.,]\d)/i
  ], 30, 150);

  const leanMass = findMetric(text, [
    /(?:lean\s*body\s*mass|lean\s*mass|masse\s*maigre)\D{0,24}(\d{2,3}[.,]\d)/i
  ], 30, 150);

  const fatMass = findMetric(text, [
    /(?:body\s*fat\s*mass|fat\s*mass|masse\s*grasse)\D{0,24}(\d{1,2}[.,]\d)/i
  ], 3, 120);

  const bfp = findMetric(text, [
    /(?:body\s*fat\s*percentage|bfp|pbf|pourcentage\s*de\s*graisse)\D{0,24}(\d{1,2}[.,]\d)\s*%?/i
  ], 4, 65);

  const bmi = findMetric(text, [
    /(?:bmi|imc)\D{0,18}(\d{2}[.,]\d)/i
  ], 14, 65);

  const whr = findMetric(text, [
    /(?:waist[\s-]*hip\s*ratio|whr|rapport\s*taille[\s/-]*hanche)\D{0,20}(0[.,]\d{2}|1[.,]\d{2})/i
  ], 0.55, 1.5);

  const visceralFat = findMetric(text, [
    /(?:visceral\s*fat(?:\s*level|\s*grade|\s*index)?|graisse\s*visc[eé]rale)\D{0,22}(\d{1,2}(?:[.,]\d)?)/i
  ], 1, 40);

  const bmr = findMetric(text, [
    /(?:basal\s*metabolic\s*rate|basal\s*metabolism|bmr|m[eé]tabolisme\s*de\s*base)\D{0,24}(\d\s?\d{3}(?:[.,]\d)?)/i
  ], 1000, 4500);

  const tbw = findMetric(text, [
    /(?:total\s*body\s*water|tbw|eau\s*corporelle\s*totale|eau\s*totale)\D{0,24}(\d{2}[.,]\d)/i
  ], 20, 110);

  const icw = findMetric(text, [
    /(?:intracellular\s*water|icw|eau\s*intracellulaire)\D{0,24}(\d{2}[.,]\d)/i
  ], 10, 75);

  const ecw = findMetric(text, [
    /(?:extracellular\s*water|ecw|eau\s*extracellulaire)\D{0,24}(\d{2}[.,]\d)/i
  ], 8, 50);

  const ecwRatio = findMetric(text, [
    /(?:ecw\s*\/\s*tbw|ecw\s*ratio|ratio\s*ecw)\D{0,20}(0[.,]\d{3})/i
  ], 0.30, 0.45);

  const leftArm = findMetric(text, [
    /(?:left\s*arm|bras\s*gauche)\D{0,24}(\d[.,]\d{1,2})/i
  ], 1.5, 15);

  const rightArm = findMetric(text, [
    /(?:right\s*arm|bras\s*droit)\D{0,24}(\d[.,]\d{1,2})/i
  ], 1.5, 15);

  const leftLeg = findMetric(text, [
    /(?:left\s*leg|jambe\s*gauche)\D{0,24}(\d{1,2}[.,]\d{1,2})/i
  ], 4, 30);

  const rightLeg = findMetric(text, [
    /(?:right\s*leg|jambe\s*droite)\D{0,24}(\d{1,2}[.,]\d{1,2})/i
  ], 4, 30);

  // Dérivations déterministes si certaines valeurs manquent à l'OCR
  const resolvedFfm = ffm ?? (weight && fatMass ? Math.round((weight - fatMass) * 10) / 10 : null);
  const resolvedFatMass = fatMass ?? (weight && resolvedFfm ? Math.round((weight - resolvedFfm) * 10) / 10 : null);
  const resolvedBfp = bfp ?? (weight && resolvedFatMass ? Math.round((resolvedFatMass / weight) * 1000) / 10 : null);
  const resolvedTbw = tbw ?? (icw && ecw ? Math.round((icw + ecw) * 10) / 10 : null);
  const resolvedEcwRatio = ecwRatio ?? (ecw && resolvedTbw ? Math.round((ecw / resolvedTbw) * 1000) / 1000 : null);

  const fields = {
    date,
    time,
    score,
    weight,
    ffm: resolvedFfm,
    leanMass,
    smm,
    fatMass: resolvedFatMass,
    bfp: resolvedBfp,
    bmi,
    whr,
    visceralFat,
    bmr,
    tbw: resolvedTbw,
    icw,
    ecw,
    ecwRatio: resolvedEcwRatio,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg
  };

  const detectedCount = Object.entries(fields)
    .filter(([k, v]) => k !== 'date' && k !== 'time' && v !== null)
    .length;

  return { ...fields, detectedCount };
}
