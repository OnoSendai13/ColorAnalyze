// Cas de reference : des palettes synthetiques doivent etre classees dans le
// bon schema. Verifie que la correction du scoring n'a rien casse.
//
// Les teintes sont definies en HSL (exact), pas en hex approximatif : c'est
// la source d'erreur de la premiere version de ce test.
//
// Les modules du depot sont copies dans un dossier temporaire avec des
// imports explicites ("./colorConversions.js") : Metro (le bundler Expo)
// resout les imports sans extension, mais Node en mode ESM l'exige. On ne
// modifie donc pas le code source pour les besoins du test.
//
// Usage : node tests/colorSchemes.test.mjs
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { pathToFileURL } from 'url';

const REPO = new URL('..', import.meta.url).href;
const SRC = pathToFileURL(join(REPO, 'lib')).href;

// --- copie temporaire des modules avec imports resolus ---
const tmp = mkdtempSync(join(tmpdir(), 'ca-harmony-'));
const libDir = join(REPO.replace('file:///', '').replace(/^\//, ''), 'lib');
for (const name of ['colorHarmony.js', 'colorConversions.js', 'colorAnalysis.js']) {
  const code = readFileSync(join(libDir, name), 'utf8').replace(
    /from '\.\/(\w+)'/g,
    "from './$1.js'"
  );
  writeFileSync(join(tmp, name), code, 'utf8');
}
writeFileSync(join(tmp, 'package.json'), '{"type":"module"}', 'utf8');

const { detectScheme, clusterHues, isNeutralColor } = await import(
  pathToFileURL(join(tmp, 'colorHarmony.js')).href
);
const { hslToRgb } = await import(pathToFileURL(join(tmp, 'colorConversions.js')).href);

function C(h, s, l, percent) {
  const rgb = hslToRgb({ h, s, l });
  const r = Math.round(rgb.r), g = Math.round(rgb.g), b = Math.round(rgb.b);
  return {
    rgb: { r, g, b },
    hex: `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
    hsl: { h, s, l },
    percent,
  };
}

const CASES = [
  ['orange pur (1 famille)', [C(30, 70, 55, 100)], 'monochromatique'],
  ['orange + creme proche', [C(30, 70, 55, 75), C(50, 53, 91, 25)], 'monochromatique'],
  ['orange + jaune (analogue)', [C(30, 70, 55, 55), C(60, 70, 55, 45)], 'analogique'],
  ['orange + bleu (complementaire)', [C(30, 70, 55, 50), C(210, 70, 55, 50)], 'complementaire'],
  ['orange + cyan + bleu (split)', [C(30, 70, 55, 50), C(180, 70, 55, 25), C(240, 70, 55, 25)], 'splitComplementaire'],
  ['rouge + vert + bleu (triadique)', [C(0, 70, 55, 40), C(120, 70, 55, 30), C(240, 70, 55, 30)], 'triadique'],
  ['4 couleurs a 90 degres (tetradique)', [C(0, 70, 55, 25), C(90, 70, 55, 25), C(180, 70, 55, 25), C(270, 70, 55, 25)], 'tetradique'],
  ['orange + ambre + bleu + cyan (double split)', [C(30, 70, 55, 25), C(60, 70, 55, 25), C(210, 70, 55, 25), C(240, 70, 55, 25)], 'doubleSplit'],
  ['orange 92% + bleu 8% (accent)', [C(30, 70, 55, 92), C(210, 70, 55, 8)], 'monochromatique'],
  ['photo orange/creme/noir (cas reel)', [
    C(24, 67, 73, 29), C(50, 53, 91, 24), C(26, 59, 61, 15),
    C(23, 57, 46, 12), C(23, 55, 30, 10), C(25, 64, 14, 10),
  ], 'monochromatique'],
];

let ko = 0;
console.log('=== CAS DE REFERENCE ===\n');
for (const [nom, palette, attendu] of CASES) {
  const det = detectScheme(palette);
  const ok = det.key === attendu;
  if (!ok) ko++;
  const groups = clusterHues(palette, 25);
  console.log(`${ok ? 'OK  ' : 'KO  '} ${nom}`);
  console.log(`        attendu=${attendu}  obtenu=${det.key}  score=${det.score.toFixed(3)}  familles=${groups.length}  neutres=${(det.neutralRatio * 100).toFixed(0)}%`);
}

// Le creme ne doit PAS compter comme une famille de teintes.
const creme = C(50, 53, 91, 25);
if (isNeutralColor(creme)) {
  console.log('\nOK   le creme (S=53 %, chroma 9,8 %) est bien classe neutre');
} else {
  ko++;
  console.log('\nKO   le creme devrait etre neutre');
}

console.log(`\n${CASES.length + 1 - ko}/${CASES.length + 1} verifications correctes`);
process.exit(ko === 0 ? 0 : 1);
