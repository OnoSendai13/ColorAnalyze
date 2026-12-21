# ColorAnalyze

Version actuelle : **1.6.0** · [Changelog](CHANGELOG.md)

Application **Expo (iOS + Android + Web)** d'analyse chromatique a partir d'une image.
Tout le traitement est realise **100 % cote client** — aucune donnee n'est envoyee a un serveur.
Interface bilingue **francais / anglais**, avec **theme clair et sombre**.

## Fonctionnalites

- **Onboarding** — carrousel de visite guidee au premier lancement (5 ecrans illustres). Ne se reaffiche plus apres le premier passage (persistance `AsyncStorage`).
- **Import d'image** — depuis la galerie ou une capture d'ecran (`expo-image-picker`), avec glisser-deposer sur le web. Dropzone animee (marching ants). Bandeau de confidentialite.
- **Extraction des couleurs dominantes** — algorithme **k-means** en JS pur, avec choix automatique du nombre de couleurs (5 a 10) via une methode du coude simplifiee. Affiche les codes **HEX**, les valeurs **HSL** et le **pourcentage** de chaque couleur.
- **Edition de la palette** — suppression, fusion ponderee de couleurs, reglage du nombre de teintes (5 -> 10) et reinitialisation. Les surfaces se renormalisent a 100 %.
- **Roue chromatique (SVG)** — placement des couleurs selon la teinte (angle) et la saturation (rayon). Modes **RGB** et **CMY** avec anneau adapte a chaque modele, labels de primaires, et explication repliable.
- **Detection du schema de couleurs** — Monochromatique, Analogique, Complementaire, Split-Complementaire, Triadique, Tetradique (carre), Double Split-Complementaire.
- **Schemas alternatifs & score de disruption** — visualisation des decalages de teinte necessaires + **score de disruption** pondere (barre animee). Encart « Comment ce score est calcule ? » avec detail par couleur.
- **Previsualisation photo avant/apres** — re-teintage en direct via `<canvas>` (web), apercu de repli sur mobile.
- **Ambiances** — 10 filtres d'ambiance (Ete, Hiver, Nostalgie, Sepia, Joie, Tristesse, Pastel, Neon, Vintage, Mystere).
- **Consignes de retouche** — instructions concretes (TSL / Courbes / Color Grading) declinees pour 12 logiciels d'edition.
- **Export** — rapport texte structure, JSON, CSS, SASS, CSV.
- **A propos / Mentions legales** — politique de confidentialite, conditions d'utilisation, credits & licences, contact, evaluation. Conforme Google Play & Apple App Store.
- **Internationalisation** — francais et anglais, changement en temps reel via un segmented control dans le header.
- **Theme clair / sombre** — detecte automatiquement les preferences systeme, basculable manuellement.
- **Animations** — pill slider sur les onglets, fade-in en cascade, barre de disruption animee, chevrons rotatifs, transitions douces clair/sombre, dropzone marching ants.

## Stack technique

- Expo SDK 57 · React Native 0.86 · React 19
- `expo-image-picker`, `expo-image-manipulator`, `expo-clipboard`
- `react-native-svg` (roue chromatique) · `@expo/vector-icons` (icones Feather)
- `react-native-safe-area-context` (insets systeme sous edge-to-edge)
- `@react-native-async-storage/async-storage` (persistance onboarding)
- `upng-js` (decodage PNG cote natif pour lire les pixels sans backend)
- Aucune librairie UI lourde : React Native core + `StyleSheet`, theme maison

## Architecture

