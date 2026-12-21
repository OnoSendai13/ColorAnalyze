// lib/colorHarmony.js
// Détection du schéma de couleurs et calcul des schémas alternatifs.

import { hueDistance, hslToHex } from './colorConversions';

/**
 * Définition des schémas d'harmonie : angles de HUE relatifs (par rapport à une couleur de base).
 */
export const SCHEMES = {
  monochromatique: { labelKey: 'schemeMono', offsets: [0], strict: false },
  analogique: { labelKey: 'schemeAnalog', offsets: [-30, 0, 30], strict: false },
  complementaire: { labelKey: 'schemeCompl', offsets: [0, 180], strict: true },
  splitComplementaire: { labelKey: 'schemeSplit', offsets: [0, 150, 210], strict: true },
  triadique: { labelKey: 'schemeTriad', offsets: [0, 120, 240], strict: true },
  tetradique: { labelKey: 'schemeTetra', offsets: [0, 90, 180, 270], strict: true },
  doubleSplit: {
    labelKey: 'schemeDoubleSplit',
    offsets: [0, 30, 180, 210],
    strict: true,
  },
};

/**
 * Chroma absolu d'une couleur (colorfulness) : (max-min)/255.
 *
 * La saturation HSL est trompeuse pour les teintes très claires : un ivoire
 * (244,240,219) a s=53 % mais un chroma de 9,8 % — c'est un blanc teinté, pas
 * une couleur franche. C'est ce qui faisait compter le vêtement crème de la
 * photo comme une seconde « famille de teintes » à part entière.
 */
export function chromaOf(rgb) {
  if (!rgb) return 0;
  const mx = Math.max(rgb.r, rgb.g, rgb.b);
  const mn = Math.min(rgb.r, rgb.g, rgb.b);
  return (mx - mn) / 255;
}

/**
 * Une couleur est neutre (hors familles de teintes) quand :
 * - sa saturation HSL est quasi nulle (gris pur) ;
 * - son chroma absolu est trop faible (pâté délavé) ;
 * - c'est un blanc teinté : très clair et peu chromatic ;
 * - elle est quasi noire ou quasi blanche.
 */
export function isNeutralColor(c) {
  if (!c || !c.hsl) return true;
  const chroma = chromaOf(c.rgb);
  if (c.hsl.s <= 12) return true;
  if (chroma <= 0.1) return true;
  if (c.hsl.l >= 88 && chroma < 0.16) return true;
  if (c.hsl.l <= 4 || c.hsl.l >= 98) return true;
  return false;
}

/**
 * Regroupe les HUE des couleurs (pondérées par %) en groupes distincts,
 * pour raisonner sur les "familles" de teintes plutôt que sur chaque couleur.
 * @param {Array} colors - sortie de extractDominantColors
 * @param {number} tolerance - seuil de regroupement en degrés
 */
