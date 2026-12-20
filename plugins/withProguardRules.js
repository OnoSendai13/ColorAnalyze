// plugins/withProguardRules.js
// Injecte les regles R8/ProGuard dans android/app/proguard-rules.pro.
//
// Pourquoi : android/ est genere par `expo prebuild` et n'est pas versionne
// (voir .gitignore). Un fichier proguard-rules.pro ecrit a la main serait
// perdu au prochain prebuild --clean. Ce plugin reecrit les regles a chaque
// prebuild, comme plugins/withGradleJdk17.js pour le daemon JVM.
//
// Pourquoi ces regles : activer R8 (minifyEnabled) sans elles casse l'app
// au RUNTIME, pas a la compilation. React Native, Hermes et les modules Expo
// sont atteints par reflexion ; R8 peut renommer ou supprimer une classe
// trouvee uniquement par nom.
//
// ATTENTION : ce plugin n'active PAS R8. Il ecrit seulement les regles.
// L'activation se fait dans app.json via expo-build-properties
// (android.enableProguardInReleaseBuilds / enableShrinkResourcesInReleaseBuilds).
// Voir docs/ANDROID_DEX_MEMORY.md.

const { withAppBuildGradle } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Regles minimales pour React Native 0.86 + Hermes + Expo SDK 57.
 * A retenir : conserver Hermes, le bridge React, les modules Expo, et les
 * methodes exposees au JS par annotation.
 */
const PROGUARD_RULES = `
# --- Hermes ---
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }

# --- React Native (bridge, turbomodule, JS) ---
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keep class com.facebook.react.uimanager.** { *; }

# --- Modules Expo natifs (expo-image-picker, expo-file-system, ...) ---
-keep class expo.modules.** { *; }

# --- View managers / packages custom ---
-keep class com.coloranalyze.app.viewmanagers.** { *; }
-keep class com.coloranalyze.app.** { *; }

# --- Callbacks JS invoques par reflexion ---
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
    @com.facebook.react.uimanager.annotations.ReactProp <methods>;
}

# --- Classes optionnelles de Play Core (absentes des builds hors Play) ---
-dontwarn com.google.android.play.core.**
`;

/** Marqueur qui evite d'ecraser des regles ajoutees a la main. */
const MARKER = '# --- rules-managed-by:withProguardRules ---';

module.exports = function withProguardRules(config) {
  return withAppBuildGradle(config, (config) => {
    const buildGradlePath = path.join(
      config.modRequest.platformProjectRoot,
      'app',
      'build.gradle'
    );
    if (!fs.existsSync(buildGradlePath)) {
      return config;
    }

    const rulesPath = path.join(
      config.modRequest.platformProjectRoot,
      'app',
      'proguard-rules.pro'
    );
    fs.mkdirSync(path.dirname(rulesPath), { recursive: true });

    let content = fs.existsSync(rulesPath)
      ? fs.readFileSync(rulesPath, 'utf8')
      : '';

    // Retire le bloc precedent (marqueur -> fin de fichier) pour rester idempotent.
    const markerIndex = content.indexOf(MARKER);
    if (markerIndex !== -1) {
      content = content.slice(0, markerIndex).trimEnd();
    }

    const merged = `${content}\n\n${MARKER}${PROGUARD_RULES}`;
    fs.writeFileSync(rulesPath, merged, 'utf8');

    return config;
  });
};
