// lib/atmospheres.js
// Transformations d'ambiance appliquées à une palette et à la photo.
// 100% JS pur : manipulation HSL, aucun serveur, aucune dépendance native.
//
// Principe : une ambiance est un GRADING global. La même fonction
// (gradeHsl) est appliquée :
//   - aux couleurs dominantes (palette affichée),
//   - à chaque pixel de la photo (aperçu avant/après).
// Les deux rendus sont donc cohérents entre eux.
//
// Règles de rendu (issues de la passe visuelle) :
//   1. AUCUN plancher de saturation sur les pixels peu saturés : un gris
//      a une teinte « arbitraire » ; lui imposer une saturation crée un
//      bruit chromatique (franges magenta/cyan). La saturation est donc
//      toujours proportionnelle à la saturation d'origine.
//   2. Les rotations de teinte sont pondérées par la chroma : un pixel
//      quasi neutre ne doit pas tourner, sinon il se colore d'un vert
//      ou d'un magenta parasite.
//   3. Le "split toning" (teinte des ombres / des hautes lumières) est
//      appliqué par zone de luminosité et reste doux.
//   4. Le sépia est un DUOTONE : la teinte est imposée (brun) et la
//      saturation aussi, sinon les couleurs neutres restent grises.

import { clamp, hslToHex } from './colorConversions';

/** Seuil de saturation sous lequel une couleur est considérée comme neutre. */
const NEUTRAL_S = 14;

