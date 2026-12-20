// scripts/set-gradle-jdk.js
// Force Gradle a utiliser un JDK 17 (Temurin) au lieu du JBR JDK 25 embarque
// dans Android Studio 2026.2.3, qui fait echouer le Sync Project.
//
// 1. android/gradle.properties      -> org.gradle.java.home
// 2. android/gradle/gradle-daemon-jvm.properties -> toolchainVersion=17

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const propsPath = path.join(ANDROID_DIR, 'gradle.properties');
const daemonProps = path.join(ANDROID_DIR, 'gradle', 'gradle-daemon-jvm.properties');

const CANDIDATES = [
  'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.21.10002-hotspot',
  'C:\\Program Files\\Eclipse Adoptium\\jdk-17',
];

const jdk = CANDIDATES.find((p) => fs.existsSync(path.join(p, 'bin', 'java.exe')));
if (!jdk) {
  console.log('[INFO] JDK 17 (Temurin) introuvable - rien modifie.');
  process.exit(0);
}
if (!fs.existsSync(ANDROID_DIR)) {
  console.log('[INFO] Dossier android absent - prebuild a relancer.');
  process.exit(0);
}

// 1. org.gradle.java.home
if (fs.existsSync(propsPath)) {
  let s = fs.readFileSync(propsPath, 'utf8');
  s = s.replace(/^org\.gradle\.java\.home=.*\n?/gm, '');
  s = `${s.trimEnd()}\norg.gradle.java.home=${jdk.replace(/\\/g, '\\\\')}\n`;
  fs.writeFileSync(propsPath, s, 'utf8');
  console.log(`[OK] org.gradle.java.home = ${jdk}`);
}

// 2. toolchainVersion du daemon Gradle
if (fs.existsSync(daemonProps)) {
  let s = fs.readFileSync(daemonProps, 'utf8');
  s = s.replace(/^toolchainVersion=.*$/m, 'toolchainVersion=17');
  fs.writeFileSync(daemonProps, s, 'utf8');
  console.log('[OK] toolchainVersion=17');
}
