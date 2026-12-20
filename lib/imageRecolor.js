// lib/imageRecolor.js
// Re-teinte des pixels d'une image en fonction d'un grading colorimétrique.
// 100% JS pur (pas de canvas ici) : consomme/produit des données RGBA brutes.
//
// Deux modes :
//
// 1) GRADING GLOBAL (ambiances) — `gradeRGBA(data, transform)`.
//    La transformation HSL est appliquée à CHAQUE pixel. C'est le rendu
//    attendu d'une ambiance : un sépia produit un vrai sépia (une seule
//    dominante brune, dégradés continus), pas une carte de fausses couleurs.
//
// 2) RECOLORISATION PALETTE (harmonies) — `recolorRGBA(data, mappings)`.
//    Chaque pixel reçoit un décalage HSL interpolé entre les ancres de la
//    palette. L'interpolation est douce (poids inverses à la distance RGB)
//    afin d'éviter les contours durs et les aplats de fausse couleur.

import { rgbToHsl, hslToRgb } from './colorConversions';

/** Décalage de teinte signé le plus court a->b (en °, -180..180). */
function signedHueShift(a, b) {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/**
 * Pré-calcule les décalages HSL pour chaque couleur de la palette.
 * @param {Array} mappings - liste de { rgb{r,g,b} (origine), hslOrigine{h,s,l}, hslCible{h,s,l} }
 * @returns {Array} anchors [{ r,g,b, dH, dS, dL }]
 */
export function buildAnchors(mappings) {
  return (mappings || [])
    .filter((m) => m && m.rgb && m.hslOrigine && m.hslCible)
    .map((m) => ({
      r: m.rgb.r,
      g: m.rgb.g,
      b: m.rgb.b,
      dH: signedHueShift(m.hslOrigine.h, m.hslCible.h),
      dS: m.hslCible.s - m.hslOrigine.s,
      dL: m.hslCible.l - m.hslOrigine.l,
    }));
}

/**
 * GRADING GLOBAL — applique une transformation HSL à chaque pixel.
 * @param {Uint8ClampedArray|Array} data - RGBA source (non modifié)
 * @param {(hsl:{h:number,s:number,l:number}) => {h:number,s:number,l:number}} transform
 * @returns {Uint8ClampedArray} nouveau buffer RGBA transformé
 */
export function gradeRGBA(data, transform) {
  const out = new Uint8ClampedArray(data.length);
  if (typeof transform !== 'function') {
    out.set(data);
    return out;
  }
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    const hsl = rgbToHsl({ r: data[i], g: data[i + 1], b: data[i + 2] });
    const graded = transform({ h: hsl.h, s: hsl.s, l: hsl.l });
    const rgb = hslToRgb({
      h: ((graded.h % 360) + 360) % 360,
      s: Math.max(0, Math.min(100, graded.s)),
      l: Math.max(0, Math.min(100, graded.l)),
    });
    out[i] = rgb.r;
    out[i + 1] = rgb.g;
    out[i + 2] = rgb.b;
    out[i + 3] = a;
  }
  return out;
}

/**
 * RECOLORISATION PALETTE — interpole les décalages entre ancres de palette.
 * @param {Uint8ClampedArray|Array} data - RGBA source (non modifié)
 * @param {Array} mappings - voir buildAnchors
 * @returns {Uint8ClampedArray} nouveau buffer RGBA transformé
 */
export function recolorRGBA(data, mappings) {
  const anchors = buildAnchors(mappings);
  const out = new Uint8ClampedArray(data.length);
  if (!anchors.length) {
    out.set(data);
    return out;
  }

  // Pré-calcul des vecteurs de décalage de teinte (pour une moyenne angulaire)
  const anchorVecs = anchors.map((a) => {
    const rad = (a.dH * Math.PI) / 180;
    return { x: Math.cos(rad), y: Math.sin(rad) };
  });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    // Poids doux mais concentrés sur les ancres les plus proches : on
    // mélange les 3 plus proches avec un softmax (distance), ce qui évite
    // à la fois les frontières nettes (posterisation) et la dilution des
    // décalages par toutes les ancres (qui rendrait l'effet invisible).
    const dists = anchors.map((anc) => {
      const dr = r - anc.r;
      const dg = g - anc.g;
      const db = b - anc.b;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    });
    const order = dists.map((d, idx) => [d, idx]).sort((a, b) => a[0] - b[0]).slice(0, 3);
    const dMin = order[0][0];
    const TAU = 28; // portée du mélange en unités de distance RGB
    let sumW = 0;
    let sumX = 0;
    let sumY = 0;
    let sumDS = 0;
    let sumDL = 0;
    for (const [d, k] of order) {
      const w = Math.exp(-(d - dMin) / TAU);
      sumW += w;
      sumX += anchorVecs[k].x * w;
      sumY += anchorVecs[k].y * w;
      sumDS += anchors[k].dS * w;
      sumDL += anchors[k].dL * w;
    }

    let dH = 0;
    if (sumW > 0 && (sumX !== 0 || sumY !== 0)) {
      dH = (Math.atan2(sumY / sumW, sumX / sumW) * 180) / Math.PI;
    }
    const dS = sumDS / sumW;
    const dL = sumDL / sumW;

    const hsl = rgbToHsl({ r, g, b });
    const newHsl = {
      h: ((hsl.h + dH) % 360 + 360) % 360,
      s: Math.max(0, Math.min(100, hsl.s + dS)),
      l: Math.max(0, Math.min(100, hsl.l + dL)),
    };
    const rgb = hslToRgb(newHsl);
    out[i] = rgb.r;
    out[i + 1] = rgb.g;
    out[i + 2] = rgb.b;
    out[i + 3] = a;
  }
  return out;
}
