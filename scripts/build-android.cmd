@echo off
REM ---------------------------------------------------------------------------
REM  ColorAnalyze - build Android local (APK ou AAB)
REM
REM  Usage :  scripts\build-android.cmd [debug|release] [apk|aab]
REM
REM  Exemples :
REM    scripts\build-android.cmd debug apk     -> APK de test (installable sur l'appareil)
REM    scripts\build-android.cmd release aab   -> bundle Play Store (aussi dans dist\)
REM ---------------------------------------------------------------------------
setlocal

set BUILD_TYPE=%1
set FORMAT=%2
if "%BUILD_TYPE%"=="" set BUILD_TYPE=release
if "%FORMAT%"=="" set FORMAT=apk

set ROOT=%~dp0..
set ANDROID_DIR=%ROOT%\android

REM --- JDK 17 (requis par Gradle / AGP) -------------------------------------
if "%JAVA_HOME%"=="" (
  if exist "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot" (
    set "JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"
  ) else if exist "C:\Program Files\Android\Android Studio2\jbr\bin\java.exe" (
    set "JAVA_HOME=C:\Program Files\Android\Android Studio2\jbr"
  ) else if exist "C:\Program Files\Android\Android Studio1\jbr\bin\java.exe" (
    set "JAVA_HOME=C:\Program Files\Android\Android Studio1\jbr"
  ) else if exist "C:\Program Files\Android\Android Studio\jbr\bin\java.exe" (
    set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
  )
)
if not exist "%JAVA_HOME%\bin\java.exe" (
  echo [ERREUR] JDK 17 introuvable. Installez Temurin 17 ou definissez JAVA_HOME.
  exit /b 1
)

REM --- SDK Android ----------------------------------------------------------
if "%ANDROID_HOME%"=="" (
  if exist "%LOCALAPPDATA%\Android\Sdk" (
    set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
  ) else (
    echo [ERREUR] SDK Android introuvable. Definissez ANDROID_HOME.
    exit /b 1
  )
)

if not exist "%ANDROID_DIR%\local.properties" (
  echo sdk.dir=%ANDROID_HOME:\=\\%> "%ANDROID_DIR%\local.properties"
)

REM --- Signature de publication (cle d'upload Play) -------------------------
REM La cle est dans C:\Users\neuro\Documents\Hermes\ColorAnalyze\keys
REM (hors depot Git). Sans elle, le bundle release est signe avec la cle de
REM debug : construit, mais refuse a l'upload sur Play Console.
call node "%~dp0setup-release-signing.js"
if errorlevel 1 exit /b 1

REM --- Forcer le JDK 17 pour Gradle ----------------------------------------
REM Android Studio 2026.2.3 embarque un JBR JDK 25 qui casse la generation
REM Prefab (C/C++ React Native) et fait echouer le Sync Project de l'IDE.
call node "%~dp0set-gradle-jdk.js"

echo === ColorAnalyze - build %BUILD_TYPE% / %FORMAT% ===
echo JAVA_HOME=%JAVA_HOME%
echo ANDROID_HOME=%ANDROID_HOME%
echo.

pushd "%ANDROID_DIR%"
if /I "%FORMAT%"=="aab" (
  call gradlew.bat :app:bundle%BUILD_TYPE% %*
) else (
  call gradlew.bat :app:assemble%BUILD_TYPE% %*
)
set RESULT=%ERRORLEVEL%
popd

if not "%RESULT%"=="0" (
  echo.
  echo [ECHEC] build termine avec le code %RESULT%
  exit /b %RESULT%
)

echo.
echo === BUILD OK ===
if /I "%FORMAT%"=="aab" (
  dir /b "%ANDROID_DIR%\app\build\outputs\bundle" 2>nul
) else (
  dir /b "%ANDROID_DIR%\app\build\outputs\apk\%BUILD_TYPE%" 2>nul
)
exit /b 0
