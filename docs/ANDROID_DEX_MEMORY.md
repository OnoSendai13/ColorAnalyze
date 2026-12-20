# Avertissement Play : optimisation DEX / memoire

> Statut : **a corriger dans une version ulterieure**, pas dans le bundle 15.
> Echeance Google : **fevrier 2027**. Le 15 est accepte tel quel.
> Source : capture Play Console, categorie « Attention requise ».

## Ce que dit Google

Sur le bundle `versionCode 15 (1.5.0)` :

```
L'optimisation du code DEX est inferieure a notre seuil
Ameliorez vos pourcentages dans les categories suivantes :

  Obscurcissement ............. 1 %     (seuil : 25 %)
  Utilisation de memoire ....... Comportement insatisfaisant

A corriger d'ici le fevrier 2027
```

Le seuil de 25 % n'est pas bloquant pour la publication : c'est un avertissement
sur la **visibilite** et les **possibilites de publication**. On a donc le temps,
et il vaut mieux le traiter avec les correctifs issus des tests-fermes.

## Diagnostic 1 : obscurcissement a 1 %

**Cause : `minifyEnabled` est a `false` dans le build release.**

`android/app/build.gradle` (genere par `expo prebuild`, donc a modifier via
`app.json`, jamais a la main) :

```gradle
def enableMinifyInReleaseBuilds = (findProperty('android.enableMinifyInReleaseBuilds') ?: false).toBoolean()
// ...
minifyEnabled enableMinifyInReleaseBuilds
```

`android.enableMinifyInReleaseBuilds` n'est pas present dans `gradle.properties`,
donc la valeur par defaut `false` s'applique : **ni R8 ni obfuscation**. Le
rapport « 1 % » correspond au peu de code que R8 peut justement elaguer.

### Correctif

Dans `app.json`, via `expo-build-properties` (le plugin qui porte les options
de build Android — il ecrit dans `gradle.properties` a chaque prebuild) :

```json
"expo-build-properties",
{
  "android": {
    "enableProguardInReleaseBuilds": true,
    "enableShrinkResourcesInReleaseBuilds": true
  }
}
```

- `enableProguardInReleaseBuilds: true` -> `minifyEnabled true` -> R8 shrink +
  obfuscation (noms de classes/methodes raccourcis, code mort supprime).
- `enableShrinkResourcesInReleaseBuilds: true` -> `shrinkResources true` ->
  suppression des ressources non utilisees (icones de densites inutilisees,
  drawables de debug, etc.). Gain supplementaire sur la taille de l'AAB.

### Piege R8 / React Native

React Native et Hermes ont besoin de regles de conservation. Le
`android/app/proguard-rules.pro` genere contient deja :

```proguard
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
```

Mais le fichier genere ne contient **que 14 lignes** et ne couvre pas :

- **Hermes** (`com.facebook.hermes.unicode.*`, `com.facebook.jni.*`)
- **Les classes JS du bundle** (`com.facebook.react.turbomodule`, `com.facebook.react.bridge`)
- **Les view managers custom** (si un jour on en ajoute)
- **`expo.modules.**` (les modules Expo natifs, dont `expo-image-picker`)
- **Les callbacks JS invokes par reflexion** (les `onResult`, `onChange`)

Sans ces regles, R8 peut supprimer ou renommer une classe utilisee uniquement
par reflexion -> **crash au runtime, pas a la compilation**. Le build passe
vert, l'app plante au premier lancement.

### Regles a ajouter dans `proguard-rules.pro`

`android/` est genere et non versionne (`.gitignore:41:/android`) : pour
durablement conserver ces regles, il faut soit les injecter via un plugin
config (`plugins/withProguardRules.js` — meme pattern que
`plugins/withGradleJdk17.js`), soit les ecrire dans un fichier versionne
`android-rules/proguard-rules.pro` copie par le plugin.

Regles de base :

```proguard
# Hermes
-keep class com.facebook.hermes.unicode.** { *; }
-keep class com.facebook.jni.** { *; }

# React Native (bridge + turbomodule + JS)
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keep class com.facebook.react.** { *; }

# Modules Expo natifs
-keep class expo.modules.** { *; }

# Callbacks JS (invokes par reflexion)
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
    @com.facebook.react.uimanager.annotations.ReactProp <methods>;
}
-keep class com.facebook.react.uimanager.** { *; }

# View managers custom
-keep class com.coloranalyze.app.viewmanagers.** { *; }

# Supprimer les warnings R8 sur les classes optionnelles de Play Core
-dontwarn com.google.android.play.core.**
```

