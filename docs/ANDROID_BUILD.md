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
| JDK | **17** (Temurin) | Installé : `C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot` |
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
npm run android:signing  # node scripts/setup-release-signing.js (copie la clé + écrit gradle.properties)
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

## 4. Signature de l'application

L'AAB doit être signé avec une **clé d'upload** (upload key). Elle a été
générée et est conservée **hors du dépôt Git** :

```
C:\Users\neuro\Documents\Hermes\ColorAnalyze\keys\
├── coloranalyze-upload.jks   (RSA 2048, validité 10 000 jours, alias "coloranalyze")
└── upload-credentials.properties
```

> ⚠️ **Cette clé est irremplaçable.** Play App Signing génère sa propre clé
> d'application, mais la clé d'upload doit rester disponible pour chaque
> nouvelle version. Sauvegardez le dossier `keys\` (clé + mot de passe) sur un
> support de sauvegarde. Sans elle, aucune republication n'est possible.

Le plugin `plugins/withAndroidReleaseSigning.js` (déclaré dans `app.json`)
injecte au prebuild une `signingConfigs.release` dans `android/app/build.gradle`
et fait pointer le build type `release` dessus. Les identifiants sont lus dans
`android/gradle.properties` :

```properties
COLORANALYZE_UPLOAD_STORE_FILE=coloranalyze-upload.jks
COLORANALYZE_UPLOAD_KEY_ALIAS=coloranalyze
COLORANALYZE_UPLOAD_STORE_PASSWORD=…
COLORANALYZE_UPLOAD_KEY_PASSWORD=…
```

`npm run android:signing` copie la clé dans `android/app/` et écrit ces
propriétés ; `scripts/build-android.cmd` appelle automatiquement cette étape
avant chaque build. Sans clé, le bundle release est signé avec la **clé de
debug** : il se construit, mais **Play Console le refuse à l'upload**.

L'upload de la clé sur Play Console (Play App Signing) se fait dans
*Play Console > Release > Setup > App integrity*.

---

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
| Permissions minimales | ✅ `READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE` (lecture photos) ; `blockedPermissions` : micro, localisation, contacts, journal d'appels, `AD_ID` |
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
