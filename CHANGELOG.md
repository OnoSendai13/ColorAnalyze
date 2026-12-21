# Changelog

## [1.6.0] - 2026-12-21

> Bundle 16 (versionCode 16). Regroupe les corrections de detection des
> schemas de couleurs, les trois avertissements Play (DEX, memoire,
> edge-to-edge), la mise a jour de l'Android Gradle Plugin et la
> documentation. **A tester sur un appareil reel avant soumission** (R8).

### Android - Android Gradle Plugin 8.12.0 -> 8.13.2
- Android Studio affichait la notification « upgrade AGP to 8.13.2 » sans pouvoir l'appliquer : la version n'est ecrite nulle part dans le projet. `android/build.gradle` declare `classpath('com.android.tools.build:gradle')` sans version, et elle vient du version catalog du buildscript, alimente par celui du plugin React Native (`agp = "8.12.0"`).
- Correction appliquee via `buildscript.configurations.classpath.resolutionStrategy.eachDependency`, au seul endroit ou la version est resolue pour ce classpath. Un `pluginManagement.resolutionStrategy` ne fonctionne pas (il ne vise que le DSL `plugins { }`), et surcharger l'alias `agp` du catalog est refuse par Gradle.
- Rendu durable par `plugins/withAgpVersion.js` : `android/` est genere et non versionne, la modification doit etre reappliquee a chaque prebuild.
- Compatibilite verifiee : AGP 8.13 exige Gradle >= 8.13 (on a 9.3.1), JDK 17 et supporte l'API level 36.

### Android - obfuscation R8 activee (avertissement Play « optimisation DEX »)
- Les regles ProGuard etaient ecrites mais **R8 n'etait jamais active** : mesure sur le bundle reel, 0 classe obfusquee sur 17 856, DEX de 21,17 Mo. L'obscurcissement demande par Google n'etait donc pas en place.
- `app.json` : `enableMinifyInReleaseBuilds: true` + `enableShrinkResourcesInReleaseBuilds: true` via `expo-build-properties`.
- `plugins/withProguardRules.js` : ajout des **regles natives de React Native** (`reactnative.pro`), qui ne sont referencees par aucun `proguardFiles` du build.gradle genere par Expo. Sans elles, R8 casse l'app au runtime (crash au demarrage) sans le signaler a la compilation.
- Resultat mesure sur le bundle : 37 % des classes renommees, DEX **21,17 Mo -> 8,82 Mo (-58 %)**, methodes 144 504 -> 77 432. Permissions inchangees, aucune permission sensible.
- **Reste a faire : tester ce build sur un appareil reel** avant de soumettre le bundle 16.

### Correction - detection des schemas de couleurs
- Une photo a dominante orange (fond orange, tenue creme) etait classee « complementaire » alors qu'elle ne contient aucun bleu. Deux defauts dans `lib/colorHarmony.js` :
  - chaque famille de teintes pouvait etre creditee sur PLUSIEURS cibles du schema, et rien n'exigeait que les teintes caracteristiques du schema soient reellement presentes ;
  - le creme (S=53 %) comptait comme une famille de teintes, alors qu'un ivoire a un chroma absolu de 9,8 % — c'est un blanc teinte, pas une couleur franche.
- Corrections : appariement optimal des cibles aux familles ; schemas « stricts » (complementaire, split, triadique, tetradique, double split) ecartes si une de leurs teintes distinctives est absente ; seuil de significativite a 12 % (un accent de quelques pour cent ne decide plus du schema) ; `isNeutralColor()` base sur le chroma absolu, utilise pour la detection ET la recoloration de la previsualisation.
- Resultats : photo mode (fond orange, tenue creme) -> **monochromatique**, 1 famille de teintes, 24 % de neutres. Photo du port de Calvi (Corse) au coucher du soleil -> **analogique**, 1 famille, ~22 % de neutres. Stable sur les 6 filtres de redimensionnement image.
- Test de reference ajoute : `tests/colorSchemes.test.mjs` (11 cas, `npm test`).

### Correction - memoire (avertissement Play)
- L'apercu principal n'affiche plus le fichier original : le `<Image>` de React Native decodait la source a sa pleine resolution (~34 Mo decompresses pour une photo 4776x7164) alors qu'il n'affiche que 220 px de haut. Nouvelle fonction `makeDisplayUri()` dans `lib/nativePreview.js` : data URI JPEG de 720 px de large, soit ~1 Mo.
- Import d'image : `quality: 1` -> `quality: 0.8` (le pickeur re-encode, on ne conserve plus l'original en memoire).