/** Décalage de teinte signé le plus court a->b (en °, -180..180). */
function signedHueShift(a, b) {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/** Poids de chroma : 0 pour un gris parfait, 1 dès que la couleur est franche. */
function chromaWeight(s) {
  return Math.min(1, s / 25);
}

/** Fade/contraste appliqué à la luminosité (0 = inchangé). */
function curveL(l, { gamma = 1, gain = 1, lift = 0 } = {}) {
  const v = Math.pow(l / 100, gamma) * 100;
  return clamp(v * gain + lift, 0, 100);
}

/**
 * Teintage doux d'une zone (ombres / hautes lumières).
 * - Les pixels colorés sont rapprochés de la teinte cible.
 * - Les pixels quasi neutres reçoivent une petite dose de teinte (cast),
 *   ce qui donne la température de l'ambiance sans créer de bruit.
 */
function tintZone(hsl, hue, amount, zone) {
  if (!amount || !zone) return hsl;
  const w = amount * zone;
  const cw = chromaWeight(hsl.s);
  const dh = signedHueShift(hsl.h, hue);
  return {
    h: hsl.h + dh * w * cw,
    s: clamp(hsl.s + w * 14 * (1 - cw * 0.6), 0, 100),
    l: hsl.l,
  };
}

/**
 * Chaque ambiance définit un GRADING paramétrique.
 *
 * hueShift : ({h,s,l}) => degrés de rotation (pondérés par la chroma)
 * sat      : { factor, max } — jamais de plancher sur les neutres
 * satByHue : ({h,s,l}) => multiplicateur de saturation (ex. verts calmés)
 * lum      : { gamma, gain, lift } ou luma : ({h,s,l}) => nouvelle luminance
 * shadow   : { hue, amount } — teinte des ombres
 * highlight: { hue, amount } — teinte des hautes lumières
 * cast     : { hue, sat } — cast global sur les pixels quasi neutres
 */
export const ATMOSPHERES = [
  {
    key: 'ete',
    labelKey: 'atmoSummer',
    emoji: '☀️',
    icon: 'sun',
    descKey: 'atmoDescSummer',
    // les froids (bleu/violet) sont tirés vers l'orangé du soleil
    hueShift: ({ h }) => (h > 185 && h < 330 ? 16 : h > 55 && h < 165 ? -8 : 2),
    sat: { factor: 1.1, max: 90 },
    satByHue: ({ h }) => (h > 55 && h < 165 ? 0.92 : 1),
    lum: { gamma: 0.95, gain: 1.03, lift: 2 },
    highlight: { hue: 45, amount: 0.16 },
  },
  {
    key: 'hiver',
    labelKey: 'atmoWinter',
    emoji: '❄️',
    icon: 'cloud-snow',
    descKey: 'atmoDescWinter',
    // pas de rotation globale : c'est la désaturation + le cast bleu qui
    // donnent le froid. Les teintes chaudes sont carrément calmées.
    sat: { factor: 0.52, max: 58 },
    satByHue: ({ h }) => (h < 55 || h > 325 ? 0.45 : h > 150 && h < 250 ? 1.1 : 0.9),
    lum: { gamma: 0.98, gain: 1.02, lift: 5 },
    shadow: { hue: 212, amount: 0.2 },
    highlight: { hue: 198, amount: 0.07 },
    cast: { hue: 210, sat: 7 },
  },
  {
    key: 'nostalgie',
    labelKey: 'atmoNostalgia',
    emoji: '🎞️',
    icon: 'film',
    descKey: 'atmoDescNostalgia',
    hueShift: ({ h }) => (h > 190 && h < 300 ? 8 : 3),
    sat: { factor: 0.76, max: 76 },
    lum: { gamma: 0.9, gain: 0.93, lift: 9 },
    highlight: { hue: 42, amount: 0.2 },
  },
  {
    key: 'sepia',
    labelKey: 'atmoSepia',
    emoji: '🟤',
    icon: 'camera',
    descKey: 'atmoDescSepia',
    mode: 'sepia',
    sepia: { hue: 28, sat: 26, gamma: 0.96, gain: 0.94, lift: 4 },
  },
  {
    key: 'joie',
    labelKey: 'atmoJoy',
    emoji: '😊',
    icon: 'smile',
    descKey: 'atmoDescJoy',
    sat: { factor: 1.2, max: 88 },
    satByHue: ({ h }) => (h > 300 || h < 25 ? 0.72 : 1),
    lum: { gamma: 0.93, gain: 1.05, lift: 3 },
    highlight: { hue: 46, amount: 0.16 },
    shadow: { hue: 38, amount: 0.1 },
  },
  {
    key: 'tristesse',
    labelKey: 'atmoSadness',
    emoji: '💧',
    icon: 'cloud-rain',
    descKey: 'atmoDescSadness',
    hueShift: ({ h }) => (h < 200 ? 7 : 0),
    sat: { factor: 0.48, max: 56 },
    lum: { gamma: 1.06, gain: 0.93, lift: 1 },
    shadow: { hue: 220, amount: 0.26 },
    highlight: { hue: 210, amount: 0.12 },
  },
  {
    key: 'pastel',
    labelKey: 'atmoPastel',
    emoji: '🍭',
    icon: 'feather',
    descKey: 'atmoDescPastel',
    // AUCUNE rotation de teinte : c'est ce qui créait les franges
    // magenta/cyan dans le feuillage.
    sat: { factor: 0.56, max: 52 },
    satByHue: ({ h }) => (h > 280 || h < 20 ? 0.8 : 1),
    // courbe matte : noirs légèrement relevés, hautes lumières ouvertes,
    // mais séparation tonale conservée (pas de voile laiteux)
    luma: ({ l }) => clamp(l * 0.94 + 6, 0, 94),
    shadow: { hue: 228, amount: 0.08 },
    highlight: { hue: 40, amount: 0.09 },
  },
  {
    key: 'neon',
    labelKey: 'atmoNeon',
    emoji: '⚡',
    icon: 'zap',
    descKey: 'atmoDescNeon',
    // pas de saturation plancher (c'était le patchwork d'aplats) :
    // le néon vient du split toning cyan/magenta, pas d'une saturation
    // globale poussée jusqu'à l'écrêtage.
    sat: { factor: 0.96, max: 64 },
    // le rose des rayures et le vert du feuillage sont calmés dans les
    // hautes lumières (c'est là que l'écrêtage apparaissait) ; le bleu
    // du museau est neutralisé.
    satByHue: ({ h, l }) => {
      if (h > 285 && h < 355) return l > 55 ? 0.44 : 0.58;
      if (h > 60 && h < 160) return l > 60 ? 0.68 : 0.9;
      if (h > 210 && h < 275) return 0.66;
      return 1;
    },
    // contraste légèrement comprimé + ombres ouvertes : la végétation
    // basse ne doit pas rester bouchée.
    luma: ({ l }) => clamp(52 + (l - 52) * 0.9, 34, 76),
    // split toning volontairement discret : au-delà, il crée des franges
    // magenta/cyan sur les contours (le néon doit être un accent, pas un
    // doublage de couleur global).
    shadow: { hue: 198, amount: 0.08 },
    highlight: { hue: 316, amount: 0.06 },
  },
  {
    key: 'vintage',
    labelKey: 'atmoVintage',
    emoji: '📻',
    icon: 'radio',
    descKey: 'atmoDescVintage',
    hueShift: ({ h }) => (h > 190 && h < 300 ? 6 : 4),
    sat: { factor: 0.6, max: 56 },
    lum: { gamma: 0.9, gain: 0.92, lift: 11 },
    highlight: { hue: 38, amount: 0.22 },
  },
  {
    key: 'mystere',
    labelKey: 'atmoMystery',
    emoji: '🌑',
    icon: 'moon',
    descKey: 'atmoDescMystery',
    sat: { factor: 0.5, max: 46 },
    // les verts sont calmés (c'est eux qui donnaient la dominante olive)
    satByHue: ({ h }) =>
      h > 60 && h < 170 ? 0.5 : h > 285 && h < 350 ? 0.32 : 1,
    // la luminance descend mais reste large : les noirs étaient bouchés,
    // ce qui transformait le rendu en aplats.
    luma: ({ l }) => clamp(l * 0.82 + 12, 14, 64),
    // split toning CONTINU : bleu froid dans les ombres, ambre chaud dans
    // les hautes lumières (pas de bi-ton magenta/cyan).
    shadow: { hue: 218, amount: 0.16 },
    highlight: { hue: 34, amount: 0.12 },
    cast: { hue: 220, sat: 7 },
  },
];

/**
 * Applique une ambiance à une couleur HSL.
 * @param {{h:number,s:number,l:number}} hsl
 * @param {Object} atmo - entrée de ATMOSPHERES
 * @returns {{h:number,s:number,l:number}}
 */
export function gradeHsl(hsl, atmo) {
  if (!atmo) return { ...hsl };

  // --- SÉPIA : duotone brun, appliqué à TOUS les pixels -------------
  if (atmo.mode === 'sepia') {
    const sp = atmo.sepia;
    const l = curveL(hsl.l, sp);
    return {
      h: sp.hue,
      // la saturation est imposée : un gris devient brun, pas gris
      s: clamp(sp.sat, 0, 100),
      l,
    };
  }

  let h = hsl.h;
  let s = hsl.s;
  let l = hsl.l;

  // --- 1. Rotation de teinte, pondérée par la chroma ----------------
  if (atmo.hueShift) {
    const delta = atmo.hueShift({ h, s, l }) || 0;
    h = h + delta * chromaWeight(s);
  }

  // --- 2. Saturation (proportionnelle, sans plancher) ---------------
  if (atmo.sat) {
    s = s * (atmo.sat.factor ?? 1);
    if (atmo.satByHue) s = s * atmo.satByHue({ h, s, l });
    s = clamp(s, 0, atmo.sat.max ?? 100);
  }

  // --- 3. Luminosité -------------------------------------------------
  if (atmo.luma) {
    l = atmo.luma({ h, s, l });
  } else if (atmo.lum) {
    l = curveL(l, atmo.lum);
  }

  let out = { h: ((h % 360) + 360) % 360, s, l };

  // --- 4. Split toning : ombres / hautes lumières ---------------------
  if (atmo.shadow) {
    const zone = clamp(1 - l / 52, 0, 1);
    out = tintZone(out, atmo.shadow.hue, atmo.shadow.amount, zone);
  }
  if (atmo.highlight) {
    const zone = clamp((l - 52) / 46, 0, 1);
    out = tintZone(out, atmo.highlight.hue, atmo.highlight.amount, zone);
  }

  // --- 5. Cast global sur les pixels quasi neutres --------------------
  if (atmo.cast && hsl.s < NEUTRAL_S) {
    out = {
      h: atmo.cast.hue,
      s: clamp(atmo.cast.sat * (hsl.s / NEUTRAL_S), 0, 100),
      l: out.l,
    };
  }

  return {
    h: ((out.h % 360) + 360) % 360,
    s: clamp(out.s, 0, 100),
    l: clamp(out.l, 0, 100),
  };
}

/**
 * Applique une ambiance à une palette complète.
 * @param {Array} colors - palette extraite (avec hsl + percent + hex)
 * @param {string} atmosphereKey
 * @returns {Array<{original, newHsl, newHex, percent}>}
 */
export function applyAtmosphere(colors, atmosphereKey) {
  const atmo = ATMOSPHERES.find((a) => a.key === atmosphereKey);
  if (!atmo) {
    return colors.map((c) => ({ original: c, newHsl: c.hsl, newHex: c.hex, percent: c.percent }));
  }
  return colors.map((c) => {
    const newHsl = gradeHsl(c.hsl, atmo);
    return {
      original: c,
      newHsl,
      newHex: hslToHex(newHsl),
      percent: c.percent,
    };
  });
}
