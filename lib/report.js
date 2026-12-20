// lib/report.js
// Génération d'un rapport texte structuré (français) et d'un export CSV des
// couleurs, à partir de l'analyse courante. 100% JS pur.

import { computeSchemeTransform, SCHEMES } from './colorHarmony';
import { applyAtmosphere, ATMOSPHERES } from './atmospheres';
import { buildEditingGuidance } from './editingGuidance';

// Libellés des techniques (clés i18n, synchronisées avec editingGuidance.js).
const TECH_LABEL_KEYS = { tsl: 'techTsl', courbes: 'techCurves', colorGrading: 'techGrading' };

/** Traduction de secours si l'appelant ne fournit pas `t`. */
function fallbackT(key, params = {}) {
  let s = key;
  Object.entries(params).forEach(([k, v]) => {
    s = s.replace(`{${k}}`, v);
  });
  return s;
}

function line(char = '─', n = 44) {
  return char.repeat(n);
}

function round(value, digits = 1) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function colorForExport(c) {
  return {
    hex: c.hex.toUpperCase(),
    rgb: { r: c.rgb.r, g: c.rgb.g, b: c.rgb.b },
    hsl: {
      h: round(c.hsl.h, 0),
      s: round(c.hsl.s),
      l: round(c.hsl.l),
    },
    percent: round(c.percent),
  };
}

function detectedForExport(detected, t) {
  if (!detected) return null;
  return {
    key: detected.key,
    label: t(detected.labelKey),
    score: round(detected.score, 2),
    neutralRatio: round(detected.neutralRatio, 2),
    details: t(detected.detailsKey),
    hueGroups: (detected.hueGroups || []).map((group) => ({
      hue: round(group.hue, 0),
      weight: round(group.weight),
      memberCount: (group.members || []).length,
    })),
  };
}

function harmonyForExport(colors, harmonyKey, t) {
  if (!harmonyKey || !SCHEMES[harmonyKey]) return null;
  const transform = computeSchemeTransform(colors, harmonyKey);
  return {
    key: transform.key,
    label: t(transform.labelKey),
    disruption: round(transform.disruption),
    avgShiftDegrees: round(transform.avgShift),
    advice: t(transform.adviceKey),
    mappings: transform.mappings.map((mapping) => ({
      from: mapping.original.hex.toUpperCase(),
      to: mapping.newHex.toUpperCase(),
      shiftDegrees: round(mapping.shift, 0),
      percent: round(mapping.original.percent),
      neutral: mapping.isNeutral,
    })),
  };
}

function atmosphereForExport(colors, atmosphereKey, t) {
  const atmosphere = ATMOSPHERES.find((item) => item.key === atmosphereKey);
  if (!atmosphere) return null;
  const preview = applyAtmosphere(colors, atmosphereKey);
  return {
    key: atmosphere.key,
    label: t(atmosphere.labelKey),
    description: t(atmosphere.descKey),
    mappings: preview.map((mapping) => ({
      from: mapping.original.hex.toUpperCase(),
      to: mapping.newHex.toUpperCase(),
      percent: round(mapping.percent != null ? mapping.percent : mapping.original.percent),
    })),
  };
}

/** Construit une analyse structurée et stable, exploitable hors de l'application. */
export function buildAnalysis({ colors = [], detected, harmonyKey = null, atmosphereKey = null, t }) {
  const tr = t || fallbackT;
  return {
    format: 'coloranalyze.analysis',
    version: 1,
    colors: colors.map(colorForExport),
    detected: detectedForExport(detected, tr),
    harmony: harmonyForExport(colors, harmonyKey, tr),
    atmosphere: atmosphereForExport(colors, atmosphereKey, tr),
  };
}

/** Export JSON de l'analyse courante. */
export function buildJson(args) {
  return JSON.stringify(buildAnalysis(args), null, 2);
}

