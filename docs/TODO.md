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

---

## Correctifs a grouper dans le bundle 16

Regle : **un seul bundle 16**, pas une version par point. Attendre les
retours des testeurs, puis tout regrouper.

### Avertissement Play : optimisation DEX (< seuil)

- [x] Diagnostic : `minifyEnabled` a `false` dans le build release
      (`android.enableMinifyInReleaseBuilds` absent de `gradle.properties`)
- [x] Regles ProGuard injectees au prebuild via `plugins/withProguardRules.js`
      (Hermes, RN bridge/turbomodule, modules Expo, callbacks JS)
- [ ] **Activer R8** dans `app.json` via `expo-build-properties` :
      `enableProguardInReleaseBuilds: true` + `enableShrinkResourcesInReleaseBuilds: true`
- [ ] Tester le build R8 **sur un appareil reel** avant de soumettre
      (R8 casse au runtime, pas a la compilation)
- [ ] Verifier le pourcentage d'obfuscation dans le rapport Play

### Avertissement Play : utilisation de memoire

- [ ] `App.js` : `quality: 1` -> reduire (0.7-0.8 suffit pour une analyse)
- [ ] `App.js` : passer `sampleStep` a `extractDominantColors`
      (le parametre existe deja dans `lib/colorAnalysis.js:200`, mais
      l'appelant ne l'utilise pas : k-means sur 12 M de points au lieu de 750 k)
- [ ] `lib/nativePreview.js` : liberer les buffers PNG/base64 plus tot
- [ ] `lib/imageRecolor.js` : eviter `out` + `data` simultanement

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

- [ ] _(a completer au fur et a mesure des retours)_

---

## Hygiene du depot

- [x] `plugins/withGradleJdk17.js` : recree `gradle-daemon-jvm.properties`
      apres un `prebuild --clean`
- [x] `scripts/ensure-daemon-jvm.js` : filet de securite appele par
      `scripts/build-android.cmd`
- [ ] `npm audit` : 9 vulnerabilites signalees par `npm install` — evaluer
      si elles touchent le runtime de l'app
- [ ] `npx expo install --check` signale 5 dependances hors version attendue
      pour Expo SDK 57 (`expo`, `expo-image-picker`, `expo-image-manipulator`,
      `@expo/metro-runtime`, `@react-native-async-storage/async-storage`).
      A planifier pour le bundle 16.

---

## Documents de reference

| Document | Sujet |
|---|---|
| `docs/ANDROID_BUILD.md` | chaine de build Android, signature, versionCodes |
| `docs/ANDROID_DEX_MEMORY.md` | diagnostic detaille DEX + memoire + edge-to-edge |
| `docs/privacy/` | pages de confidentialite FR/EN |
| `CHANGELOG.md` | historique des versions |
