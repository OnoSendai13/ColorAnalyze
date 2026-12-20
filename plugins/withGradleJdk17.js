// plugins/withGradleJdk17.js
// Force Gradle a utiliser un JDK 17 (Temurin) au lieu du JBR embarque.
//
// Pourquoi : Android Studio 2026.2.3 embarque un JBR base sur JDK 25 et
// ecrit android/gradle/gradle-daemon-jvm.properties avec
// `toolchainVersion=25`. Sous JDK 25, la generation Prefab (C/C++ natif de
// React Native) echoue et le Sync Project de l'IDE tombe sur :
//   ":app debug:x86 failed to configure C/C++"
//   WARNING: A restricted method in java.lang.System has been called
// Gradle 9.3.1 + React Native 0.86 fonctionnent avec JDK 17.
//
// Ce plugin :
//  1. ecrit org.gradle.java.home dans android/gradle.properties
//  2. remplace toolchainVersion=25 par 17 dans gradle-daemon-jvm.properties
//  3. supprime la JVM du daemon (toolchain JVM criteria) pour que Gradle
//     utilise le JDK du launcher.

const { withGradleProperties, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const JDK_CANDIDATES = [
  'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.21.10002-hotspot',
  'C:\\Program Files\\Eclipse Adoptium\\jdk-17',
];

function findJdk() {
  return JDK_CANDIDATES.find((p) =>
    fs.existsSync(path.join(p, 'bin', 'java.exe'))
  );
}

module.exports = function withGradleJdk17(config) {
  // 1. org.gradle.java.home dans gradle.properties
  config = withGradleProperties(config, (cfg) => {
    const jdk = findJdk();
    if (!jdk) return cfg;

    const items = cfg.modResults.filter(
      (item) => item.type !== 'property' || item.key !== 'org.gradle.java.home'
    );
    items.push({
      type: 'property',
      key: 'org.gradle.java.home',
      value: jdk.replace(/\\/g, '\\\\'),
    });
    cfg.modResults = items;
    return cfg;
  });

  // 2. gradle-daemon-jvm.properties : forcer la version de toolchain a 17
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const jdk = findJdk();
      if (!jdk) return cfg;

      const file = path.join(
        cfg.modRequest.platformProjectRoot,
        'gradle',
        'gradle-daemon-jvm.properties'
      );
      if (!fs.existsSync(file)) return cfg;

      let s = fs.readFileSync(file, 'utf8');
      s = s.replace(/^toolchainVersion=.*$/m, 'toolchainVersion=17');
      fs.writeFileSync(file, s, 'utf8');
      return cfg;
    },
  ]);

  return config;
};
