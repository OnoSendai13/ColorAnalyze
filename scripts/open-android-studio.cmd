@echo off
REM ---------------------------------------------------------------------------
REM  Ouvre le projet Android de ColorAnalyze dans Android Studio.
REM  Necessite d'avoir lance une fois : npm run prebuild:android
REM ---------------------------------------------------------------------------
setlocal

set ROOT=%~dp0..
set ANDROID_DIR=%ROOT%\android
REM Android Studio peut etre installe dans "Android Studio", "Android Studio1"
REM ou "Android Studio2" selon les installations successives. On retient la
REM premiere version complete (plugins + JBR presents).
set STUDIO=
for %%D in ("C:\Program Files\Android\Android Studio2" "C:\Program Files\Android\Android Studio1" "C:\Program Files\Android\Android Studio") do (
  if not defined STUDIO (
    if exist "%%~D\bin\studio64.exe" if exist "%%~D\jbr\bin\java.exe" if exist "%%~D\plugins" (
      set "STUDIO=%%~D\bin\studio64.exe"
    )
  )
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