/** Variables CSS pour la palette courante. */
export function buildCss(colors = []) {
  const declarations = [
    `  --color-count: ${colors.length};`,
    ...colors.flatMap((c, i) => [
      `  --color-${i + 1}: ${c.hex.toUpperCase()};`,
      `  --color-${i + 1}-rgb: ${c.rgb.r}, ${c.rgb.g}, ${c.rgb.b};`,
      `  --color-${i + 1}-hsl: ${Math.round(c.hsl.h)}, ${Math.round(c.hsl.s)}%, ${Math.round(c.hsl.l)}%;`,
      `  --color-${i + 1}-percent: ${c.percent.toFixed(1)}%;`,
    ]),
  ];
  return `:root {\n${declarations.join('\n')}\n}\n`;
}

/** Variables SASS pour la palette courante. */
export function buildSass(colors = []) {
  const declarations = [
    `$color-count: ${colors.length};`,
    ...colors.flatMap((c, i) => [
      `$color-${i + 1}: ${c.hex.toUpperCase()};`,
      `$color-${i + 1}-rgb: (${c.rgb.r}, ${c.rgb.g}, ${c.rgb.b});`,
      `$color-${i + 1}-hsl: (${Math.round(c.hsl.h)}, ${Math.round(c.hsl.s)}%, ${Math.round(c.hsl.l)}%);`,
      `$color-${i + 1}-percent: ${c.percent.toFixed(1)}%;`,
    ]),
  ];
  return `${declarations.join('\n')}\n`;
}

function fmtColor(c, i) {
  const rgb = `RGB(${c.rgb.r}, ${c.rgb.g}, ${c.rgb.b})`;
  const hsl = `HSL(${Math.round(c.hsl.h)}°, ${Math.round(c.hsl.s)}%, ${Math.round(c.hsl.l)}%)`;
  return `  ${i + 1}. ${c.hex.toUpperCase()}  ·  ${rgb}  ·  ${hsl}  ·  ${c.percent.toFixed(1)}%`;
}

function guidanceToText(transforms, context, t) {
  const { perColor, summary } = buildEditingGuidance(transforms, { context, t });
  const out = [];
  out.push(`  ${t('repMainTechnique')} : ${summary.recommendedGlobalLabel}`);
  out.push(
    `  ${t('repBreakdown', {
      tsl: summary.breakdown.tsl,
      courbes: summary.breakdown.courbes,
      grading: summary.breakdown.colorGrading,
    })}`
  );
  out.push(`  ${summary.text}`);
  out.push('');
  for (const pc of perColor) {
    const deltas = t('repDelta', {
      h: Math.round(pc.deltas.h),
      s: Math.round(pc.deltas.s),
      l: Math.round(pc.deltas.l),
    });
    out.push(
      `  ${pc.hexOrigine.toUpperCase()} → ${pc.hexCible.toUpperCase()} (${pc.pourcentage.toFixed(1)}%) — ${t(pc.band.labelKey)}`
    );
    out.push(`     ${t('repRecommended')} : ${t(pc.recommendedLabelKey)} · ${deltas}`);
    out.push(`     ${pc.techniques[pc.recommended].text}`);
  }
  return out.join('\n');
}

/**
 * Construit le rapport texte complet.
 * @param {Object} args
 * @param {Array} args.colors - palette courante
 * @param {Object} args.detected - schéma détecté (detectScheme)
 * @param {string|null} args.harmonyKey - schéma cible sélectionné (facultatif)
 * @param {string|null} args.atmosphereKey - ambiance sélectionnée (facultatif)
 * @returns {string}
 */