**Regle de securite** : activer R8 puis **tester l'app sur un appareil reel**
avant de soumettre. Le 15 est deja en test-ferme : c'est le bon moment pour
faire un 16 avec R8, le faire tester par les 12 testeurs, et ne le pousser en
production que si rien ne casse.

### Verification

Apres build, mesurer le pourcentage d'obfuscation :

```bash
# taille des fichiers .dex dans l'AAB
unzip -l app-release.aab | grep -c "\.dex"
```

Et surtout **verifier le behaviour**, pas seulement le chiffre : Play mesure
le DEX optimise, mais un build qui crash n vaut rien.

## Diagnostic 2 : utilisation de memoire « insatisfaisante »

C'est le second axe de l'avertissement, et il est **independant** de R8.

### Cause probable : image en pleine resolution + buffers multiples

`App.js` :

```js
const result = await ImagePicker.launchImageLibraryAsync({
  mediaTypes: ImagePicker.MediaTypeOptions.Images,
  quality: 1,        // <-- pleine resolution
});
```

Puis `analyze(uri)` -> `getPixelData(uri)` -> le RGBA complet en memoire.

Sur une photo de smartphone moderne (4000 x 3000 = 12 MP), un buffer RGBA
pese 4000 * 3000 * 4 = **48 Mo**. Et l'app en fait plusieurs simultanement :

| Buffer | Taille (12 MP) |
|---|---|
| `pd.data` (RGBA source) | 48 Mo |
| `pixels` (tableau `[[r,g,b],...]` du k-means) | ~150-300 Mo |
| `out` de `lib/imageRecolor.js` (`Uint8ClampedArray`) | 48 Mo |
| PNG encode + base64 (`lib/nativePreview.js`) | ~20-60 Mo |

Les trois derniers sont crtees **en meme temps** : `getPixelData` garde `pd`,
`extractDominantColors` materialise `pixels`, et `nativePreview` encode un PNG
en base64. Sur un appareil avec 2-3 Go de RAM disponible, ca passe ; sur un
entree de gamme a 2 Go, l'OS tue l'app. C'est exactement le profil
« comportement insatisfaisant » que Play signale.

### Correctifs

1. **Reduire la resolution a la source.** `quality: 1` demande le fichier
   original. Passer a `quality: 0.7` ou `0.8` suffit largement pour une
   analyse de couleurs (et `expo-image-picker` redimensionne a la
   compression). Gain : de 48 Mo a ~20 Mo.

2. **Sous-echantillonner les pixels pour le k-means.** `extractDominantColors`
   accepte deja un parametre `sampleStep` (defaut 1) — voir
   `lib/colorAnalysis.js:200`. Passer `sampleStep: 4` ne garde qu'un pixel
   sur 16 : le k-means sur 750 000 points converge vers les memes centres
   dominants qu'avec 12 millions, en une fraction du temps et de la memoire.
   **Le `sampleStep` n'est pas utilise par l'appelant actuel** — c'est la
   correction la plus rentable.

3. **Liberer les buffers intermediaires.** Ne pas garder `pixels` (le tableau
   de triplets) en memoire pendant l'encodage PNG. `extractDominantColors`
   devrait retourner ses resultats et laisser le GC faire son travail.

4. **Eviter de garder `pd.data` et `out` simultanement** quand la
   previsualisation avant/apres est active.

## Ordre de traitement recommande

Le bundle 15 est **deja publie en test-ferme** et l'avertissement est tolerable
jusqu'en fevrier 2027. Ne pas versions pour rien.

Sequence proposee :

1. **Attendre les retours des 12 testeurs** (fenetre de 14 jours).
2. Regrouper les correctifs fonctionnels **et** les deux correctifs DEX/memoire
   dans **un seul bundle 16**.
3. Tester le 16 sur appareil reel (R8 + memory : deux regressions possibles).
4. Pousser le 16 sur la piste fermee : les testeurs le recoivent sans que le
   compteur de 14 jours reparte.

C'est la regle : **un seul bundle 16, pas 50 versions**.

## Diagnostic 3 : API edge-to-edge obsoletes

