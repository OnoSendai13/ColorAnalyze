// plugins/withAndroidReleaseSigning.js
// Injecte une signingConfig "release" dans android/app/build.gradle au moment
// du prebuild (Expo CNG), afin que le bundle AAB produit en local soit signe
// avec la cle d'upload Play et non avec la cle de debug.
//
// Les identifiants sont lus dans android/gradle.properties :
//   COLORANALYZE_UPLOAD_STORE_FILE=coloranalyze-upload.jks
//   COLORANALYZE_UPLOAD_KEY_ALIAS=coloranalyze
//   COLORANALYZE_UPLOAD_STORE_PASSWORD=...
//   COLORANALYZE_UPLOAD_KEY_PASSWORD=...
//
// Si ces proprietes sont absentes, la signingConfig release retombe sur la
// cle de debug : le build passe, mais l'upload Play est refuse.

const { withAppBuildGradle } = require('@expo/config-plugins');

const RELEASE_SIGNING_BLOCK = [
  '',
  '        release {',
  "            storeFile file(project.findProperty('COLORANALYZE_UPLOAD_STORE_FILE') ?: 'debug.keystore')",
  "            storePassword project.findProperty('COLORANALYZE_UPLOAD_STORE_PASSWORD') ?: 'android'",
  "            keyAlias project.findProperty('COLORANALYZE_UPLOAD_KEY_ALIAS') ?: 'androiddebugkey'",
  "            keyPassword project.findProperty('COLORANALYZE_UPLOAD_KEY_PASSWORD') ?: 'android'",
  '        }',
].join('\n');

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;

    let contents = cfg.modResults.contents;

    // Localiser le bloc "signingConfigs { ... }".
    const signingStart = contents.indexOf('signingConfigs {');
    if (signingStart === -1) return cfg;
    const signingEnd = contents.indexOf('\n    }', signingStart);
    if (signingEnd === -1) return cfg;

    const signingBlock = contents.slice(signingStart, signingEnd);

    // Ne rien faire si une signingConfig release existe deja.
    if (/^\s*release\s*\{/m.test(signingBlock)) return cfg;

    // Inserer la signingConfig release juste avant la fermeture de
    // "signingConfigs { ... }" (apres le bloc debug).
    contents =
      contents.slice(0, signingEnd) +
      RELEASE_SIGNING_BLOCK +
      contents.slice(signingEnd);

    // Localiser le buildType "release" (dans buildTypes) et remplacer sa
    // signingConfig debug par la signingConfig release.
    const buildTypesStart = contents.indexOf('buildTypes {');
    if (buildTypesStart === -1) {
      cfg.modResults.contents = contents;
      return cfg;
    }
    const releaseStart = contents.indexOf('release {', buildTypesStart);
    if (releaseStart === -1) {
      cfg.modResults.contents = contents;
      return cfg;
    }
    const releaseEnd = contents.indexOf('\n        }', releaseStart);
    const releaseBlock = contents.slice(releaseStart, releaseEnd === -1 ? undefined : releaseEnd);

    const patchedReleaseBlock = releaseBlock.replace(
      'signingConfig signingConfigs.debug',
      'signingConfig signingConfigs.release'
    );

    contents =
      contents.slice(0, releaseStart) +
      patchedReleaseBlock +
      contents.slice(releaseEnd === -1 ? undefined : releaseEnd);

    cfg.modResults.contents = contents;
    return cfg;
  });
};