export function buildReport({ colors = [], detected, harmonyKey = null, atmosphereKey = null, t, lang = 'fr' }) {
  const tx = t || fallbackT;
  const now = new Date();
  const locale = lang === 'en' ? 'en-GB' : 'fr-FR';
  const dateStr = now.toLocaleDateString(locale) + ' ' + now.toLocaleTimeString(locale);
  const out = [];

  out.push(tx('repTitle'));
  out.push(line('═'));
  out.push(tx('repGenerated', { date: dateStr }));
  out.push('');

  // Couleurs
  out.push(tx('repPalette'));
  out.push(line());
  colors.forEach((c, i) => out.push(fmtColor(c, i)));
  out.push('');

  // Harmonie détectée
  if (detected) {
    out.push(tx('repDetected'));
    out.push(line());
    out.push(`  ${tx('repScheme')} : ${tx(detected.labelKey)}`);
    out.push(`  ${tx('repConfidence')} : ${Math.round(detected.score * 100)}%`);
    out.push(`  ${tx('repHueFamilies')} : ${detected.hueGroups ? detected.hueGroups.length : '—'}`);
    if (detected.neutralRatio > 0.15) {
      out.push(`  ${tx('repNeutralShare')} : ${Math.round(detected.neutralRatio * 100)}%`);
    }
    out.push(`  ${tx(detected.detailsKey)}`);
    out.push('');
  }

  // Transformation vers un schéma d'harmonie cible
  if (harmonyKey) {
    const tr = computeSchemeTransform(colors, harmonyKey);
    out.push(tx('repTransform', { label: tx(tr.labelKey).toUpperCase() }));
    out.push(line());
    out.push(`  ${tx('repDisruption')} : ${Math.round(tr.disruption)}%`);
    out.push(`  ${tx(tr.adviceKey)}`);
    out.push(`  ${tx('repHueMoves')}`);
    tr.mappings.forEach((m) => {
      const shift = m.isNeutral ? tx('neutralLabel') : `${m.shift > 0 ? '+' : ''}${Math.round(m.shift)}°`;
      out.push(`    ${m.original.hex.toUpperCase()} → ${m.newHex.toUpperCase()} (${m.original.percent.toFixed(1)}%) · ${shift}`);
    });
    out.push('');
    out.push(`  ${tx('repEditing')}`);
    const transforms = tr.mappings.map((m) => ({
      hexOrigine: m.original.hex,
      hexCible: m.newHex,
      hslOrigine: m.original.hsl,
      hslCible: m.newHsl,
      pourcentage: m.original.percent,
    }));
    out.push(guidanceToText(transforms, 'harmony', tx));
    out.push('');
  }

  // Transformation vers une ambiance
  if (atmosphereKey) {
    const atmo = ATMOSPHERES.find((a) => a.key === atmosphereKey);
    const preview = applyAtmosphere(colors, atmosphereKey);
    out.push(tx('repAtmosphere', {
      label: (atmo ? tx(atmo.labelKey) : atmosphereKey).toUpperCase(),
    }));
    out.push(line());
    if (atmo) out.push(`  ${tx(atmo.descKey)}`);
    out.push(`  ${tx('repNewColors')}`);
    preview.forEach((p) => {
      out.push(`    ${p.original.hex.toUpperCase()} → ${p.newHex.toUpperCase()} (${p.percent.toFixed(1)}%)`);
    });
    out.push('');
    out.push(`  ${tx('repEditing')}`);
    const transforms = preview.map((p) => ({
      hexOrigine: p.original.hex,
      hexCible: p.newHex,
      hslOrigine: p.original.hsl,
      hslCible: p.newHsl,
      pourcentage: p.percent != null ? p.percent : p.original.percent,
    }));
    out.push(guidanceToText(transforms, 'atmosphere', tx));
    out.push('');
  }

  out.push(line('═'));
  out.push(tx('repFooter'));
  return out.join('\n');
}

export async function saveAnalysis(id, analysis) {
  if (typeof localStorage === 'undefined') return;
  const key = 'ca_analysis_' + id;
  localStorage.setItem(key, JSON.stringify({ ts: Date.now(), ...analysis }));
}

export async function loadAnalysis(id) {
  if (typeof localStorage === 'undefined') return null;
  const key = 'ca_analysis_' + id;
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

export async function listAnalyses() {
  if (typeof localStorage === 'undefined') return [];
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('ca_analysis_')) out.push(k.replace('ca_analysis_', ''));
  }
  return out;
}
export function buildCsv(colors = []) {
  const rows = [['index', 'hex', 'r', 'g', 'b', 'h', 's', 'l', 'pourcentage']];
  colors.forEach((c, i) => {
    rows.push([
      i + 1,
      c.hex.toUpperCase(),
      c.rgb.r,
      c.rgb.g,
      c.rgb.b,
      Math.round(c.hsl.h),
      Math.round(c.hsl.s),
      Math.round(c.hsl.l),
      c.percent.toFixed(1),
    ]);
  });
  return rows.map((r) => r.join(';')).join('\n');
}
