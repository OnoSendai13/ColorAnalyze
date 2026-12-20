// lib/atmospheres.js
// Transformations d'ambiance appliquées à une palette et à la photo.
// 100% JS pur : manipulation HSL, aucun serveur, aucune dépendance native.
//
// Principe : une ambiance est un GRADING global. La même fonction de
// transformation est appliquée :
//   - aux couleurs dominantes (palette affichée),
//   - à chaque pixel de la photo (aperçu avant/après).
// Les deux rendus sont donc cohérents entre eux.
//
// Protection des neutres : les pixels presque gris (peau, ciel gris, noir)
// ne doivent pas recevoir de décalage de teinte, sinon la photo se colore
// de magenta/cyan de façon parasite. Ils ne reçoivent qu'un ajustement de
// saturation et de luminosité.

import { clamp, hslToHex } from './colorConversions';

/** Seuil de saturation sous lequel une couleur est considérée comme neutre. */
const NEUTRAL_S = 14;

/** Fade/contraste appliqué à la luminosité (0 = inchangé). */
function curveL(l, { gamma = 1, lift = 0, gain = 1 } = {}) {
  const v = Math.pow(l / 100, gamma) * 100;
  return clamp(v * gain + lift, 0, 100);
}

/** Saturation : factor + plancher/plafond optionnels. */
function curveS(s, { factor = 1, min = 0, max = 100 } = {}) {
  return clamp(s * factor, min, max);
}

/**
 * Chaque ambiance définit une transformation d'une couleur HSL.
 * Les fonctions reçoivent {h,s,l} et renvoient {h,s,l} transformé.
 */
