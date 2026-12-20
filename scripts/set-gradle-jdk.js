// scripts/set-gradle-jdk.js
// Configure le daemon Gradle pour utiliser un JDK 17.
//
// Pourquoi : Android Studio 2026.2.3 embarque un JBR base sur JDK 25 et
// ecrit android/gradle/gradle-daemon-jvm.properties avec
// `toolchainVersion=25`. Sous JDK 25, la generation Prefab (C/C++ natif de
// React Native) echoue et le Sync Project de l'IDE tombe sur :
//   ":app debug:x86 failed to configure C/C++"
//   WARNING: A restricted method in java.lang.System has been called
//
// On force donc `toolchainVersion=17`. Aucun JDK systeme n'est impose :
// si aucun JDK 17 n'est installe, Gradle telecharge automatiquement le
// sien dans ~/.gradle/jdks (URLs foojay deja presentes dans le fichier).

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const propsPath = path.join(ANDROID_DIR, 'gradle.properties');
const daemonProps = path.join(ANDROID_DIR, 'gradle', 'gradle-daemon-jvm.properties');

if (!fs.existsSync(ANDROID_DIR)) {
  console.log('[INFO] Dossier android absent - prebuild a relancer.');
  process.exit(0);
}

// 1. Retirer org.gradle.java.home : le launcher peut rester le JBR de
//    l'IDE, c'est le daemon qui doit etre en 17.
if (fs.existsSync(propsPath)) {
  let s = fs.readFileSync(propsPath, 'utf8');
  if (/^org\.gradle\.java\.home=/m.test(s)) {
    s = s.replace(/^org\.gradle\.java\.home=.*\n?/gm, '');
    fs.writeFileSync(propsPath, s, 'utf8');
    console.log('[OK] org.gradle.java.home retire (le daemon gere son propre JDK).');
  }
}

// 2. Forcer la version de toolchain du daemon a 17 et l'URL foojay vers un
//    JDK 17 x64 Windows. L'URL generee par Android Studio (updateDaemonJvm)
//    pointe vers un JDK 25, qui ne satisfait pas la specification du
//    toolchain et fait echouer le provisioning automatique.
const FOOJAY_JDK17_X64_WINDOWS =
  'https\\://api.foojay.io/disco/v3.0/ids/cfc837d689e6ad2bd65c51776cd1a4e3/redirect';

if (fs.existsSync(daemonProps)) {
  let s = fs.readFileSync(daemonProps, 'utf8');
  s = s.replace(/^toolchainVersion=.*$/m, 'toolchainVersion=17');
  s = s.replace(
    /^toolchainUrl\.WINDOWS\.X86_64=.*$/m,
    `toolchainUrl.WINDOWS.X86_64=${FOOJAY_JDK17_X64_WINDOWS}`
  );
  fs.writeFileSync(daemonProps, s, 'utf8');
  console.log('[OK] toolchainVersion=17 + URL foojay JDK 17');
} else {
  console.log('[INFO] gradle-daemon-jvm.properties absent - prebuild a relancer.');
}