### Android - edge-to-edge (API obsoletes)
- Suppression de `android:statusBarColor` et `android:navigationBarColor` de `styles.xml`. Ces attributs sont **obsoletes depuis Android 15** et c'est Expo SDK 57 lui-meme qui les ajoutait, via son plugin par defaut `AndroidConfig.SystemBars.withSystemBars`. Correction par `plugins/withEdgeToEdgeCompat.js`.
- `SafeAreaView` remplace par celui de `react-native-safe-area-context`, avec `SafeAreaProvider` a la racine. Le `SafeAreaView` de react-native ignore les barres systeme sous edge-to-edge : l'interface debordait sous la barre de notifications.
- `react-native-safe-area-context@5.7.0` ajoute (version compatible Expo SDK 57).

### Documentation
- `docs/TODO.md` : liste de travail vivante (avertissements Play, etapes de publication, hygiene du depot).
- `docs/ANDROID_DEX_MEMORY.md` : diagnostic detaille des deux autres avertissements Play (optimisation DEX, utilisation de memoire) et du correctif edge-to-edge.

## [1.5.0] - 2026-12-20

### Identite visuelle
- Nouvelle icone d'application : roue chromatique RGB avec les 4 echantillons de palette au centre (remplace le placeholder Expo par defaut). Generee par `scripts/generate-icons.py`, ensemble complet livre (icone, adaptive foreground/background, monochrome, favicon, splash).

### Previsualisation mobile
- La previsualisation photo avant/apres fonctionne desormais sur Android et iOS (`lib/nativePreview.js` : pipeline PNG pur JS, sans canvas). Le message « disponible uniquement sur la version web » a ete supprime.

### Android - permissions et SDK
- Retrait de `READ_MEDIA_IMAGES` : l'app utilise le Photo Picker systeme (`PickVisualMedia`), qui donne acces a la seule photo choisie sans permission. La permission n'etait demandee par aucun code et declenchait une declaration Play Console.
- `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ/WRITE_EXTERNAL_STORAGE` et `CAMERA` explicitement bloquees dans `app.json` (`blockedPermissions`) pour qu'aucun SDK ne puisse les rajouter.
- `minSdkVersion` 24 -> 36 : plancher impose par Google Play depuis le 31 aout 2026. Le Photo Picker systeme est donc toujours disponible, et aucune permission de galerie n'est requise.
- `versionCode` 14 -> 15 (le 14 reste bloque cote Play Console).

## [1.4.0] - 2026-12-20

### Traduction — version anglaise complete
- Tous les menus, sous-menus et libelles de l'application sont desormais integralement traduits en anglais.
- Le dictionnaire i18n passe de 154 a 257 cles, strictement identiques en FR et EN (verifie par script).
- `lib/editingGuidance.js` : reecrit pour ne produire que des cles + parametres (plus aucun texte en dur) ; la fonction de traduction est injectee par l'appelant.
- `lib/colorHarmony.js` : `labelKey` / `detailsKey` / `adviceKey` pour les schemas, la detection et les conseils.
- `lib/atmospheres.js` : `labelKey` / `descKey` pour les 10 ambiances.
- `lib/report.js` : le rapport texte et l'export JSON sont integralement traduits (parametre `t` + `lang`).
- `lib/theme.js` : libelle d'accessibilite du basculement clair/sombre traduit.
- Composants concernes : `HarmonyPanel`, `AtmospherePanel`, `EditingGuidance`, `App.js`.
- Micro-corrections de ponctuation propre a l'anglais (espaces avant les deux-points, suppression des guillemets francais, zones tonales).

### Ambiances — refonte du rendu photo
- Nouveau modele de grading parametrique dans `lib/atmospheres.js` : plus aucun plancher de saturation, rotations de teinte ponderees par la chroma, split toning continu par zone de luminosite, cast limite aux pixels quasi neutres.
- Correction des franges magenta/cyan et du bruit chromatique dans le feuillage et le tartan.
- Sepia : duotone brun (teinte et saturation imposees) au lieu d'un filtre orange partiel.
- Pastel : contraste conserve (courbe matte) au lieu d'un voile laiteux ecrasant.
- Neon : split toning cyan/magenta tres reduit, saturation et hautes lumieres calmees.
- Mystere : passage d'un bi-ton magenta/cyan a un split toning continu bleu froid / ambre chaud, ombres ouvertes (suppression des aplats).
- Hiver : cast bleu attenue, teintes chaudes conservees.
- Rendu valide par captures a chaque iteration et analyse image (aucune frange chromatique parasite, aucun aplat, aucun ecretage, aucun noir bouche).

### Harmonies
- Alignement par rotation et assignation injective des familles de teintes : les harmonies ne donnaient plus toutes la meme palette sur une palette peu contrastee.

