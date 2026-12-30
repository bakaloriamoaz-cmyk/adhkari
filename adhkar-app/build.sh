#!/usr/bin/env bash
# بناء APK لتطبيق «أذكاري» من الصفر.
# يشتغل من أي مكان: الأدوات بتتقرا من متغيرات البيئة أو من مسارات افتراضية.
set -e

APP="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$APP/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/home/user/android-sdk}}"
JDK="${JAVA_HOME:-/home/user/jdk17}"
export JAVA_HOME="$JDK"
export ANDROID_HOME="$SDK"
export ANDROID_SDK_ROOT="$SDK"

echo "== 1) التأكد من JDK =="
if ! "$JDK/bin/java" -version >/dev/null 2>&1; then
  echo "JDK ناقص — عيّن JAVA_HOME على JDK 17، أو نزّله بالأمر:"
  echo "  curl -sL -o /tmp/jdk.tar.gz https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse"
  echo "  mkdir -p /tmp/jdknew && tar -xzf /tmp/jdk.tar.gz -C /tmp/jdknew && rm -rf $JDK && mv /tmp/jdknew/jdk-* $JDK"
  exit 1
fi
"$JDK/bin/java" -version 2>&1 | head -1

echo "== 2) التأكد من Android SDK =="
SDKM="$SDK/cmdline-tools/latest/bin/sdkmanager"
if [ ! -d "$SDK/platforms/android-34" ] || [ ! -d "$SDK/build-tools/34.0.0" ]; then
  if [ ! -x "$SDKM" ]; then
    echo "أدوات sdkmanager ناقصة — نزّلها:"
    echo "  curl -sL -o /tmp/cli.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
    echo "  mkdir -p /tmp/cli && unzip -q /tmp/cli.zip -d /tmp/cli && mkdir -p $SDK/cmdline-tools && rm -rf $SDK/cmdline-tools/latest && mv /tmp/cli/cmdline-tools $SDK/cmdline-tools/latest"
    exit 1
  fi
  yes | "$SDKM" --sdk_root=$SDK "platform-tools" "platforms;android-34" "build-tools;34.0.0" > /tmp/sdkmanager.log 2>&1
fi
ls "$SDK/platforms" "$SDK/build-tools"

echo "== 3) npm install =="
cd "$APP"
[ -d node_modules ] || npm install --no-audit --no-fund

echo "== 4) مشروع الأندرويد =="
if [ ! -f android/app/build.gradle ]; then
  rm -rf android
  npx cap add android
fi
chmod +x android/gradlew
echo "sdk.dir=$SDK" > android/local.properties

echo "== 5) الأيقونات والنسخة =="
RES=android/app/src/main/res
if [ -d "$APP/app-icons" ]; then
  for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
    mkdir -p "$RES/mipmap-$d"
    cp -f "$APP/app-icons/launcher-$d.png"   "$RES/mipmap-$d/ic_launcher.png"
    cp -f "$APP/app-icons/round-$d.png"      "$RES/mipmap-$d/ic_launcher_round.png"
    cp -f "$APP/app-icons/foreground-$d.png" "$RES/mipmap-$d/ic_launcher_foreground.png"
  done
  mkdir -p "$RES/values"
  printf '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B3D2E</color>\n</resources>\n' > "$RES/values/ic_launcher_background.xml"
fi

# النسخة (versionName/versionCode) بتتقرا من package.json — مصدر واحد للحقيقة
node "$REPO/tools/patch-android.js"

echo "== 5.5) زر الرجوع في التلفون (MainActivity) =="
MA=android/app/src/main/java/com/adhkari/app/MainActivity.java
mkdir -p "$(dirname "$MA")"
cp -f "$APP/native/MainActivity.java" "$MA"
echo "  ✔ MainActivity جاهزة"

echo "== 6) مزامنة وبناء =="
npx cap sync android
cd android
if [ -n "${ANDROID_KEYSTORE_PATH:-}" ] && [ -f "${ANDROID_KEYSTORE_PATH:-}" ]; then
  ./gradlew assembleRelease --no-daemon "-Dorg.gradle.jvmargs=-Xmx640m -XX:MaxMetaspaceSize=224m -XX:+UseSerialGC" --max-workers=1
  OUT=app/build/outputs/apk/release/app-release.apk
else
  echo "  • مفيش مفتاح release → بناء debug (للتجربة فقط)"
  ./gradlew assembleDebug --no-daemon "-Dorg.gradle.jvmargs=-Xmx640m -XX:MaxMetaspaceSize=224m -XX:+UseSerialGC" --max-workers=1
  OUT=app/build/outputs/apk/debug/app-debug.apk
fi
cp "$OUT" "$REPO/Adhkari.apk"
ls -lh "$REPO/Adhkari.apk"
echo "✅ جاهز: $REPO/Adhkari.apk"