export function clusterHues(colors, tolerance = 22) {
  // On ignore les couleurs neutres (gris/beige/blanc teinté/noir).
  const chromatic = colors.filter((c) => !isNeutralColor(c));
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
 * Étendue angulaire couverte par un ensemble de teintes, en tenant compte de la
 * circularité de la roue chromatique.
 *
 * Sans cela, des teintes à 350° et 10° seraient vues comme séparées de 340°
 * au lieu de 20° — et une image presque monochrome serait déclarée
 * « polychrome ».
 *
 * @param {number[]} hues
 * @returns {number} étendue en degrés (0 à 180)
 */
export function circularHueSpread(hues) {
  if (!Array.isArray(hues) || hues.length <= 1) return 0;
  const sorted = hues
    .map((h) => (((h % 360) + 360) % 360))
    .sort((a, b) => a - b);
  // Le plus grand écart entre teintes consécutives (en circularisant) est la
  // coupure : l'étendue couverte est son complément.
  let maxGap = sorted[0] + 360 - sorted[sorted.length - 1];
  for (let i = 1; i < sorted.length; i++) {
    maxGap = Math.max(maxGap, sorted[i] - sorted[i - 1]);
  }
  return 360 - maxGap;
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

  // Seules les familles chromatiques SIGNIFICATIVES définissent la structure
  // du schéma. Un accent de quelques pour cent (un bouton, un reflet, un
  // bijou) ne doit pas pouvoir faire basculer la qualification d'une image
  // entière.
  const significant = significantGroups(groups);
  const n = significant.length;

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
    const spread = circularHueSpread(significant[0].members.map((m) => m.hsl.h));
    if (spread > 15) {
      return buildResult('analogique', 0.85, groups, neutralRatio, 'detAnalogDesc');
    }
    return buildResult('monochromatique', 0.95, groups, neutralRatio, 'detMonoOneDesc');
  }

  // Évalue chaque schéma candidat par rapport aux familles détectées
  const candidates = [];
  for (const [key, def] of Object.entries(SCHEMES)) {
    const score = scoreSchemeAgainstGroups(def, significant);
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

/**
 * Familles de teintes qui comptent pour la structure du schéma.
 *
 * Une famille est significative si elle pèse au moins 12 % du poids
 * chromatique. En dessous, c'est un accent (un bouton, un reflet, un
 * bijou) : il ne doit pas décider du schéma d'une image entière. Avec un
 * seuil à 8 %, une image orange à 92 % et un bleu à 8 % était encore classée
 * « complémentaire » — alors que 8 % de bleu ne constituent pas une
 * opposition chromatique.
 *
 * Si aucune famille ne dépasse le seuil, on conserve les plus lourdes pour
 * ne pas tomber dans un cas dégénéré.
 */
function significantGroups(groups) {
  const MIN_WEIGHT = 12;
  const sig = groups.filter((g) => g.weight >= MIN_WEIGHT);
  // Une seule famille significative : c'est une image à dominante, les
  // autres familles sont des accents. On ne garde que celle-ci — le cas
  // « une seule famille » de detectScheme qualifie alors l'image.
  if (sig.length >= 1) return sig;
  // Aucune famille au-dessus du seuil (image très neutre) : on garde la plus
  // lourde, l'image sera qualifiée par la dominante.
  return groups.slice(0, 1);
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
 *
 * RATIONNEL (corrigé) :
 *
 * L'ancien calcul additionnait les scores de proximité de chaque famille à
 * la cible la plus proche, puis corrigeait par un simple « countPenalty »
 * (nombre de familles vs nombre de cibles). Ce raisonnement avait deux
 * défauts qui se combinaient :
 *
 *  1. Une famille pouvait être créditée sur PLUSIEURS cibles à la fois. Sur
 *     une image à dominante orange (une famille à 26°) et une seconde famille
 *     crème à 55°, le schéma « complémentaire » (cibles 26° et 206°) créditait
 *     la première famille sur la cible 26° ET sur la cible 206° (erreur 180°,
 *     proximité nulle) — la famille restante se rattachait à la cible 26° avec
 *     une erreur de 29°. Résultat : 2 familles pour 2 cibles → aucune pénalité
 *     de comptage, et le « complémentaire » l'emportait à 0,738 contre 0,734
 *     pour l'analogique. Un écart de 0,004 — donc un résultat qui changeait
 *     selon le filtre de redimensionnement de l'image.
 *
 *  2. Le score ne vérifiait pas que les TEINTES CARACTÉRISTIQUES du schéma
 *     étaient présentes. Un « complémentaire » se définit par la présence
 *     d'une teinte opposée (~180°) ; sans elle, ce n'est pas un complémentaire.
 *
 * Le nouveau calcul :
 *  - exige que chaque caractéristique distinctive du schéma soit réellement
 *    occupée par une famille sufficiently significative (poids minimal) ;
 *  - n'attribue chaque famille qu'À UNE SEULE cible (pas de double crédit) ;
 *  - pénalise explicitement les caractéristiques absentes ;
 *  - ne considère que les familles chromatiques significatives.
 */
function scoreSchemeAgainstGroups(def, groups) {
  const { offsets, strict } = def;
  const base = groups[0].hue;
  const targets = offsets.map((o) => (base + o + 360) % 360);

  const totalWeight = groups.reduce((s, g) => s + g.weight, 0);
  if (totalWeight <= 0) return 0;

  // --- 1. Appariement OPTIMAL : on associe les cibles aux familles pour
  //        maximiser la proximité pondérée. Chaque famille ne sert qu'une
  //        fois, chaque cible n'est servie que par une famille.
  //
  // Un appariement glouton (la famille la plus lourde prend la meilleure
  // cible disponible) n'est pas optimal : sur un schéma tétradique, la
  // famille la plus lourde peut prendre une cible pour laquelle une autre
  // famille est bien plus proche, et le score s'effondre. On énumère donc
  // toutes les affectations possibles (les jeux de cibles sont petits : 1 à 4).
  const assignment = bestAssignment(groups, targets);

  let matchedWeight = 0;
  const occupiedTargets = new Set();
  for (const a of assignment) {
    if (!a) continue;
    const proximity = Math.max(0, 1 - a.err / 40);
    matchedWeight += proximity * groups[a.groupIndex].weight;
    if (a.err <= 30) occupiedTargets.add(a.targetIndex);
  }

  // Les familles non appariées ne sont pas expliquées par ce schéma.
  const score = matchedWeight / totalWeight;

  // --- 2. Couverture des caractéristiques du schéma.
  // Un schéma « strict » (complémentaire, triadique, ...) n'est valide que si
  // TOUTES ses teintes distinctives sont présentes. C'est ce test qui
  // distingue un vrai complémentaire (26° ET 206°) d'une image simplement
  // chaude (26° et 55°).
  if (strict) {
    const nDistinct = new Set(offsets.map((o) => ((o % 360) + 360) % 360)).size;
    const coverage = nDistinct > 0 ? occupiedTargets.size / nDistinct : 0;
    // Sans toutes les caractéristiques présentes, le schéma ne peut pas être
    // retenu : score fortement atténué.
    return score * coverage * coverage;
  }

  // Schéma souple (monochromatique, analogique) : une fenêtre de teintes
  // suffit. On demande simplement que la famille dominante soit alignée.
  const aligned = groups.some((g) => hueDistance(g.hue, targets[0]) <= 30);
  return aligned ? score : score * 0.5;
}

/**
 * Affectation optimale des cibles aux familles, maximisant la proximité
 * pondérée. Retourne un tableau de longueur targets.length, chaque entrée
 * étant { groupIndex, targetIndex, err } ou null.
 */
function bestAssignment(groups, targets) {
  const nT = targets.length;
  const nG = groups.length;
  let best = null;
  let bestCost = Infinity;

  // Masque des familles déjà utilisées.
  const used = new Array(nG).fill(false);
  const current = new Array(nT).fill(null);

  const recurse = (targetIndex) => {
    if (targetIndex === nT) {
      // Cout = proximité pondérée perdue (on maximise, donc on minimise -score).
      let cost = 0;
      for (let t = 0; t < nT; t++) {
        const a = current[t];
        if (!a) continue;
        cost += -Math.max(0, 1 - a.err / 40) * groups[a.groupIndex].weight;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = current.map((x) => (x ? { ...x } : null));
      }
      return;
    }
    // Option 1 : cette cible reste vide (aucune famille ne lui correspond).
    current[targetIndex] = null;
    recurse(targetIndex + 1);
    // Option 2 : on affecte une famille libre à cette cible.
    for (let g = 0; g < nG; g++) {
      if (used[g]) continue;
      const err = hueDistance(groups[g].hue, targets[targetIndex]);
      used[g] = true;
      current[targetIndex] = { groupIndex: g, targetIndex, err };
      recurse(targetIndex + 1);
      used[g] = false;
      current[targetIndex] = null;
    }
  };

  recurse(0);
  return best || new Array(nT).fill(null);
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
  const groups = clusterHues(colors, 25).filter((g) => g.members.some((m) => !isNeutralColor(m)));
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
    const isNeutral = isNeutralColor(c);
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
