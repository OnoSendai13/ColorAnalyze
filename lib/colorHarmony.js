// lib/colorHarmony.js
// Détection du schéma de couleurs et calcul des schémas alternatifs.

import { hueDistance, hslToHex } from './colorConversions';

/**
 * Définition des schémas d'harmonie : angles de HUE relatifs (par rapport à une couleur de base).
 */
export const SCHEMES = {
  monochromatique: { labelKey: 'schemeMono', offsets: [0] },
  analogique: { labelKey: 'schemeAnalog', offsets: [-30, 0, 30] },
  complementaire: { labelKey: 'schemeCompl', offsets: [0, 180] },
  splitComplementaire: { labelKey: 'schemeSplit', offsets: [0, 150, 210] },
  triadique: { labelKey: 'schemeTriad', offsets: [0, 120, 240] },
  tetradique: { labelKey: 'schemeTetra', offsets: [0, 90, 180, 270] },
  doubleSplit: {
    labelKey: 'schemeDoubleSplit',
    offsets: [0, 30, 180, 210],
  },
};

/**
 * Regroupe les HUE des couleurs (pondérées par %) en groupes distincts,
 * pour raisonner sur les "familles" de teintes plutôt que sur chaque couleur.
 * @param {Array} colors - sortie de extractDominantColors
 * @param {number} tolerance - seuil de regroupement en degrés
 */
export function clusterHues(colors, tolerance = 22) {
  // On ignore les couleurs quasi-neutres (saturation très faible) pour la teinte.
  const chromatic = colors.filter((c) => c.hsl.s > 12 && c.hsl.l > 6 && c.hsl.l < 96);
  const groups = [];
  for (const c of chromatic) {
    let placed = false;
    for (const g of groups) {
      if (hueDistance(g.hue, c.hsl.h) <= tolerance) {
        // moyenne pondérée par le pourcentage
        const wTotal = g.weight + c.percent;
        // gestion du wrap-around : on ajuste l'angle
        let gh = g.hue;
        let ch = c.hsl.h;
        if (Math.abs(gh - ch) > 180) {
          if (gh < ch) gh += 360;
          else ch += 360;
        }
        g.hue = (((gh * g.weight + ch * c.percent) / wTotal) % 360 + 360) % 360;
        g.weight = wTotal;
        g.members.push(c);
        placed = true;
        break;
      }
    }
    if (!placed) {
      groups.push({ hue: c.hsl.h, weight: c.percent, members: [c] });
    }
  }
  groups.sort((a, b) => b.weight - a.weight);
  return groups;
}

/**
 * Détecte le schéma de couleurs le plus probable à partir des groupes de teintes.
 * @returns {{key, label, score, hueGroups, neutralRatio, details}}
 */
