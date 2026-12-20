@echo off
REM ---------------------------------------------------------------------------
REM  Ouvre le projet Android de ColorAnalyze dans Android Studio.
REM  Necessite d'avoir lance une fois : npm run prebuild:android
REM ---------------------------------------------------------------------------
setlocal

set ROOT=%~dp0..
set ANDROID_DIR=%ROOT%\android
REM Android Studio peut etre installe dans "Android Studio" ou "Android Studio2"
set STUDIO=
if exist "C:\Program Files\Android\Android Studio2\bin\studio64.exe" (
  set "STUDIO=C:\Program Files\Android\Android Studio2\bin\studio64.exe"
) else if exist "C:\Program Files\Android\Android Studio\bin\studio64.exe" (
  set "STUDIO=C:\Program Files\Android\Android Studio\bin\studio64.exe"
)

if not exist "%ANDROID_DIR%" (
  echo [ERREUR] Dossier android\ absent. Lancez : npm run prebuild:android
  exit /b 1
)

if "%STUDIO%"=="" (
  echo [ERREUR] Android Studio introuvable dans "C:\Program Files\Android\"
  exit /b 1
)

echo Ouverture de %ANDROID_DIR% dans Android Studio...
start "" "%STUDIO%" "%ANDROID_DIR%"
exit /b 0