export const ATMOSPHERES = [
  {
    key: 'ete',
    labelKey: 'atmoSummer',
    emoji: '☀️',
    icon: 'sun',
    descKey: 'atmoDescSummer',
    tintNeutrals: true,
    transform: ({ h, s, l }) => ({
      // tire vers le jaune-orange les froids, réchauffe la peau
      h: h + (h > 190 && h < 320 ? 26 : h > 40 && h < 90 ? -8 : 4),
      s: curveS(s, { factor: 1.18 }),
      l: curveL(l, { gamma: 0.94, gain: 1.04, lift: 2 }),
    }),
  },
  {
    key: 'hiver',
    labelKey: 'atmoWinter',
    emoji: '❄️',
    icon: 'cloud-snow',
    descKey: 'atmoDescWinter',
    tintNeutrals: true,
    transform: ({ h, s, l }) => ({
      // pousse les chaudes vers le cyan, laisse les froides en place
      h: h + (h < 70 || h > 320 ? 22 : h < 190 ? 12 : 4),
      s: curveS(s, { factor: 0.6, max: 62 }),
      l: curveL(l, { gamma: 0.97, gain: 1.03, lift: 5 }),
    }),
  },
  {
    key: 'nostalgie',
    labelKey: 'atmoNostalgia',
    emoji: '🎞️',
    icon: 'film',
    descKey: 'atmoDescNostalgia',
    transform: ({ h, s, l }) => ({
      h: h * 0.94 + 30 * 0.06,
      s: curveS(s, { factor: 0.8, max: 82 }),
      // noirs remontés (lift) = look argentique
      l: curveL(l, { gamma: 0.9, gain: 0.92, lift: 9 }),
    }),
  },
  {
    key: 'sepia',
    labelKey: 'atmoSepia',
    emoji: '🟤',
    icon: 'camera',
    descKey: 'atmoDescSepia',
    transform: ({ h, s, l }) => ({
      h: 32,
      // un vrai sépia : la désaturation dépend de la saturation d'origine
      s: curveS(s, { factor: 0.45, max: 55 }),
      l: curveL(l, { gamma: 0.95, gain: 0.94, lift: 6 }),
    }),
  },
  {
    key: 'joie',
    labelKey: 'atmoJoy',
    emoji: '😊',
    icon: 'smile',
    descKey: 'atmoDescJoy',
    transform: ({ h, s, l }) => ({
      h,
      s: curveS(s, { factor: 1.45, min: 18 }),
      l: curveL(l, { gamma: 0.92, gain: 1.06, lift: 3 }),
    }),
  },
  {
    key: 'tristesse',
    labelKey: 'atmoSadness',
    emoji: '💧',
    icon: 'cloud-rain',
    descKey: 'atmoDescSadness',
    transform: ({ h, s, l }) => ({
      h: h + (h < 200 ? 14 : 0),
      s: curveS(s, { factor: 0.5, max: 60 }),
      l: curveL(l, { gamma: 1.08, gain: 0.9, lift: -2 }),
    }),
  },
  {
    key: 'pastel',
    labelKey: 'atmoPastel',
    emoji: '🍭',
    icon: 'feather',
    descKey: 'atmoDescPastel',
    transform: ({ h, s, l }) => ({
      h: h + 4,
      s: curveS(s, { factor: 0.5, min: 12, max: 48 }),
      // hautes lumières : tout est clair et doux, sans brûler les blancs
      l: clamp(l * 0.62 + 26, 0, 93),
    }),
  },
  {
    key: 'neon',
    labelKey: 'atmoNeon',
    emoji: '⚡',
    icon: 'zap',
    descKey: 'atmoDescNeon',
    transform: ({ h, s, l }) => ({
      h,
      // saturation forte mais sans écrêtage brutal (évite les aplats)
      s: curveS(s, { factor: 1.35, min: 40, max: 94 }),
      // légère compression du contraste, détails conservés
      l: clamp(52 + (l - 52) * 0.82, 30, 74),
    }),
  },
  {
    key: 'vintage',
    labelKey: 'atmoVintage',
    emoji: '📻',
    icon: 'radio',
    descKey: 'atmoDescVintage',
    transform: ({ h, s, l }) => ({
      h: h + 7,
      s: curveS(s, { factor: 0.62, max: 58 }),
      l: curveL(l, { gamma: 0.9, gain: 0.9, lift: 11 }),
    }),
  },
  {
    key: 'mystere',
    labelKey: 'atmoMystery',
    emoji: '🌑',
    icon: 'moon',
    descKey: 'atmoDescMystery',
    tintNeutrals: true,
    transform: ({ h, s, l }) => ({
      h: h + (h < 260 ? 22 : 6),
      s: curveS(s, { factor: 0.78, max: 72 }),
      l: clamp(l * 0.62, 3, 52),
    }),
  },
];

/**
 * Applique une ambiance à une couleur HSL en protégeant les neutres.
 * @param {{h:number,s:number,l:number}} hsl
 * @param {Object} atmo - entrée de ATMOSPHERES
 * @returns {{h:number,s:number,l:number}}
 */
export function gradeHsl(hsl, atmo) {
  if (!atmo || typeof atmo.transform !== 'function') return { ...hsl };
  // Le sépia est un rendu monochrome : toutes les couleurs, y compris les
  // neutres, passent dans la gamme brune.
  if (atmo.key === 'sepia') {
    const out = atmo.transform({ ...hsl });
    return {
      h: ((out.h % 360) + 360) % 360,
      s: clamp(out.s, 0, 100),
      l: clamp(out.l, 0, 100),
    };
  }
  const neutral = hsl.s < NEUTRAL_S;
  const out = atmo.transform({ ...hsl });
  // Certaines ambiances doivent impregner leur dominante jusque dans les gris
  // (froid, profond) : c'est ce qui donne la sensation de température.
  const tintNeutral = atmo.tintNeutrals && neutral;
  if (neutral && !tintNeutral) {
    // un neutre garde sa teinte, on ne joue que sur la saturation
    return {
      h: hsl.h,
      s: clamp(Math.min(out.s, hsl.s + (NEUTRAL_S - hsl.s)), 0, 100),
      l: clamp(out.l, 0, 100),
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

function normalizeHsl({ h, s, l }) {
  return {
    h: ((h % 360) + 360) % 360,
    s: clamp(s, 0, 100),
    l: clamp(l, 0, 100),
  };
}
