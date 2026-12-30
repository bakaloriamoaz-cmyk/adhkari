#!/usr/bin/env node
/**
 * يضبط مشروع أندرويد المولَّد (npx cap add android) قبل البناء:
 *   1) versionName / versionCode من adhkar-app/package.json
 *   2) توقيع release من متغيرات البيئة لو موجودة (keystore من أسرار الـ CI)
 *
 * الاستخدام:
 *   node tools/patch-android.js
 *
 * متغيرات اختيارية للتوقيع:
 *   ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const GRADLE = path.join(ROOT, "adhkar-app", "android", "app", "build.gradle");
const PKG = path.join(ROOT, "adhkar-app", "package.json");

function versionCodeOf(version) {
  const m = String(version).match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return 1;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

if (!fs.existsSync(GRADLE)) {
  console.error("✖ مش لاقي " + GRADLE + " — شغّل npx cap add android الأول");
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(PKG, "utf8"));
const version = pkg.version || "1.0.0";
const code = Number(process.env.VERSION_CODE || versionCodeOf(version));

let gradle = fs.readFileSync(GRADLE, "utf8");
const before = gradle;

/* ---- 1) النسخة ---- */
if (/versionCode\s+\d+/.test(gradle)) {
  gradle = gradle.replace(/versionCode\s+\d+/, "versionCode " + code);
} else {
  console.warn("⚠️  مش لاقي versionCode في build.gradle");
}
if (/versionName\s+"[^"]*"/.test(gradle)) {
  gradle = gradle.replace(/versionName\s+"[^"]*"/, 'versionName "' + version + '"');
} else {
  console.warn("⚠️  مش لاقي versionName في build.gradle");
}

/* ---- 2) توقيع release (اختياري) ---- */
/* ملاحظة أمنية: ما بنكتبش كلمات السر في الملف — Gradle بيقراها من متغيرات
   البيئة وقت البناء، فالملف المولَّد ما يحتويش أي سر. */
const ksPath = process.env.ANDROID_KEYSTORE_PATH;
const canSign = !!(ksPath && process.env.ANDROID_KEYSTORE_PASSWORD &&
                   process.env.ANDROID_KEY_ALIAS && process.env.ANDROID_KEY_PASSWORD);

if (canSign && !/signingConfigs\s*\{/.test(gradle)) {
  const signing = `
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
`;
  if (/buildTypes\s*\{/.test(gradle)) {
    gradle = gradle.replace(/buildTypes\s*\{/, signing + "\n    buildTypes {");
    gradle = gradle.replace(/release\s*\{([^}]*)\}/, (m, inner) => {
      if (/signingConfig/.test(inner)) return m;
      return "release {" + inner + "\n            signingConfig signingConfigs.release\n        }";
    });
    console.log("✓ إعدادات توقيع release اتضافت (كلمات السر بتتقرا من البيئة وقت البناء)");
  } else {
    console.warn("⚠️  مش لاقي buildTypes في build.gradle — التوقيع اتخطّى");
  }
} else if (!canSign) {
  console.log("• مفيش مفاتيح توقيع كاملة في البيئة → البناء هيكون debug");
}

if (gradle !== before) {
  fs.writeFileSync(GRADLE, gradle);
  console.log("✓ build.gradle: versionName=" + version + " versionCode=" + code);
} else {
  console.log("• build.gradle زي ما هو (versionName=" + version + ")");
}
