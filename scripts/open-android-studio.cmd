@echo off
REM ---------------------------------------------------------------------------
REM  Ouvre le projet Android de ColorAnalyze dans Android Studio.
REM  Necessite d'avoir lance une fois : npm run prebuild:android
REM ---------------------------------------------------------------------------
setlocal

set ROOT=%~dp0..
set ANDROID_DIR=%ROOT%\android
set STUDIO="C:\Program Files\Android\Android Studio\bin\studio64.exe"

if not exist "%ANDROID_DIR%" (
  echo [ERREUR] Dossier android\ absent. Lancez : npm run prebuild:android
  exit /b 1
)

if not exist %STUDIO% (
  echo [ERREUR] Android Studio introuvable a %STUDIO%
  exit /b 1
)

echo Ouverture de %ANDROID_DIR% dans Android Studio...
start "" %STUDIO% "%ANDROID_DIR%"
exit /b 0
