#!/usr/bin/env bash
# بناء APK لتطبيق «أذكاري» من الصفر — يعمل حتى لو أُعيد ضبط بيئة العمل
set -e

APP=/home/user/adhkar-app
SDK=/home/user/android-sdk
JDK=/home/user/jdk17
export JAVA_HOME=$JDK
export ANDROID_HOME=$SDK
export ANDROID_SDK_ROOT=$SDK

echo "== 1) التأكد من JDK =="
if ! "$JDK/bin/java" -version >/dev/null 2>&1; then
  echo "JDK ناقص — أعد تنزيله بالأمر:"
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
    echo "  mkdir -p /tmp/cli && unzip -q /tmp/cli.zip -d /tmp/cli && mkdir -p $SDK/cmdline-tools && rm -rf $SDKM/../latest && mv /tmp/cli/cmdline-tools $SDK/cmdline-tools/latest"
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

echo "== 5) أيقونات التطبيق =="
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

echo "== 5.5) زر الرجوع في التلفون (MainActivity) =="
MA=android/app/src/main/java/com/adhkari/app/MainActivity.java
mkdir -p "$(dirname "$MA")"
cat > "$MA" <<'JAVA'
package com.adhkari.app;

import android.webkit.ValueCallback;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * زر الرجوع في التلفون:
 * بنسأل الويب أولًا (window.handleNativeBack) وهو اللي يقرر:
 *  - "handled" → التطبيق اتصرّف (قفل الدرج / رجوع لشاشة الذكر / إلغاء ملء الشاشة / رسالة تانية)
 *  - "exit"    → نقفل التطبيق
 */
public class MainActivity extends BridgeActivity {

    private static final String BACK_JS =
            "(function(){try{if(typeof window.handleNativeBack==='function'){return window.handleNativeBack();}}catch(e){}return 'exit';})()";

    @Override
    public void onBackPressed() {
        WebView webView = (getBridge() != null) ? getBridge().getWebView() : null;
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        try {
            webView.evaluateJavascript(BACK_JS, new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (value == null || value.contains("exit")) {
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                finish();
                            }
                        });
                    }
                }
            });
        } catch (Exception e) {
            super.onBackPressed();
        }
    }
}
JAVA
echo "  ✔ MainActivity جاهزة"

echo "== 6) مزامنة وبناء =="
npx cap sync android
cd android
./gradlew assembleDebug --no-daemon "-Dorg.gradle.jvmargs=-Xmx640m -XX:MaxMetaspaceSize=224m -XX:+UseSerialGC" --max-workers=1
cp app/build/outputs/apk/debug/app-debug.apk /home/user/Adhkari.apk
ls -lh /home/user/Adhkari.apk
echo "✅ جاهز: /home/user/Adhkari.apk"
