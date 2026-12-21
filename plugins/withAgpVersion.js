// plugins/withAgpVersion.js
// Force la version de l'Android Gradle Plugin dans le buildscript classpath.
//
// Pourquoi : Android Studio affiche une notification « upgrade this project's
// Android Gradle Plugin from 8.12.0 to 8.13.2 » que son interface ne sait
// pas appliquer. La raison est que la version n'est PAS ecrite dans le projet :
// `android/build.gradle` declare `classpath('com.android.tools.build:gradle')`
// SANS version, et la version vient du version catalog du buildscript, lui-meme
// alimente par celui du plugin React Native
// (`node_modules/@react-native/gradle-plugin/gradle/libs.versions.toml`,
// `agp = "8.12.0"`). Un catalog genere n'est pas editable dans l'IDE.
//
// Comment : on ajoute une `resolutionStrategy.eachDependency` sur le
// classpath du buildscript, qui force la version de `com.android.tools.build:
// gradle`. C'est le SEUL niveau qui fonctionne ici :
//
//  - `pluginManagement.resolutionStrategy.eachPlugin` ne s'applique qu'aux
//    plugins demandes via le DSL `plugins { }`, pas a un `buildscript { }` ;
//  - surcharger l'alias `agp` du version catalog ne fonctionne pas non plus :
//    Gradle refuse de redefinir un alias deja present dans le catalog.
//
// Pourquoi un plugin : `android/` est genere par `expo prebuild` et n'est pas
// versionne. Une edition directe de `android/build.gradle` serait perdue au
// prochain prebuild --clean. Ce plugin reapplique la modification a chaque
// prebuild, comme `plugins/withGradleJdk17.js` pour le daemon JVM.
//
// Compatibilite verifiee : AGP 8.13 exige Gradle >= 8.13 (on a 9.3.1),
// JDK 17 (daemon provisionne par foojay) et supporte l'API level 36.

const { withDangerousMod } = require('@expo/config-plugins');

const AGP_VERSION = '8.13.2';
const AGP_GROUP = 'com.android.tools.build';
const AGP_MODULE = 'gradle';

const MARKER = '// --- rules-managed-by:withAgpVersion ---';

const RESOLUTION_BLOCK = `
${MARKER}
  // AGP ${AGP_VERSION} : la version de com.android.tools.build:gradle n'est
  // ecrite nulle part dans le projet (catalog du plugin React Native). On la
  // force ici, au seul endroit ou elle est resolue pour ce classpath.
  configurations.classpath.resolutionStrategy.eachDependency { details ->
    if (details.requested.group == '${AGP_GROUP}' &&
        details.requested.name == '${AGP_MODULE}') {
      details.useVersion '${AGP_VERSION}'
      details.because 'Mise a jour AGP 8.12.0 -> ${AGP_VERSION} (demande Android Studio)'
    }
  }
`;

module.exports = function withAgpVersion(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const buildGradlePath = require('path').join(
        cfg.modRequest.platformProjectRoot,
        'build.gradle'
      );
      const fs = require('fs');
      if (!fs.existsSync(buildGradlePath)) return cfg;

      let content = fs.readFileSync(buildGradlePath, 'utf8');

      // Idempotent : on retire le bloc precedent avant de le reinserer.
      const markerIndex = content.indexOf(MARKER);
      if (markerIndex !== -1) {
        content = content.slice(0, markerIndex).trimEnd();
      }

      // On insere le bloc juste avant le `dependencies {` du buildscript, pour
      // que la resolutionStrategy soit declaree avant la resolution.
      const depsIndex = content.indexOf('dependencies {');
      if (depsIndex === -1) return cfg;

      // On verifie qu'on est bien dans le buildscript (le premier `dependencies`
      // du fichier est celui du buildscript).
      const buildscriptIndex = content.indexOf('buildscript {');
      if (buildscriptIndex === -1 || depsIndex < buildscriptIndex) return cfg;

      content =
        content.slice(0, depsIndex).trimEnd() +
        '\n' +
        RESOLUTION_BLOCK +
        '\n  ' +
        content.slice(depsIndex);

      fs.writeFileSync(buildGradlePath, content, 'utf8');
      return cfg;
    },
  ]);
};