### Suppressions et correctifs
- Le mode RYB de la roue chromatique est retire : seuls RGB et CMY sont conserves (le modele RYB etait approximatif et ne correspondait pas a la roue affichee).
- La previsualisation photo avant/apres de l'onglet Harmonies se met maintenant a jour quand on change d'harmonie (le rendu precedent etait conserve a l'ecran).
- Libelle d'accessibilite du theme : l'import `useLang` manquant faisait echouer le chargement de l'application sur web (correctif applique).

## [1.3.0] - 2026-09-22

### Ajouts

#### Onboarding (premier lancement)
- Carrousel de visite guidée 5 écrans avec illustrations SVG inline (Bienvenue, Import, Palette & Roue, Harmonies & Ambiances, Confidentialité)
- Persistance du flag via `@react-native-async-storage/async-storage` — ne se réaffiche plus après le premier passage
- Bouton « Passer » et dots indicateurs cliquables ; fade-out à la fin
- Entièrement bilingue FR/EN

#### Écran « À propos » / Mentions légales
- Politique de confidentialité conforme Google Play & Apple App Store (données collectées, stockage local, services tiers, enfants, modifications)
- Conditions d'utilisation
- Crédits & licences (dépendances open-source)
- Support & contact (e-mail, signalement de bug)
- Boutons d'action rapide : Évaluer (lien store), Contact (mailto), Signaler un bug
- Accessible via le bouton ⓘ dans le header

#### Roue chromatique — fix visuel majeur
- L'anneau de fond s'adapte désormais au mode sélectionné (RGB / CMY / RYB) grâce à une nouvelle fonction `wheelAngleToHue()` (transformation inverse)
- Labels de primaires (R/G/B, C/M/Y, R/Y/B) affichés sur l'anneau extérieur
- Passage de 60 à 72 segments pour un rendu plus lisse

#### Système i18n — refonte complète
- `LanguageProvider` + hook `useLang()` via React Context — le changement de langue déclenche un re-render global
- Sélecteur de langue segmented control FR|EN (remplacement du `<select>` HTML incompatible mobile)
- ~170 clés FR/EN couvrant l'intégralité de l'interface, onboarding et mentions légales
- Fix du conflit de variable `t` dans `TABS.map()` (renommé `tabItem`)

#### Animations & micro-interactions (inspirées siteinspire.com)
- **Pill slider animé** sur les onglets (fond accent glisse via `Animated.spring`)
- **Pressed state** sur tous les `Pressable` : `translateY(1) + scale(0.97)` sur web, `opacity` sur mobile
- **LayoutAnimation** sur toutes les sections repliables (hauteur animée)
- **Rotation animée des chevrons** (180° via `Animated.timing`)
- **FadeInView** : apparition en cascade des résultats (stagger fade-in + translateY spring)
- **Barre de disruption animée** : remplissage progressif de 0% à la valeur (500ms)
- **Transition douce clair/sombre** : injection CSS globale `transition` sur web
- **Dropzone marching ants** : bordure SVG animée via CSS `@keyframes`
- **Brand dot chromatique** : 4 quadrants colorés en rotation perpétuelle lente (20s/tour)
- **Spectre chromatique décoratif** : dots colorés dans la dropzone à l'état vide

### Correctifs
- Fix `editingGuidance.js` : suppression de `generateGuidance()` (broken `await` hors `async`), export propre de `EDITING_SOFTWARE`
- Fix : tous les textes en dur remplacés par des appels `t('clé')` dans tous les composants
- Labels de section uniformisés en `textTransform: 'uppercase'` + `letterSpacing`

### Mise à jour
- `app.json` : version 1.3.0, `userInterfaceStyle: "automatic"`, `bundleIdentifier` / `package`, `NSPhotoLibraryUsageDescription`, `privacyPolicyUrl`
- Ajout de `@react-native-async-storage/async-storage` aux dépendances

## [1.2.0] - 2026-09-22

### Ajouts
- Internationalisation complète fr/en via `lib/i18n.js` avec switch FR/EN côté header
- Sélecteur de langue toggle FR/EN type interrupteur, design aligné ThemeToggle
- `LanguageMenu` composant réactif au changement de langue avec subscription

### Correctifs
- Correction des onglets Palette & Roue / Harmonies / Ambiances (active state et labels i18n)
- Suppression du `await import` auto-référentiel dans `lib/editingGuidance.js` causant SyntaxError
- Correction des imports/exports `EDITING_SOFTWARE` et nettoyage du commentaire JSDoc brisé
- Fix de la logique active des onglets : `tab === tabItem.key` et mapping correct

## [1.1.0] - 2026-09-21

### Ajouts
- Poids de présence `computeWeights` et score de disruption pondéré `disruptionScore`
- Lecture croisée RGB / CMY / RYB avec conversion RYB fidèle
- Génération de consignes de retouche TSL/HSL/Courbes/Color Grading via `generateGuidance`
- Enregistrement local des analyses : `saveAnalysis`, `loadAnalysis`, `listAnalyses` (localStorage)

### Correctifs
- RYB : conversion améliorée pour usage pro

## [1.0.1] - 2026-09-21

### Correctif

- Web : la prévisualisation photo se rafraîchit désormais lors du changement de schéma d'harmonie. Le canvas tient compte de la signature des mappings avant de peindre l'image.
