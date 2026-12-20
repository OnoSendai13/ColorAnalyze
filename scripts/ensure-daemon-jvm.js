// scripts/ensure-daemon-jvm.js
// Garantit que android/gradle/gradle-daemon-jvm.properties existe et pointe
// sur un JDK 17 (le JBR JDK 25 d'Android Studio casse la generation Prefab).
//
// Ce fichier est cree par Android Studio lors du premier Sync. Apres un
// prebuild --clean il disparait : Gradle retombe alors sur son launcher
// (le JBR JDK 25) et le build C/C++ de React Native echoue.
//
// On ecrit donc le fichier s'il manque, ou si la version/toolchain URL
// ne correspond pas a un JDK 17.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'android', 'gradle', 'gradle-daemon-jvm.properties');

// Package foojay : Temurin JDK 17, windows x64, zip.
const FOOJAY_JDK17_X64_WINDOWS =
  'https\\://api.foojay.io/disco/v3.0/ids/cfc837d689e6ad2bd65c51776cd1a4e3/redirect';

const EXPECTED = [
  'toolchainVersion=17',
  `toolchainUrl.WINDOWS.X86_64=${FOOJAY_JDK17_X64_WINDOWS}`,
];

function main() {
  if (!fs.existsSync(path.dirname(FILE))) {
    console.log('[INFO] android/gradle absent - prebuild a relancer.');
    return;
  }

  let lines = [];
  if (fs.existsSync(FILE)) {
    lines = fs.readFileSync(FILE, 'utf8').split(/\r?\n/).filter(Boolean);
  }

  let changed = false;

  // Remplace ou ajoute toolchainVersion.
  const versionIdx = lines.findIndex((l) => l.startsWith('toolchainVersion='));
  if (versionIdx === -1) {
    lines.push('toolchainVersion=17');
    changed = true;
  } else if (lines[versionIdx] !== 'toolchainVersion=17') {
    lines[versionIdx] = 'toolchainVersion=17';
    changed = true;
  }

  // Remplace ou ajoute l'URL foojay Windows x64.
  const urlIdx = lines.findIndex((l) => l.startsWith('toolchainUrl.WINDOWS.X86_64='));
  const expectedUrl = `toolchainUrl.WINDOWS.X86_64=${FOOJAY_JDK17_X64_WINDOWS}`;
  if (urlIdx === -1) {
    lines.push(expectedUrl);
    changed = true;
  } else if (lines[urlIdx] !== expectedUrl) {
    lines[urlIdx] = expectedUrl;
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(FILE, lines.join('\n') + '\n', 'utf8');
    console.log('[OK] gradle-daemon-jvm.properties : toolchainVersion=17 + URL foojay JDK 17');
  } else {
    console.log('[OK] gradle-daemon-jvm.properties deja correct.');
  }

  // Verification finale.
  const final = fs.readFileSync(FILE, 'utf8');
  for (const expected of EXPECTED) {
    if (!final.includes(expected)) {
      console.error(`[ERREUR] "${expected}" absent de ${FILE}`);
      process.exit(1);
    }
  }
}

main();