```
Votre appli utilise des API ou des parametres obsoletes pour l'affichage de
bord a bord
Au moins une des API que vous utilisez ou un des parametres que vous avez
definis pour l'affichage de bord a bord et des fenetres sont devenus obsoletes
dans Android 15.
```

### Cause : c'est Expo SDK 57 lui-meme qui les ajoute

`android/app/src/main/res/values/styles.xml` :

```xml
<item name="android:statusBarColor">@android:color/transparent</item>
<item name="android:navigationBarColor">@android:color/transparent</item>
```

Le template Expo (`node_modules/expo/template.tgz`) ne contient **pas** ces
lignes. Elles viennent du plugin **par defaut** d'Expo SDK 57 :

`node_modules/@expo/prebuild-config/build/plugins/withDefaultPlugins.js:163`

```js
AndroidConfig.SystemBars.withSystemBars, ...
```

et `node_modules/@expo/config-plugins/build/android/SystemBars.js:28`
(`setSystemBarsStyles`) ajoute `android:statusBarColor` et
`android:navigationBarColor` = transparent.

Or ces deux attributs sont **obsoletes depuis Android 15 (API 35)** : sous
edge-to-edge force, le systeme les ignore. Android 16 (API 36) rend
edge-to-edge obligatoire, et Google Play signale l'usage d'API obsoletes.

### Correctif

`plugins/withEdgeToEdgeCompat.js` (nouveau) : utilise `withAndroidStyles` pour
retirer les deux items du groupe de style `AppTheme`. Declare dans
`app.json` **apres** les plugins par defaut d'Expo (les plugins utilisateur
s'appliquent apres `withDefaultPlugins`), donc le retrait est effectif.

Resultat apres prebuild :

```xml
<resources xmlns:tools="http://schemas.android.com/tools">
  <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
    <item name="android:editTextBackground">@drawable/rn_edit_text_material</item>
    <item name="colorPrimary">@color/colorPrimary</item>
  </style>
  ...
</resources>
```

Le theme reste `Theme.AppCompat.DayNight.NoActionBar` (pas de parent
`EdgeToEdge`) : c'est le comportement voulu par Expo SDK 57, qui restaure le
theme par defaut via `withRestoreDefaultTheme`.

### Le debordement sous la barre de notifications

Sous edge-to-edge, l'app **dessine derriere** la barre de notifications et la
barre de navigation. Le `SafeAreaView` de `react-native` ne tient pas compte
des barres systeme sur Android -> l'UI deborde sous la barre de notifications.

Correctif :

1. `react-native-safe-area-context@5.7.0` (version compatible Expo SDK 57)
2. `App.js` : importer `SafeAreaView` depuis `react-native-safe-area-context`
   au lieu de `react-native`
3. `App.js` : `<SafeAreaProvider>` a la **racine** — sans lui, `SafeAreaView`
   ne calcule aucun inset

Ne pas fournir `initialWindowMetrics` avec une frame a zero : les insets
resultants seraient nuls, ce qui reproduirait le debordement.

**A verifier sur un appareil reel** : plus de debordement en haut (barre de
notifications) ni en bas (barre de navigation / gesture).

---

## Fichiers concernes

| Fichier | Role |
|---|---|
| `app.json` | `expo-build-properties` : `enableProguardInReleaseBuilds`, `enableShrinkResourcesInReleaseBuilds` |
| `plugins/withProguardRules.js` | injecte les regles R8 dans `android/app/proguard-rules.pro` a chaque prebuild |
| `plugins/withEdgeToEdgeCompat.js` | retire `statusBarColor` / `navigationBarColor` de `styles.xml` |
| `App.js:463-466` | `quality: 1` -> reduire |
| `App.js:315-318` | `extractDominantColors(pd.data, {...})` -> passer `sampleStep` |
| `App.js` (imports + racine) | `SafeAreaProvider` + `SafeAreaView` de `react-native-safe-area-context` |
| `lib/colorAnalysis.js:192-216` | `sampleStep` existe deja, non utilise par l'appelant |
| `lib/nativePreview.js` | buffers PNG/base64 a liberer plus tot |
| `lib/imageRecolor.js:49,79` | `new Uint8ClampedArray(data.length)` x2 en memoire |
| `docs/TODO.md` | liste de travail vivante, a cocher au fur et a mesure |
