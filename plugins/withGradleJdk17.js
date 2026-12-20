// plugins/withGradleJdk17.js
// Configure le daemon Gradle pour utiliser un JDK 17.
//
// Pourquoi : Android Studio 2026.2.3 embarque un JBR base sur JDK 25 et
// ecrit android/gradle/gradle-daemon-jvm.properties avec
// `toolchainVersion=25`. Sous JDK 25, la generation Prefab (C/C++ natif de
// React Native) echoue et le Sync Project de l'IDE tombe sur :
//   ":app debug:x86 failed to configure C/C++"
//   WARNING: A restricted method in java.lang.System has been called
//
// On force donc `toolchainVersion=17` dans gradle-daemon-jvm.properties.
// Ce fichier contient aussi les `toolchainUrl.*` (foojay) : si aucun JDK 17
// n'est installe sur la machine, Gradle telecharge automatiquement le sien
// dans ~/.gradle/jdks. Aucun JDK systeme n'est donc impose.
//
// Point d'attention : l'URL foojay de gradle-daemon-jvm.properties est
// generee par la tache `updateDaemonJvm` pour une version donnee. Si elle
// pointe vers un JDK 25 (comme celle generee par Android Studio), le
// provisioning echoue ("doesn't satisfy the specification"). On la remplace
// donc par une URL foojay stable pour un JDK 17 x64 Windows.
//
// On retire aussi `org.gradle.java.home` s'il traine dans gradle.properties :
// il forcerait un chemin local, alors que le daemon sait se gerer seul.

const { withDangerousMod, withSettingsGradle } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const FOOJAY_PLUGIN = 'org.gradle.toolchains.foojay-resolver-convention';
const FOOJAY_VERSION = '0.10.0';

// Package foojay : Temurin JDK 17, windows x64, zip (le format qu'attend
// Gradle pour un toolchain JDK portable).
const FOOJAY_JDK17_X64_WINDOWS =
  'https\\://api.foojay.io/disco/v3.0/ids/cfc837d689e6ad2bd65c51776cd1a4e3/redirect';

module.exports = function withGradleJdk17(config) {
  // 0. Activer le resolver foojay dans settings.gradle : sans lui, Gradle ne
  //    sait pas telecharger un JDK 17 s'il n'est pas installe sur la machine.
  config = withSettingsGradle(config, (cfg) => {
    let s = cfg.modResults.contents;

    if (!s.includes('gradlePluginPortal()')) {
      s = s.replace(
        /pluginManagement\s*\{/,
        'pluginManagement {\n  repositories {\n    gradlePluginPortal()\n    google()\n    mavenCentral()\n  }'
      );
    }

    if (!s.includes(FOOJAY_PLUGIN)) {
      s = s.replace(
        /plugins\s*\{/,
        `plugins {\n  id("${FOOJAY_PLUGIN}") version "${FOOJAY_VERSION}"`
      );
    }

    cfg.modResults.contents = s;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const androidRoot = cfg.modRequest.platformProjectRoot;

      // 1. gradle-daemon-jvm.properties : toolchainVersion=17 + URL foojay JDK 17
      //    Ce fichier est cree par Android Studio au premier Sync, mais il
      //    DISPARAIT apres un `expo prebuild --clean`. Sans lui, Gradle
      //    retombe sur son launcher (JBR JDK 25) et le build C/C++ de React
      //    Native echoue. On le recree donc s'il manque.
      const daemonProps = path.join(androidRoot, 'gradle', 'gradle-daemon-jvm.properties');
      const daemonDir = path.dirname(daemonProps);
      if (!fs.existsSync(daemonDir)) {
        fs.mkdirSync(daemonDir, { recursive: true });
      }
      let daemonLines = fs.existsSync(daemonProps)
        ? fs.readFileSync(daemonProps, 'utf8').split(/\r?\n/).filter(Boolean)
        : [];

      const versionIdx = daemonLines.findIndex((l) => l.startsWith('toolchainVersion='));
      if (versionIdx === -1) daemonLines.push('toolchainVersion=17');
      else daemonLines[versionIdx] = 'toolchainVersion=17';

      const urlIdx = daemonLines.findIndex((l) => l.startsWith('toolchainUrl.WINDOWS.X86_64='));
      const expectedUrl = `toolchainUrl.WINDOWS.X86_64=${FOOJAY_JDK17_X64_WINDOWS}`;
      if (urlIdx === -1) daemonLines.push(expectedUrl);
      else daemonLines[urlIdx] = expectedUrl;

      fs.writeFileSync(daemonProps, daemonLines.join('\n') + '\n', 'utf8');

      // 2. gradle.properties : retirer org.gradle.java.home (s'il existe)
      const props = path.join(androidRoot, 'gradle.properties');
      if (fs.existsSync(props)) {
        let s = fs.readFileSync(props, 'utf8');
        if (/^org\.gradle\.java\.home=/m.test(s)) {
          s = s.replace(/^org\.gradle\.java\.home=.*\n?/gm, '');
          fs.writeFileSync(props, s, 'utf8');
        }
      }

      return cfg;
    },
  ]);

  return config;
};