export function detectScheme(colors, tolerance = 25) {
  const groups = clusterHues(colors, tolerance);
  const chromaticWeight = groups.reduce((s, g) => s + g.weight, 0);
  const totalWeight = colors.reduce((s, c) => s + c.percent, 0);
  const neutralRatio = totalWeight > 0 ? 1 - chromaticWeight / totalWeight : 1;

  const n = groups.length;

  // Cas dégénérés
  if (n === 0) {
    return {
      key: 'monochromatique',
      labelKey: 'detMonoNeutral',
      score: 1,
      hueGroups: groups,
      neutralRatio,
      detailsKey: 'detMonoNeutralDesc',
    };
  }
  if (n === 1) {
    // Distinguer monochromatique vs analogique selon l'étalement interne
    const hues = groups[0].members.map((m) => m.hsl.h);
    const spread = Math.max(...hues) - Math.min(...hues);
    if (spread > 15) {
      return buildResult('analogique', 0.85, groups, neutralRatio, 'detAnalogDesc');
    }
    return buildResult('monochromatique', 0.95, groups, neutralRatio, 'detMonoOneDesc');
  }

  // Calcul des écarts entre les groupes principaux (triés par poids)
  const mainHues = groups.map((g) => g.hue);

  // Évalue chaque schéma candidat par rapport aux groupes détectés
  const candidates = [];
  for (const [key, def] of Object.entries(SCHEMES)) {
    const score = scoreSchemeAgainstGroups(def.offsets, mainHues, groups);
    candidates.push({ key, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  let detailKey = 'detMonoDefaultDesc';
  switch (best.key) {
    case 'complementaire':
      detailKey = 'detComplDesc';
      break;
    case 'splitComplementaire':
      detailKey = 'detSplitDesc';
      break;
    case 'triadique':
      detailKey = 'detTriadDesc';
      break;
    case 'tetradique':
      detailKey = 'detTetraDesc';
      break;
    case 'doubleSplit':
      detailKey = 'detDoubleSplitDesc';
      break;
    case 'analogique':
      detailKey = 'detAnalogDefaultDesc';
      break;
    default:
      detailKey = 'detMonoDefaultDesc';
  }

  return buildResult(best.key, best.score, groups, neutralRatio, detailKey);
}

function buildResult(key, score, groups, neutralRatio, detailsKey) {
  return {
    key,
    labelKey: SCHEMES[key].labelKey,
    score,
    hueGroups: groups,
    neutralRatio,
    detailsKey,
  };
}

/**
 * Note (0-1) la correspondance d'un ensemble de HUE détectés avec un schéma.
 */
function scoreSchemeAgainstGroups(offsets, mainHues, groups) {
  // On aligne le schéma sur la teinte du groupe dominant (offset[0] = base).
  const base = groups[0].hue;
  const targets = offsets.map((o) => (base + o + 360) % 360);

  // Chaque groupe pondéré doit trouver une cible proche.
  let matchedWeight = 0;
  let totalWeight = 0;
  const usedTargets = new Set();
  for (const g of groups) {
    totalWeight += g.weight;
    let bestErr = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < targets.length; i++) {
      const err = hueDistance(g.hue, targets[i]);
      if (err < bestErr) {
        bestErr = err;
        bestIdx = i;
      }
    }
    // score de proximité : 1 si aligné, décroît jusqu'à 0 à 40°
    const proximity = Math.max(0, 1 - bestErr / 40);
    matchedWeight += proximity * g.weight;
    usedTargets.add(bestIdx);
  }

  let score = totalWeight > 0 ? matchedWeight / totalWeight : 0;

  // Pénalité si le nombre de familles ne correspond pas au nombre de cibles.
  const nGroups = groups.length;
  const nTargets = offsets.length;
  const countPenalty = 1 - Math.min(1, Math.abs(nGroups - nTargets) * 0.18);
  score *= countPenalty;

  // Bonus si on couvre bien les cibles distinctes attendues.
  const coverage = usedTargets.size / nTargets;
  score *= 0.7 + 0.3 * Math.min(1, coverage);

  return score;
}

/**
 * Aligne la palette sur la STRUCTURE d'un schéma cible.
 *
 * Principe : on ne se contente plus de snapper chaque couleur sur la cible
 * la plus proche (ce qui donnait le même résultat pour tous les schémas dès
 * que la palette était peu contrastée). On aligne les familles de teintes
 * sur les cibles du schéma par une rotation + une assignation injective :
 *   - le schéma monochromatique écrase toutes les familles sur une teinte ;
 *   - le complémentaire place la 2e famille à l'opposé ;
 *   - le triadique répartit les familles sur 3 sectors.
 *
 * @param {Array} colors - palette extraite (avec percent + hsl)
 * @param {string} targetKey - clé du schéma cible
 * @returns {{key,label,mappings,disruption,advice}}
 */
export function computeSchemeTransform(colors, targetKey) {
  const def = SCHEMES[targetKey];
  const groups = clusterHues(colors, 25).filter((g) => g.members.some((m) => m.hsl.s > 12));
  const chromatic = groups.length > 0
    ? groups
    : (colors[0] ? [{ hue: colors[0].hsl.h, weight: colors[0].percent, members: [colors[0]] }] : []);

  // Familles retenues : les plus lourdes d'abord.
  const families = chromatic.slice(0, 8);
  const offsets = def.offsets;

  // Candidats de rotation : alignement sur les teintes des familles.
  const rotations = [];
  for (const f of families) rotations.push(f.hue);
  if (families.length === 0) rotations.push(0);
  rotations.push(0);

  let best = null;
  const nT = offsets.length;
  // Index permutations : la i-ème famille reçoit la cible perm[i].
  const perms = permutations(offsets.map((_, i) => i)).slice(0, 24);

  for (const rot of rotations) {
    const targets = offsets.map((o) => (rot + o + 360) % 360);
    for (const perm of perms) {
      // Les nT premières familles (les plus lourdes) sont assignées à des
      // cibles distinctes ; les familles restantes vont sur la cible la plus
      // proche.
      let cost = 0;
      const assigned = [];
      const used = Math.min(nT, families.length);
      for (let i = 0; i < used; i++) {
        const target = targets[perm[i]];
        assigned.push(target);
        cost += families[i].weight * hueDistance(families[i].hue, target);
      }
      for (let i = used; i < families.length; i++) {
        let bestT = targets[0];
        let bestE = Infinity;
        for (const t of targets) {
          const e = hueDistance(families[i].hue, t);
          if (e < bestE) { bestE = e; bestT = t; }
        }
        assigned.push(bestT);
        cost += families[i].weight * bestE;
      }
      if (!best || cost < best.cost) {
        best = { cost, rot, assigned, targets };
      }
    }
  }

  // Hue cible par famille
  const familyTarget = new Map();
  families.forEach((f, i) => familyTarget.set(f, best ? best.assigned[i] : f.hue));

  // Pour chaque couleur : on utilise la cible de sa famille si elle est
  // chromatiquement active, sinon son propre hue.
  const membership = new Map();
  for (const f of families) {
    for (const m of f.members) membership.set(m, f);
  }

  const mappings = colors.map((c) => {
    const isNeutral = c.hsl.s <= 12;
    const fam = membership.get(c);
    const targetHue = isNeutral || !fam ? c.hsl.h : familyTarget.get(fam);
    const newHsl = isNeutral ? { ...c.hsl } : { ...c.hsl, h: targetHue };
    return {
      original: c,
      shift: isNeutral ? 0 : signedHueShift(c.hsl.h, targetHue),
      newHsl,
      newHex: hslToHex(newHsl),
      isNeutral,
    };
  });

  // Disruption pondérée : décalage moyen (en °) pondéré par le % de chaque couleur.
  let weighted = 0;
  let totalPercent = 0;
  for (const m of mappings) {
    weighted += Math.abs(m.shift) * m.original.percent;
    totalPercent += m.original.percent;
  }
  const avgShift = totalPercent > 0 ? weighted / totalPercent : 0;
  const disruption = Math.min(100, (avgShift / 180) * 100);

  let adviceKey;
  if (disruption < 12) {
    adviceKey = 'adviceSmooth';
  } else if (disruption < 35) {
    adviceKey = 'adviceModerate';
  } else {
    adviceKey = 'adviceMajor';
  }

  return {
    key: targetKey,
    labelKey: def.labelKey,
    adviceKey,
    mappings,
    disruption,
    avgShift,
  };
}

/** Permutations simples d'un tableau de petite taille. */
function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) out.push([arr[i], ...p]);
  }
  return out;
}

/** Décalage signé le plus court de a vers b (en degrés, -180..180). */
function signedHueShift(a, b) {
  let d = ((b - a + 540) % 360) - 180;
  return d;
}
