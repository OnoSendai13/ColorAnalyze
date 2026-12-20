// lib/editingGuidance.js
// Traduction d'une transformation couleur (origine -> cible) en CONSIGNES DE
// RETOUCHE actionnables et GÉNÉRIQUES (indépendantes d'un logiciel précis).
//
// Les logiciels de retouche travaillent le plus souvent selon trois familles
// d'outils :
//   1. TSL / HSL (Teinte-Saturation-Luminance par gamme de couleur) : le plus
//      direct et le plus sélectif — idéal pour un décalage de teinte ciblé.
//   2. Courbes (par canal RVB et par zone tonale) : idéal pour les dominantes
//      globales, le contraste et les casts de couleur.
//   3. Color Grading / Étalonnage (roues Ombres / Tons moyens / Hautes lumières) :
//      idéal pour poser une ambiance / une dominante de mood.
//
// Toutes les chaînes visibles passent par la fonction de traduction `t`
// fournie par l'appelant (voir lib/i18n.js). Ce module ne contient AUCUN
// texte en dur : il ne produit que des clés et des paramètres.
//
// 100% JS pur, aucune dépendance native — réutilisable côté web et mobile.

// -----------------------------------------------------------------------
// Bandes de teinte nommées (façon panneau TSL de Lightroom).
// -----------------------------------------------------------------------

const HUE_BANDS = [
  { key: 'rouge', labelKey: 'bandRed', min: 345, max: 360 },
  { key: 'rouge2', labelKey: 'bandRed', min: 0, max: 15 },
  { key: 'orange', labelKey: 'bandOrange', min: 15, max: 45 },
  { key: 'jaune', labelKey: 'bandYellow', min: 45, max: 70 },
  { key: 'vert', labelKey: 'bandGreen', min: 70, max: 160 },
  { key: 'cyan', labelKey: 'bandCyan', min: 160, max: 200 },
  { key: 'bleu', labelKey: 'bandBlue', min: 200, max: 260 },
  { key: 'violet', labelKey: 'bandViolet', min: 260, max: 300 },
  { key: 'magenta', labelKey: 'bandMagenta', min: 300, max: 345 },
];

const NEUTRAL_SAT = 12; // en dessous : couleur considérée quasi neutre / désaturée

/** Traduction de secours (si l'appelant ne fournit pas `t`). */
function fallbackT(key, params = {}) {
  let s = key;
  Object.entries(params).forEach(([k, v]) => {
    s = s.replace(`{${k}}`, v);
  });
  return s;
}

/** Retourne la bande de teinte nommée pour une teinte donnée (0-360). */
export function hueBand(h) {
  const hue = ((h % 360) + 360) % 360;
  for (const b of HUE_BANDS) {
    if (hue >= b.min && hue < b.max) return { key: b.key, labelKey: b.labelKey };
  }
  return { key: 'rouge', labelKey: 'bandRed' };
}

/** Température perçue d'une teinte : + = chaud (rouge/orange), − = froid (cyan/bleu). */
function warmth(h) {
  const hue = ((h % 360) + 360) % 360;
  // Pic de chaleur ~40° (orange), pic de froid ~220° (bleu).
  return Math.cos(((hue - 40) * Math.PI) / 180);
}

/** Clé i18n de la zone tonale d'une luminosité (0-100). */
function tonalZone(l) {
  if (l < 34) return 'zoneShadows';
  if (l < 67) return 'zoneMidtones';
  return 'zoneHighlights';
}

