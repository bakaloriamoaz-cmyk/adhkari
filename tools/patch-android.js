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
 *
 * ملاحظة: لو ملف الـkeystore مش موجود على القرص، التوقيع بيتخطّى بأمان
 * (البناء يرجع debug) — عشان الفحص المحلي ميكسرش أي حاجة.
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
const ksOnDisk = !!(ksPath && fs.existsSync(ksPath));
const canSign = !!(ksOnDisk && process.env.ANDROID_KEYSTORE_PASSWORD &&
                   process.env.ANDROID_KEY_ALIAS && process.env.ANDROID_KEY_PASSWORD);

const MARK_START = "// >>> signing (auto)";
const MARK_END = "// <<< signing (auto)";

/* شيل أي كتلة أضفناها في تشغيل سابق (idempotent) */
const stripRe = new RegExp("[ \\t]*" + MARK_START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
  "[\\s\\S]*?" + MARK_END.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\n?", "g");
gradle = gradle.replace(stripRe, "");
/* وكمان نسخة قديمة (بدون علامات) عشان لو حد شغّل النسخة القديمة من السكربت */
if (!canSign) {
  gradle = gradle.replace(/\n[ \t]*signingConfigs\s*\{\s*release\s*\{[\s\S]*?\}\s*\}\n/g, "\n");
  gradle = gradle.replace(/\n[ \t]*signingConfig signingConfigs\.release\b/g, "");
}

if (canSign && !/signingConfigs\s*\{/.test(gradle)) {
  const block = `    ${MARK_START}
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    ${MARK_END}
`;

  const bt = gradle.match(/[ \t]*buildTypes\s*\{/);
  if (!bt) {
    console.warn("⚠️  مش لاقي buildTypes في build.gradle — التوقيع اتخطّى");
  } else {
    /* (أ) كتلة signingConfigs لازم تبقى جوه android { } وقبل buildTypes */
    const btAt = bt.index;
    let head = gradle.slice(0, btAt);
    let rest = gradle.slice(btAt);
    head = head.replace(/\s*$/, "\n");
    rest = block + rest;

    /* (ب) اربط buildTypes.release بالكتلة — بدور على «release {» جوّه buildTypes
           بس (مش جوّه signingConfigs، وده كان سبب فشل البناء الأول) */
    const btRest = rest.match(/buildTypes\s*\{/);
    const btEnd = btRest.index + btRest[0].length;
    const relRel = rest.slice(btEnd).match(/release\s*\{/);
    const rel = relRel ? { index: btEnd + relRel.index, 0: relRel[0] } : null;
    if (!rel) {
      console.warn("⚠️  مش لاقي buildTypes.release — التوقيع اتخطّى");
    } else {
      const at = rel.index + rel[0].length;
      const after = rest.slice(at);
      const soon = after.slice(0, 500);
      if (!/signingConfig\s+signingConfigs\.release/.test(soon)) {
        rest = rest.slice(0, at) + "\n            signingConfig signingConfigs.release" + after;
      }
    }
    gradle = head + rest;
  }
} else if (canSign) {
  console.warn("⚠️  build.gradle فيه signingConfigs من قبل — ما أضفناش نسخة تانية");
} else if (ksPath && !ksOnDisk) {
  console.log("• ملف الـkeystore مش موجود على القرص (" + ksPath + ") → البناء هيكون debug");
} else {
  console.log("• مفيش مفاتيح توقيع كاملة في البيئة → البناء هيكون debug");
}

if (gradle !== before) {
  fs.writeFileSync(GRADLE, gradle);
  console.log("✓ build.gradle اتحدّث: versionName=" + version + " versionCode=" + code);
} else {
  console.log("• build.gradle زي ما هو (versionName=" + version + ")");
}
