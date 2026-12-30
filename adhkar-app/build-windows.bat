@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title بناء تطبيق أذكاري (APK)

echo ============================================
echo    بناء تطبيق ^"أذكاري^" لملف APK
echo ============================================
echo.

REM ---------- 1) التأكد من Java ----------
where java >nul 2>nul
if errorlevel 1 (
  echo [X] Java غير موجود. نزّل JDK 17 من: https://adoptium.net
  echo     وبعد التثبيت شغّل الملف ده تاني.
  pause & exit /b 1
)
for /f "tokens=3" %%v in ('java -version 2^>^&1 ^| findstr /i "version"') do set JVER=%%v
echo [OK] Java: %JVER%

REM ---------- 2) التأكد من Node ----------
where npm >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js غير موجود. نزّله من: https://nodejs.org
  pause & exit /b 1
)
echo [OK] Node.js موجود

REM ---------- 3) تثبيت الحزم ----------
echo.
echo == تثبيت المكتبات (مرة واحدة، ممكن تاخد شوية) ==
if not exist node_modules (
  call npm install --no-audit --no-fund
  if errorlevel 1 ( echo [X] فشل npm install & pause & exit /b 1 )
)

REM ---------- 4) مشروع أندرويد ----------
if not exist android\app\build.gradle (
  echo == إضافة منصة أندرويد ==
  call npx cap add android
  if errorlevel 1 ( echo [X] فشل إنشاء مشروع أندرويد & pause & exit /b 1 )
)

REM ---------- 5) الأيقونات ----------
echo == نسخ أيقونات التطبيق ==
for %%d in (mdpi hdpi xhdpi xxhdpi xxxhdpi) do (
  if not exist "android\app\src\main\res\mipmap-%%d" mkdir "android\app\src\main\res\mipmap-%%d"
  copy /y "app-icons\launcher-%%d.png"   "android\app\src\main\res\mipmap-%%d\ic_launcher.png" >nul
  copy /y "app-icons\round-%%d.png"      "android\app\src\main\res\mipmap-%%d\ic_launcher_round.png" >nul
  copy /y "app-icons\foreground-%%d.png" "android\app\src\main\res\mipmap-%%d\ic_launcher_foreground.png" >nul
)

echo == نسخ MainActivity وضبط النسخة ==
if not exist "android\app\src\main\java\com\adhkari\app" mkdir "android\app\src\main\java\com\adhkari\app"
copy /y "native\MainActivity.java" "android\app\src\main\java\com\adhkari\app\MainActivity.java" >nul
node "..\tools\patch-android.js"
if errorlevel 1 ( echo [X] فشل ضبط النسخة & pause & exit /b 1 )

echo == مزامنة ملفات الويب ==
call npx cap sync android
if errorlevel 1 ( echo [X] فشل cap sync & pause & exit /b 1 )

REM ---------- 6) البناء ----------
echo.
echo == جاري بناء الـ APK (ممكن ياخد 1-3 دقايق) ==
cd android
call gradlew.bat assembleDebug --no-daemon "-Dorg.gradle.jvmargs=-Xmx1024m -XX:MaxMetaspaceSize=384m"
if errorlevel 1 (
  echo.
  echo [X] فشل البناء. شوف الرسالة فوق.
  cd ..
  pause & exit /b 1
)
cd ..

REM ---------- 7) نسخ الناتج ----------
set OUT=Adhkari.apk
copy /y "android\app\build\outputs\apk\debug\app-debug.apk" "%OUT%" >nul
echo.
echo ============================================
echo   تم بنجاح ✅
echo   الملف: %CD%\%OUT%
echo ============================================
echo.
echo انقله للتليفون وثبّته (لازم تسمح بالتثبيت من مصادر غير معروفة).
start "" explorer .
pause
