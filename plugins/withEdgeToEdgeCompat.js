// plugins/withEdgeToEdgeCompat.js
// Retire de styles.xml les attributs de barre systeme OBSOLETES depuis
// Android 15 (API 35) : android:statusBarColor et android:navigationBarColor.
//
// Pourquoi c'est necessaire :
// - Depuis Android 15, edge-to-edge est force pour les apps targeting API 35+.
//   Android 16 (API 36) le rend obligatoire. Les attributs statusBarColor et
//   navigationBarColor sont alors IGNORES par le systeme et Google Play
//   signale : « Votre appli utilise des API ou des parametres obsoletes pour
//   l'affichage de bord a bord ».
// - Expo SDK 57 applique par defaut AndroidConfig.SystemBars.withSystemBars,
//   qui AJOUTE ces deux attributs (valeur transparent) dans le theme AppTheme.
//   C'est donc Expo lui-meme qui introduit les attributs obsoletes.
//
// Ce plugin s'execute APRES les plugins par defaut d'Expo (les plugins
// declares dans app.json sont appliques apres withDefaultPlugins), et supprime
// les items correspondants du groupe de style AppTheme.
//
// Note : le theme reste Theme.AppCompat.DayNight.NoActionBar (pas de
// parent EdgeToEdge) -- c'est le comportement attendu par Expo SDK 57, qui
// restaure le theme par defaut via withRestoreDefaultTheme.
//
// Ce plugin ne touche pas au code JS : la gestion des insets est le role de
// react-native-safe-area-context (SafeAreaProvider + useSafeAreaInsets),
// car le SafeAreaView de react-native ne tient pas compte des barres
// systeme sous edge-to-edge (l'UI deborde sous la barre de notifications).

const { withAndroidStyles } = require('expo/config-plugins');

/** Attributs de barre systeme deprecies par Android 15+. */
const DEPRECATED_SYSTEM_BAR_ITEMS = [
  'android:statusBarColor',
  'android:navigationBarColor',
];

module.exports = function withEdgeToEdgeCompat(config) {
  return withAndroidStyles(config, (config) => {
    const styles = config.modResults?.resources?.style;
    if (!Array.isArray(styles)) {
      return config;
    }

    // On ne touche que le groupe de style principal (AppTheme).
    const appThemeIndex = styles.findIndex(
      (style) => style?.$?.name === 'AppTheme'
    );
    if (appThemeIndex === -1) {
      return config;
    }

    const items = styles[appThemeIndex].item;
    if (!Array.isArray(items)) {
      return config;
    }

    const kept = items.filter(
      (item) => !DEPRECATED_SYSTEM_BAR_ITEMS.includes(item?.$?.name)
    );

    if (kept.length !== items.length) {
      styles[appThemeIndex].item = kept;
    }

    return config;
  });
};
