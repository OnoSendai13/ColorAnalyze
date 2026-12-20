# ColorAnalyze — Build Android (Android Studio / Gradle)

Ce document décrit la chaîne de compilation Android du projet et les
implicatifs Google Play respectés.

- Version de l'application : **1.4.0** (`app.json` → `expo.version`)
- `versionCode` Android : **14** (à incrémenter à chaque mise en production)
- Package Android : `com.coloranalyze.app`
- Contact éditeur : **Laurent Suchet** — neuro.bdr@gmail.com

---

## 1. Chaîne d'outils requise

| Outil | Version | Statut sur cette machine |
|---|---|---|
| JDK | **17** | Aucun JDK système requis : Gradle provisionne son propre JDK 17 dans `~/.gradle/jdks/` (foojay). Le JBR d'Android Studio suffit comme launcher. |
| Android SDK Platform | **API 36** (Android 16) | Installé : `%LOCALAPPDATA%\Android\Sdk\platforms\android-36` |
| Android SDK Build-Tools | **36.0.0** | Installé |
| Gradle | **9.3.1** (wrapper Gradle) | Téléchargé automatiquement par `gradlew` |
| Android Gradle Plugin / Kotlin | pilotés par React Native 0.86 / Expo SDK 57 | — |
| Android Studio | 2026.2.3 (build 2623.17261753) | Installé : `C:\Program Files\Android\Android Studio2\` (JBR embarqué) — les scripts détectent aussi `Android Studio1` et `Android Studio` |

> Google Play exige **targetSdk 36 (Android 16)** pour toute nouvelle app ou
> mise à jour depuis le 31 août 2026. API 37 (Android 17) ne sera exigée
> qu'en août 2027. `compileSdkVersion` / `targetSdkVersion` sont figés à 36
> via le plugin `expo-build-properties` — c'est la valeur maximale supportée
> par Expo SDK 57.

---

## 2. Générer le projet natif (Android Studio)

Le projet suit le workflow **Expo CNG** : le dossier `android/` n'est pas
versionné, il est régénéré depuis `app.json`.

```bash
npm install
npm run prebuild:android     # génère G:\ColorAnalyze\android
npm run android:studio       # ouvre android/ dans Android Studio
```

Si `app.json` est modifié (version, plugins, permissions), relancer
`npm run prebuild:android` — ou `npm run prebuild:clean` pour repartir de zéro.

Dans Android Studio : *Sync Project with Gradle Files*, puis *Build > Build
Bundle(s)/APK(s) > Build Bundle(s)* pour produire un AAB, ou *Build APK(s)*.

---

## 3. Compilation en ligne de commande

Les scripts `.cmd` détectent automatiquement `JAVA_HOME`, `ANDROID_HOME` et
créent `android/local.properties` si besoin.

```bash
npm run android:debug    # APK de test (débogage, signature debug)
npm run android:apk      # APK release signé avec la clé d'upload (test local)
npm run android:aab      # AAB release (format exigé par Google Play)
npm run android:clean    # nettoyage Gradle
```

Sorties :

- APK : `android\app\build\outputs\apk\release\`
- AAB : `android\app\build\outputs\bundle\release\`

### Alternative : build cloud EAS (recommandé pour la production)

Le `eas.json` est fourni :

```bash
npx eas-cli login
npx eas-cli build --platform android --profile production   # génère l'AAB
npx eas-cli submit --platform android --profile production  # upload Play Console
```

---

## Signature

La signature est geree dans **Android Studio** (Build > Generate Signed Bundle).
La cle d'upload y est deja configuree : ne rien modifier de ce cote.

Google Play utilise **Play App Signing** : Google detient la cle de signature
de l'application (celle qui signe les APK distribues) et ne conserve que le
certificat de votre cle d'upload. Il y a donc deux certificats distincts :

- **certificat d'upload** : celui de votre cle locale, enrolle dans la
  Play Console (Play Console > Play App Signing > Upload key certificate).
  C'est lui qui signe l'AAB que vous televersez.
- **certificat de signature d'application** : genere et detenu par Google.
  C'est lui qui signe les APK livres aux utilisateurs.

### Pour un build en ligne de commande

Si le build est lance depuis Android Studio, la signature est deja appliquee.
En CLI, le bundle release est signe avec la cle de debug : construit, mais
refuse a l'upload sur Play Console. Pour signer correctement en CLI, vez
`signingConfigs.release` dans `android/app/build.gradle` et renseignez vos
propres valeurs.

## 5. Implicatifs Google Play respectés

| Exigence | État |
|---|---|
| targetSdk ≥ 36 | ✅ `app.json` → `expo-build-properties` (36) |
| AAB (Android App Bundle) | ✅ `eas.json` profile `production` → `buildType: app-bundle` |
| Page 16 KB (à partir de févr. 2027) | ✅ RN 0.86 / AGP compatible 16 KB |
| Politique de confidentialité en ligne | ✅ `docs/privacy/index.html` (FR) + `docs/privacy-en/` (EN), publiée via GitHub Pages : <https://onosendai13.github.io/ColorAnalyze/privacy> |
| Politique de confidentialité dans l'app | ✅ onglet « À propos » > « Politique de confidentialité (en ligne) » |
| Coordonnées de contact de l'éditeur | ✅ onglet « À propos » > « Développeur » — Laurent Suchet, neuro.bdr@gmail.com |
| Formulaire Data safety | ✅ aucune donnée collectée, aucun SDK tiers, aucune publicité → *No data collected* / *No ads* |
| Suppression des données | ✅ bouton « Effacer mes données locales » (AsyncStorage + analyses web) |
| Absence de compte | ✅ aucun compte créé → la suppression de compte n'est pas applicable ; le bouton d'effacement local couvre l'exigence |
| Permissions minimales | ✅ **aucune permission de galerie ni de stockage** : `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ/WRITE_EXTERNAL_STORAGE` et `CAMERA` explicitement bloquées (`blockedPermissions`). `minSdkVersion` est **36** : le Photo Picker système (`PickVisualMedia`) est donc toujours disponible et accorde l'accès à la seule photo choisie **sans aucune permission**. Bloquées aussi : micro, localisation, contacts, journal d'appels, `AD_ID` |
| Pas de publicité / tracking | ✅ aucun SDK analytics, advertising ou telemetry |
| Note « Noter l'application » | ✅ bouton dédié (lien Play Store) dans l'onglet « À propos » |
| Signalement de bug | ✅ bouton dédié, mail pré-rempli avec version + plateforme |
| Publicité enfantine | ✅ sans publicité, sans IAP, sans chat — fiche « Public cible » : 13+ recommandé |

### Correspondance avec le formulaire Data safety (Play Console)

- *Does your app collect or share any of the required user data types ?* → **No**
- *Is all user data encrypted in transit ?* → **Non applicable** (aucune donnée ne quitte l'appareil)
- *Do you provide a way for users to request that their data is deleted ?* → **Yes** — bouton in-app « Effacer mes données locales » + mail neuro.bdr@gmail.com
- *Does your app contain ads ?* → **No**
- *Is your app a "news app" / "health app" / "finance app" ?* → **No**

---

## 6. Vérifications avant envoi

1. `npm run android:aab` produit `app-release.aab` sans erreur.
2. Installer l'APK de debug sur un appareil Android 8+ (API 26) **et** Android 16 (API 36) :
   `adb install -r android\app\build\outputs\apk\debug\app-debug.apk`
3. Vérifier dans l'onglet « À propos » : note, contact, politique en ligne, effacement des données.
4. Vérifier que l'import de photo fonctionne **sans** autorisation de stockage persistante (Photo Picker).
5. Contrôler que l'application ne demande aucune permission à l'installation (Play Console : *App content > Permissions*).
6. Renseigner la fiche Play Store (titre, description, captures 1080×1920, icône 512×512, *feature graphic* 1024×500).
7. Déclarer : contenu adsorbed, audience cible, absence de publicité, Data safety = no data collected.
