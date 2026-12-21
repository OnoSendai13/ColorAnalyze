# TODO — ColorAnalyze

Liste de travail **vivante** : chaque point est coche au fur et a mesure qu'il
est traite. Ce fichier est versionne et mis a jour dans le meme commit que le
correctif correspondant.

Legende :
- `[ ]` a faire
- `[~]` en cours
- `[x]` fait
- `[!]` bloque (prevoir une decision)

---

## En attente de la production (fenetre de test ferme)

- [ ] Recruter 12 testeurs (groupe Google deja pret, reutilise depuis
      Posemetre Pro) et les inscrire a la piste fermee
- [ ] Surveiller que les 12 restent inscrits **en continu** pendant 14 jours
      (un desinscription = le compteur repart de zero)
- [ ] Jour J+14 : bouton **« Apply for production »** sur le Dashboard
- [ ] Remplir le questionnaire de demande production
- [ ] Attendre la revue production (<= 7 j), puis la revue de la release
      production (<= 7 j)

> Le bundle 15 (1.5.0) est **deja publie** en test ferme et valide par Play
> (« Publiee », revue de 25 min le 20/12/2026). Ne pas le reuploader.

> **Bundle 16 (1.6.0) UPLOADE le 21/12/2026** dans la release fermee en
> creation. Verification par la Play Console : obscurcissement **73 %**,
> minification **73 %**, R8 **mode complet**, reduction des ressources
> **optimisee**, DEX non compresse **9,26 Mo**, pages memoire **compatibles
> 16 Ko**, API cible **36**. Les **5 autorisations** sont toutes benignes
> (INTERNET, SYSTEM_ALERT_WINDOW, VIBRATE, CHECK_LICENSE,
> DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION) — aucune permission photo,
> camera, micro, localisation ni AD_ID : le formulaire « Photos et videos »
> ne se declenche pas.
>
> **Reste a faire pour le bundle 16 :**
> - [ ] Remplir les **notes de version EN** (champ `<en-US>` de la release
>       fermee, actuellement vide — c'est ce que les testeurs lisent).
> - [ ] Publier la release fermee (bouton " Publier" de la release).
> - [ ] **Tester sur un appareil reel** : R8 casse au runtime, pas a la
>       compilation. C'est le SEUL point bloquant restant du bundle 16.
> - [ ] Verifier l'edge-to-edge (debordement sous la barre de notifications)
>       sur un appareil reel — corrige dans le code (`SafeAreaProvider`),
>       jamais verifie en conditions reelles.
>
> **Prochain bundle : 17 / 1.7.0.** Le `versionCode` 16 est brule a l'upload.

---

## Correctifs a grouper dans le bundle 16

Regle : **un seul bundle 16**, pas une version par point. Attendre les
retours des testeurs, puis tout regrouper.

### Avertissement Play : optimisation DEX (< seuil)

- [x] Diagnostic : `minifyEnabled` a `false` dans le build release
      (`android.enableMinifyInReleaseBuilds` absent de `gradle.properties`).
      **Mesure sur le bundle reel : 0 classe obfusquee sur 17 856** — les
      regles ProGuard etaient ecrites mais l'obfuscation n'avait jamais ete
      branchee. Les regles seules ne suffisent pas : il faut activer R8.
- [x] Regles ProGuard injectees au prebuild via `plugins/withProguardRules.js`
      (Hermes, RN bridge/turbomodule, modules Expo, callbacks JS)
- [x] **R8 ACTIVE** dans `app.json` via `expo-build-properties` :
      `enableMinifyInReleaseBuilds: true` + `enableShrinkResourcesInReleaseBuilds: true`.
      Apres prebuild, `gradle.properties` contient bien les deux proprietes.
- [x] **Regles natives de React Native ajoutees.** `reactnative.pro`
      (`node_modules/react-native/ReactAndroid/.../bridge/reactnative.pro`)
      n'est reference par AUCUN `proguardFiles` du build.gradle genere par
      Expo : ses `-keepnames` (JavaScriptModule, NativeModule, ViewManager,
      ReactShadowNode) sont donc absents. Sans eux, R8 casse l'app au
      RUNTIME (crash au demarrage) sans le signaler a la compilation. Elles
      sont desormais reprises dans `plugins/withProguardRules.js`.
- [x] **Mesure sur le bundle R8** : 37 % des classes renommees, DEX
      **21,17 Mo -> 8,82 Mo (-58 %)**, methodes 144 504 -> 77 432, AAB
      56,7 -> 55,1 Mo. Mapping complet (27,8 Mo, 300 197 lignes) produit
      dans `android/app/build/outputs/mapping/release/mapping.txt`.
- [x] Bundle final verifie : `versionName "1.6.0"` et `versionCode` 16 lus
      dans le proto du manifeste du bundle, R8 actif sur ce meme bundle.
- [x] **AGP 8.12.0 -> 8.13.2.** Android Studio affiche la notification
      « upgrade AGP » mais son interface ne peut pas l'appliquer : la version
      n'est ecrite nulle part dans le projet. `android/build.gradle` declare
      `classpath('com.android.tools.build:gradle')` SANS version, et elle
      vient du version catalog du buildscript, alimente par celui du plugin
      React Native (`@react-native/gradle-plugin/gradle/libs.versions.toml`,
      `agp = "8.12.0"`).
      Corrections tentees et leur resultat :
      - `pluginManagement.resolutionStrategy.eachPlugin` : **sans effet** —
        ne s'applique qu'aux plugins du DSL `plugins { }`, pas a un
        `buildscript { classpath }` ;
      - `useExpoVersionCatalog { version("agp", ...) }` : **sans effet** —
        Gradle refuse de redefinir un alias deja present dans le catalog ;
      - `buildscript.configurations.classpath.resolutionStrategy.eachDependency`
        : **c'est le bon niveau** — verifie par `buildEnvironment`, qui affiche
        `com.android.tools.build:gradle:8.12.0 -> 8.13.2`.
      Rendu durable par `plugins/withAgpVersion.js` (`android/` est genere
      et non versionne : une edition directe serait perdue au prebuild).
      Compatibilite : AGP 8.13 exige Gradle >= 8.13 (on a 9.3.1), JDK 17,
      API level 36.
- [x] Point d'entree preserves : `MainActivity` et `MainApplication` non
      renommees, Hermes intact, 703 classes `expo.modules` lisibles.
- [x] Permissions du bundle R8 inchangees : `DUMP`, `INTERNET`,
      `SYSTEM_ALERT_WINDOW`, `VIBRATE` — aucune permission sensible.
- [ ] **Tester le build R8 sur un appareil reel** avant de soumettre
      (R8 casse au runtime, pas a la compilation). Aucun appareil connecte
      au moment de la correction : c'est le SEUL point restant, et il est
      bloquant pour le bundle 16.
- [ ] Verifier le pourcentage d'obfuscation dans le rapport Play.

### Avertissement Play : utilisation de memoire

Diagnostic reel (les premieres hypotheses etaient fausses) :

- [x] `App.js` : `quality: 1` -> `quality: 0.8`. L'image est re-encodee par
      le pickeur, on ne conserve plus le fichier original en memoire.
- [ ] ~~`sampleStep` pour le k-means~~ **ABANDONNE, mesure fait** : le
      `sampleStep` existe bien dans `lib/colorAnalysis.js`, mais l'analyse ne
      tourne que sur une image redimensionnee a 160 px (~38 000 pixels, soit
      150 Ko) — le k-means n'est donc PAS le poste de memoire. De plus, le
      sous-echantillonnage rendait le resultat **instable** : sur la photo
      mode, `sampleStep: 2` faisait basculer le schema de « analogique » a
      « monochromatique », et sur Calvi les teintes changeaient (H19/H28/H47
      -> H47/H27/H6). Un levier qui change la reponse de l'app ne vaut pas
      le gain. **Reste a faire : `sampleStep` si l'analyse-image grossit
      un jour.**
- [x] `App.js` : l'aperçu principal n'affiche plus le fichier original. Le
      `<Image>` de React Native decodait la source a sa pleine resolution
      (34 Mo decompresses pour une photo 4776x7164) alors qu'il n'affiche
      que 220 px de haut. Nouvelle fonction `makeDisplayUri()` dans
      `lib/nativePreview.js` : produit un data URI JPEG de 720 px de large.
      Gain : ~34 Mo -> ~1 Mo par image affichee.
- [x] `lib/nativePreview.js` : la previsualisation avant/apres etait deja
      plafonnee a 360 px (`MAX_PREVIEW`) — rien a faire de ce cote.
- [ ] `lib/imageRecolor.js` : verifier si `out` et `data` coexistent (le
      tampon de 360 px fait ~500 Ko, donc non bloquant — a confirmer sur
      appareil).
- [ ] Verifier le % de memoire dans le rapport Play apres le bundle 16.

### Avertissement Play : API edge-to-edge obsoletes

- [x] Diagnostic : `android:statusBarColor` + `android:navigationBarColor`
      dans `styles.xml` — **ajoutes par Expo SDK 57 lui-meme** via le plugin
      par defaut `AndroidConfig.SystemBars.withSystemBars`
- [x] `plugins/withEdgeToEdgeCompat.js` : retire ces deux attributs au prebuild
- [x] `App.js` : `SafeAreaView` de `react-native` -> celui de
      `react-native-safe-area-context` (le RN ne tient pas compte des barres
      systeme sous edge-to-edge)
- [x] `App.js` : `SafeAreaProvider` a la racine (sans lui, aucun inset calcule)
- [x] `react-native-safe-area-context@5.7.0` installe (compatible SDK 57)
- [ ] **Verifier sur un appareil reel** : plus de debordement sous la barre
      de notifications, en haut ET en bas

### Autres corrections issues des retours des testeurs

- [x] **Schemas de couleur : une photo orange etait classee « complementaire ».**
      Cause : `lib/colorHarmony.js` creditait chaque famille de teintes sur
      PLUSIEURS cibles a la fois, et ne verifiait pas que les teintes
      caracteristiques d'un schema etaient presentes. Sur une image a
      dominante orange (1 famille) + creme (1 famille), le « complementaire »
      l'emportait a 0,738 contre 0,734 pour l'« analogique » — un ecart de
      0,004, donc un resultat qui changeait selon le filtre de
      redimensionnement de l'image. Trois corrections :
      - appariement **optimal** (et non glouton) des cibles aux familles ;
      - un schema **strict** (complementaire, split, triadique, tetradique,
        double split) exige que **toutes** ses teintes distinctives soient
        presentes, sinon il est ecarte ;
      - seuil de significativite a **12 %** : un accent de quelques pour cent
        (un bouton, un reflet) ne decide plus du schema de l'image.
      - le **creme n'est plus une famille de teintes** : un ivoire (S=53 %) a
        un chroma absolu de 9,8 % — c'est un blanc teinte, pas une couleur
        franche. `isNeutralColor()` remplace le seuil `s > 12` partout
        (detection ET recoloration de la previsualisation).
      Verifie sur la photo reelle (mode, fond orange, tenue creme) :
      **monochromatique**, 1 famille de teintes, 24 % de neutres. Resultat
      stable sur les 6 filtres de redimensionnement.
- [ ] _(a completer au fur et a mesure des retours)_

---

## Hygiene du depot

- [x] `plugins/withGradleJdk17.js` : recree `gradle-daemon-jvm.properties`
      apres un `prebuild --clean`
- [x] `scripts/ensure-daemon-jvm.js` : filet de securite appele par
      `scripts/build-android.cmd`
- [x] `npm audit` : 19 vulnerabilites (2 critical, 5 high) signalees. **Toutes
      sont dans la chaine d'outillage de build** (`@expo/cli` -> `cross-spawn`,
      `shell-quote`, `node-forge`, `zod`, `terser`, `ws`...), pas dans le code
      embarque. Verifie : `expo` et `react-native-svg` remontent seulement via
      `@expo/fingerprint` et `css-select` (build-time). **Aucune vulnerabilite
      n'atteint le runtime de l'app.** Le "fix" propose par npm est un
      downgrade d'`expo` a la 52 — a ne pas faire.
- [x] `npx expo install --check` signale 5 dependances hors version attendue
      pour Expo SDK 57 (`expo`, `expo-image-picker`, `expo-image-manipulator`,
      `@expo/metro-runtime`, `@react-native-async-storage/async-storage`).
      A planifier pour le bundle 16 — **pas de mise a jour aveugle** : une
      majoration d'`expo` peut casser le build natif, donc upgrade + build +
      export web dans le meme commit.
- [x] Test de reference des schemas de couleurs : `tests/colorSchemes.test.mjs`
      (11 cas de reference, `npm test`). Copie les modules dans un dossier
      temporaire avec des imports resolus — Metro resout les imports sans
      extension, Node ESM l'exige, donc le code source n'est pas modifie.

---

## Documents de reference

| Document | Sujet |
|---|---|
| `docs/ANDROID_BUILD.md` | chaine de build Android, signature, versionCodes |
| `docs/ANDROID_DEX_MEMORY.md` | diagnostic detaille DEX + memoire + edge-to-edge |
| `docs/privacy/` | pages de confidentialite FR/EN |
| `CHANGELOG.md` | historique des versions |