/** Décalage de teinte signé le plus court a->b (en °, -180..180). */
function signedHueShift(a, b) {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/** Clé i18n qualifiant l'ampleur d'un delta selon des seuils. */
function magnitude(value, thresholds) {
  const v = Math.abs(value);
  if (v < thresholds[0]) return 'magNegligible';
  if (v < thresholds[1]) return 'magWeak';
  if (v < thresholds[2]) return 'magModerate';
  return 'magStrong';
}

/** Formate un nombre signé (+/−) sans décimale superflue. */
function signed(n) {
  const r = Math.round(n);
  if (r === 0) return '0';
  return (r > 0 ? '+' : '−') + Math.abs(r);
}

// -----------------------------------------------------------------------
// Consignes par technique, pour une transformation unitaire.
// -----------------------------------------------------------------------

function buildTslInstruction({ isNeutral, band, dH, dS, dL }, t) {
  if (isNeutral) {
    return {
      applicable: false,
      text: t('instrTslNeutral'),
    };
  }
  const parts = [];
  parts.push(`${t('lblHue')} ${signed(dH)}`);
  parts.push(`${t('lblSaturation')} ${signed(dS)}`);
  parts.push(`${t('lblLuminance')} ${signed(dL)}`);
  return {
    applicable: true,
    text: t('instrTsl', {
      band: t(band.labelKey),
      values: parts.join(', '),
    }),
  };
}

function buildCurvesInstruction({ dWarmth, dL, zoneOrigine }, t) {
  const gestures = [];
  const zone = t(zoneOrigine);
  // Dominante chromatique traduite en canaux RVB (approche par température).
  if (Math.abs(dWarmth) > 0.06) {
    if (dWarmth > 0) {
      gestures.push(t('curveRedUp', { zone }));
      gestures.push(t('curveBlueDown', { zone }));
    } else {
      gestures.push(t('curveBlueUp', { zone }));
      gestures.push(t('curveRedDown', { zone }));
    }
  }
  // Luminosité globale.
  if (Math.abs(dL) >= 4) {
    gestures.push(
      dL > 0 ? t('curveMasterUp', { zone }) : t('curveMasterDown', { zone })
    );
  }
  if (!gestures.length) {
    gestures.push(t('curveNegligible'));
  }
  return { applicable: true, text: gestures.join(' · ') };
}

function buildColorGradingInstruction({ isNeutral, bandCible, dWarmth, dS, zoneOrigine }, t) {
  const parts = [];
  const zone = t(zoneOrigine);
  const tempWord =
    dWarmth > 0.06 ? 'gradeWarm' : dWarmth < -0.06 ? 'gradeCool' : null;
  // Roue de la zone tonale concernée.
  if (!isNeutral) {
    parts.push(t('gradePushTo', { zone, band: t(bandCible.labelKey) }));
  } else if (tempWord) {
    parts.push(t(tempWord, { zone }));
  }
  if (tempWord && !isNeutral) {
    parts.push(
      dWarmth > 0.06 ? t('gradeWarmAll') : t('gradeCoolAll')
    );
  }
  if (Math.abs(dS) >= 8) {
    parts.push(dS > 0 ? t('gradeSatUp') : t('gradeSatDown'));
  }
  if (!parts.length) {
    parts.push(t('gradeSubtle'));
  }
  return { applicable: true, text: parts.join(' · ') };
}

// -----------------------------------------------------------------------
// Choix de la technique recommandée pour une transformation unitaire.
// -----------------------------------------------------------------------

function recommendTechnique({ isNeutral, dH, dS, dL, satOrigine }, context) {
  // Couleur neutre : pas de prise TSL.
  if (isNeutral) {
    // Ajout d'une teinte (dominante) -> Color Grading ; sinon variation de
    // luminosité/contraste -> Courbes.
    if (Math.abs(dL) >= Math.abs(dS)) return 'courbes';
    return 'colorGrading';
  }

  const hueMag = Math.abs(dH); // 0..180
  const satMag = Math.abs(dS); // 0..100
  const lumMag = Math.abs(dL); // 0..100

  // Rotation de teinte marquée sur une couleur saturée identifiable -> TSL.
  if (hueMag >= 10 && satOrigine > 20) {
    return 'tsl';
  }
  // Peu de rotation : c'est surtout de la luminosité/contraste -> Courbes.
  if (hueMag < 10 && lumMag >= satMag && lumMag >= 6) {
    return 'courbes';
  }
  // Peu de rotation mais surtout de la saturation -> TSL (saturation par gamme).
  if (hueMag < 10 && satMag > lumMag && satMag >= 6) {
    return 'tsl';
  }
  // Ambiances : les décalages homogènes de dominante penchent Color Grading.
  if (context === 'atmosphere' && hueMag >= 6) {
    return 'colorGrading';
  }
  // Repli : la teinte bouge un peu sur couleur peu saturée -> Color Grading.
  return hueMag >= 6 ? 'colorGrading' : 'courbes';
}

const TECHNIQUE_LABEL_KEYS = {
  tsl: 'techTsl',
  courbes: 'techCurves',
  colorGrading: 'techGrading',
};

// -----------------------------------------------------------------------
// API principale.
// -----------------------------------------------------------------------

/**
 * @param {Array} transforms - liste de { hexOrigine, hexCible, hslOrigine{h,s,l},
 *   hslCible{h,s,l}, pourcentage }
 * @param {Object} [options] - { context: 'harmony' | 'atmosphere', t }
 * @returns {{ perColor: Array, summary: Object }}
 */
export function buildEditingGuidance(transforms, options = {}) {
  const context = options.context || 'harmony';
  const t = options.t || fallbackT;
  const list = Array.isArray(transforms) ? transforms.filter(Boolean) : [];

  const perColor = list.map((tr) => {
    const o = tr.hslOrigine || { h: 0, s: 0, l: 0 };
    const c = tr.hslCible || o;
    const satOrigine = o.s;
    const isNeutral = satOrigine <= NEUTRAL_SAT && c.s <= NEUTRAL_SAT + 6;

    const dH = isNeutral ? 0 : signedHueShift(o.h, c.h);
    const dS = c.s - o.s;
    const dL = c.l - o.l;
    const dWarmth = warmth(c.h) - warmth(o.h);

    const band = hueBand(o.h);
    const bandCible = hueBand(c.h);
    const zoneOrigine = tonalZone(o.l);

    const directions = [];
    if (!isNeutral && Math.abs(dH) >= 3) {
      directions.push({
        label: t('dirHue', {
          value: signed(dH),
          band: t(bandCible.labelKey),
        }),
        levelKey: magnitude(dH, [8, 25, 60]),
      });
    }
    if (Math.abs(dS) >= 3) {
      directions.push({
        label: t('dirSaturation', { value: signed(dS) }),
        levelKey: magnitude(dS, [5, 15, 30]),
      });
    }
    if (Math.abs(dL) >= 3) {
      directions.push({
        label: t('dirLuminance', { value: signed(dL) }),
        levelKey: magnitude(dL, [5, 15, 30]),
      });
    }
    if (!directions.length) {
      directions.push({ label: t('dirNegligible'), levelKey: 'magNegligible' });
    }

    const techniques = {
      tsl: buildTslInstruction({ isNeutral, band, dH, dS, dL }, t),
      courbes: buildCurvesInstruction({ dWarmth, dL, zoneOrigine }, t),
      colorGrading: buildColorGradingInstruction({
        isNeutral,
        bandCible,
        dWarmth,
        dS,
        zoneOrigine,
      }, t),
    };

    const recommended = recommendTechnique(
      { isNeutral, dH, dS, dL, satOrigine },
      context
    );

    return {
      hexOrigine: tr.hexOrigine,
      hexCible: tr.hexCible,
      pourcentage: tr.pourcentage != null ? tr.pourcentage : 0,
      isNeutral,
      band,
      bandCible,
      deltas: { h: dH, s: dS, l: dL },
      directions,
      techniques,
      recommended,
      recommendedLabelKey: TECHNIQUE_LABEL_KEYS[recommended],
    };
  });

  const summary = buildSummary(perColor, context, t);
  return { perColor, summary };
}

/**
 * Résumé global : quelle PART revient à quelle technique (pondérée par le %
 * de chaque couleur), technique recommandée en priorité, et texte prêt à lire.
 */
function buildSummary(perColor, context, t) {
  const totals = { tsl: 0, courbes: 0, colorGrading: 0 };
  let totalWeight = 0;
  const tslBands = new Map();

  // Homogénéité de la dominante : direction (température) moyenne pondérée.
  let warmthSum = 0;
  let warmthWeight = 0;

  for (const pc of perColor) {
    const w = Math.max(0.0001, pc.pourcentage);
    totals[pc.recommended] += w;
    totalWeight += w;
    if (pc.recommended === 'tsl' && !pc.isNeutral) {
      tslBands.set(pc.band.labelKey, (tslBands.get(pc.band.labelKey) || 0) + w);
    }
    if (!pc.isNeutral) {
      // signe de dWarmth approximé par le signe du delta de teinte agrégé
      warmthSum += Math.sign(pc.deltas.h) * w;
      warmthWeight += w;
    }
  }

  const pct = (v) => (totalWeight > 0 ? Math.round((v / totalWeight) * 100) : 0);
  const breakdown = {
    tsl: pct(totals.tsl),
    courbes: pct(totals.courbes),
    colorGrading: pct(totals.colorGrading),
  };

  // Technique globale recommandée = part majoritaire.
  let recommendedGlobal = 'tsl';
  let best = -1;
  for (const k of ['tsl', 'courbes', 'colorGrading']) {
    if (totals[k] > best) {
      best = totals[k];
      recommendedGlobal = k;
    }
  }

  // Gammes TSL les plus concernées (triées par poids).
  const bands = [...tslBands.entries()]
    .sort((a, b) => b[1] - a[1])
    .map((e) => t(e[0]));

  // Détection d'une dominante homogène (typique des ambiances) -> Color Grading.
  const homogeneous =
    warmthWeight > 0 && Math.abs(warmthSum) / warmthWeight > 0.6;

  // Construction du texte de synthèse.
  const parts = [];
  const mainLabel = t(TECHNIQUE_LABEL_KEYS[recommendedGlobal]);
  if (recommendedGlobal === 'tsl') {
    parts.push(
      bands.length
        ? t('sumTslBands', { bands: bands.slice(0, 3).join(', ') })
        : t('sumTsl')
    );
  } else if (recommendedGlobal === 'courbes') {
    parts.push(t('sumCurves'));
  } else {
    parts.push(t('sumGrading'));
  }

  // Complément.
  if (recommendedGlobal !== 'colorGrading' && (homogeneous || context === 'atmosphere')) {
    parts.push(t('sumComplementGrading'));
  } else if (recommendedGlobal !== 'tsl' && bands.length) {
    parts.push(t('sumTslAdjust', { bands: bands.slice(0, 2).join(', ') }));
  } else if (recommendedGlobal !== 'courbes' && breakdown.courbes >= 15) {
    parts.push(t('sumCurvesRefine'));
  }

  return {
    recommendedGlobal,
    recommendedGlobalLabel: mainLabel,
    breakdown,
    bands,
    homogeneous,
    text: parts.join(' '),
  };
}

// -----------------------------------------------------------------------
// Logiciels offrant ces fonctions (liste NON EXHAUSTIVE).
// -----------------------------------------------------------------------

export const EDITING_SOFTWARE = [
  {
    name: 'Adobe Lightroom / Lightroom Classic',
    toolsKey: 'swLightroom',
    free: false,
  },
  {
    name: 'Adobe Photoshop',
    toolsKey: 'swPhotoshop',
    free: false,
  },
  {
    name: 'Capture One',
    toolsKey: 'swCaptureOne',
    free: false,
  },
  { name: 'Affinity Photo', toolsKey: 'swAffinity', free: false },
  { name: 'DxO PhotoLab', toolsKey: 'swDxO', free: false },
  { name: 'Darktable', toolsKey: 'swDarktable', free: true },
  { name: 'RawTherapee', toolsKey: 'swRawTherapee', free: true },
  { name: 'GIMP', toolsKey: 'swGimp', free: true },
  { name: 'DaVinci Resolve', toolsKey: 'swResolve', free: true },
  { name: 'Snapseed (mobile)', toolsKey: 'swSnapseed', free: true },
  { name: 'Lightroom Mobile', toolsKey: 'swLrMobile', free: true },
  { name: 'VSCO (mobile)', toolsKey: 'swVsco', free: false },
];