```
App.js                          # Point d'entree, onboarding conditionnel, navigation
lib/
  theme.js                      # theme clair/sombre, tokens, ThemeContext, ThemeToggle
  i18n.js                       # LanguageProvider, useLang(), dictionnaires FR/EN (257 cles)
  onboarding.js                 # persistance AsyncStorage du flag premier lancement
  colorConversions.js           # RGB <-> HSL <-> HEX, distances de teinte
  colorAnalysis.js              # k-means, extraction des couleurs dominantes
  colorHarmony.js               # detection de schema, schemas alternatifs, disruption
  paletteEdit.js                # suppression, fusion ponderee, renormalisation
  atmospheres.js                # transformations HSL des ambiances
  editingGuidance.js            # consignes TSL / Courbes / Color Grading + liste logiciels
  imagePixels.js                # lecture des pixels (canvas web / PNG natif)
  imageRecolor.js               # re-teintage de la photo (canvas web)
  report.js                     # generation du rapport texte, JSON, CSV, CSS, SASS (FR/EN)
docs/
  ANDROID_BUILD.md              # chaine de build Android + imperatifs Google Play
  privacy/, privacy-en/         # politique de confidentialite (GitHub Pages)
  terms/, terms-en/             # conditions d'utilisation
scripts/
  build-android.cmd             # build Gradle (APK / AAB) avec detection JDK/SDK
  open-android-studio.cmd       # ouverture du projet dans Android Studio
plugins/
components/
  OnboardingCarousel.js         # carrousel de visite guidee (5 slides SVG)
  LegalScreen.js                # mentions legales, confidentialite, contact, credits
  LanguageMenu.js               # selecteur FR/EN segmented control
  ColorWheel.js                 # roue chromatique SVG (RGB / CMY) + primaires
  ColorPalette.js               # palette extraite + edition (HEX + %)
  HarmonyPanel.js               # schema detecte + alternatives + score disruption
  ImagePreview.js               # previsualisation photo avant/apres
  AtmospherePanel.js            # boutons d'ambiance + previsualisation
  EditingGuidance.js            # consignes de retouche par logiciel
```

## Demarrage

```bash
npm install

# Web
npm run web

# Mobile (via l'app Expo Go)
npm start        # puis scanner le QR code
npm run android
npm run ios      # necessite macOS
```

## Conformite stores

L'application est prete pour une soumission Google Play et Apple App Store :

- **Politique de confidentialite** integree (ecran « A propos ») + version en
  ligne publique : <https://onosendai13.github.io/ColorAnalyze/privacy>
- **Conditions d'utilisation** integrees (+ en ligne : `/terms`)
- **Pas de collecte de donnees** — Data Safety form simplifiee
- **Pas de publicite, pas d'achat integre**
- **Convient a tous les ages** (pas de contenu inapproprie)
- **Contact e-mail** accessible depuis l'app (neuro.bdr@gmail.com)
- **Noter l'application** + **Signaler un bug** (mail pre-rempli) dans « A propos »
- **Effacement des donnees locales** en un bouton
- **Onboarding** conforme aux guidelines (valeur ajoutee immediate, pas de mur de texte)
- `NSPhotoLibraryUsageDescription` configure pour iOS
- Android : `targetSdk` / `compileSdk` / `minSdk` **36** (exigence Google Play du 31 aout 2026) — aucune permission de galerie requise, le Photo Picker système suffit
- Android : **R8 activé** sur le build release (obscurcissement + reduction des ressources). Les regles ProGuard sont regenerees a chaque prebuild par `plugins/withProguardRules.js`, y compris celles de React Native. Mesure : DEX **21,17 Mo -> 8,82 Mo (-58 %)**, 37 % des classes renommees.
- Android : **edge-to-edge** conforme — les attributs `statusBarColor` / `navigationBarColor` (obsoletes depuis Android 15, injectes par Expo SDK 57) sont retires au prebuild par `plugins/withEdgeToEdgeCompat.js`, et l'interface utilise `react-native-safe-area-context` pour respecter les barres systeme.

### Build Android

```bash
npm run prebuild:android     # genere le projet natif depuis app.json
npm run android:studio       # ouvre android/ dans Android Studio
npm run android:debug        # APK de test
npm run android:aab          # AAB pour Google Play
```

Chaine d'outils : JDK 17 auto-provisionne par Gradle (foojay), SDK Android API 36 + build-tools 36.0.0,
Gradle 9.3.1 (wrapper), Android Studio 2026.2.2.9.
Details, signature et tableau de conformite : [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md).

## Notes

- Le traitement des couleurs est integralement local (navigateur / appareil) — aucune donnee n'est transmise.
- Sur le web, les pixels sont lus via un `<canvas>` ; sur mobile, l'image est redimensionnee en PNG puis decodee en JS pur (`upng-js`).
- La previsualisation photo avant/apres est optimisee pour le web (re-teintage `<canvas>`) ; sur mobile, un apercu de repli est presente.

## Changelog

Voir [CHANGELOG.md](CHANGELOG.md) pour l'historique des versions.
