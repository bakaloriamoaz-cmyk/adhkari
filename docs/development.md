# 🛠️ دليل المطوّر

كل اللي محتاجه عشان تشغّل المشروع وتعدّل فيه وتبني منه.

---

## ١) المتطلبات

| | لازم لإيه |
|---|---|
| **Node.js 20+** | كل حاجة (المعاينة · الاختبارات · الواجهة) |
| **JDK 17 + Android SDK** | بناء الـAPK فقط |
| ويندوز / ماك / لينكس | بناء ملفات ويندوز ممكن من أي نظام (electron-builder بيتكفّل) |

---

## ٢) أوامر المشروع

من **جذر المستودع**:

```bash
npm install          # مرة واحدة
npm run dev          # سيرفر معاينة على http://localhost:8080
npm test             # كل الفحوصات (Playwright) — بيرجّع كود فشل لو فيه فحص راسب
npm run start        # تشغيل نسخة الكمبيوتر (Electron) من المصدر
npm run sync:desktop # نسخ الواجهة من adhkar-app/www إلى adhkari-desktop/app
npm run build:apk    # بناء APK من adhkar-app/build.sh
npm run package:win  # بناء بورتابل + سيت اب لكل المعماريات
```

نتيجة `package:win`: ملفات في `adhkari-desktop/dist/`:
`Adhkari-<النسخة>-<x64|ia32|arm64>-<portable|setup>.exe`

---

## ٣) بنية المستودع

```
adhkar-app/
  www/index.html          التطبيق كله: HTML + CSS + JS في ملف واحد (المصدر الوحيد للواجهة)
  www/img/                الصور المولّدة + الصور الأصلية زي ما هي
  www/manifest.json       بيانات PWA
  native/MainActivity.java معالجة زر الرجوع (بتتنسخ وقت البناء)
  build.sh                بناء APK من سطر أوامر واحد
  build-windows.bat       نفس البناء من ويندوز
  capacitor.config.json    appId / appName / webDir
  app-icons/              أيقونات المشغّل لكل الكثافات

adhkari-desktop/
  app/main.js             نافذة Electron + بروتوكول app:// + تعطيل قائمة النظام
  icon.ico                أيقونة البرنامج
  app/index.html + app/img/   بتتولّد من adhkar-app/www — مش متتبَّعة في Git

tools/
  serve.js                سيرفر المعاينة المحلي
  sync-desktop.js         مزامنة الواجهة لنسخة الكمبيوتر
  patch-android.js        ضبط versionName/versionCode + إعداد توقيع release في build.gradle
  palestine-variants.html معاينة أشكال ثيم فلسطين (التطبيق الحقيقي + CSS بديل)
  ps-variants.css         أشكال ثيم فلسطين الستة (للمعاينة فقط)
  shots/                  لقطات الأشكال + لوحة مجمّعة

tests/                    فحوصات Playwright لكل الشاشات والستايلات (test*.js)
صور/                      لقطات من النسخ النهائية
.github/workflows/        بناء APK · بناء ويندوز · النشر على Releases
```

**قاعدة ذهبية:** `adhkar-app/www` هو المصدر الوحيد للواجهة. نسخة الكمبيوتر بتتولّد منه تلقائيًا
(`npm run sync` قبل `start` وقبل `package:win`) — فمفيش نسختين من نفس الملف.

---

## ٤) صفحات المعاينة (`npm run dev`)

| الرابط | المحتوى |
|---|---|
| `/` | التطبيق نفسه (نفس ملف الـAPK) |
| `/tools/palestine-variants.html` | أشكال ثيم فلسطين الستة: صورة لكل شكل + زر معاينة حيّة |
| `/tools/shots/all.png` | الأشكال الستة في لوحة واحدة |

السيرفر بيقرأ الملفات من جذر المستودع، فتقدر تفتح أي صورة أو صفحة مباشرة.

---

## ٥) الاختبارات

- كل الشغل في `tests/test*.js` بـ **Playwright + Chromium**، وكل ملف بيطبع PASS/FAIL
  وبيرجّع كود خروج مناسب.
- `npm test` بيشغّل `tests/run.sh` (كل الملفات بالترتيب) — وده نفسه اللي بيشتغل في GitHub Actions
  على كل push وكل pull request.
- `tests/probe-visuals.js` أداة لقطات يدوية مش جزء من التشغيل التلقائي.
- الاختبارات بتغطي: الثيمات والستايلات · زر الرجوع · العدّادات · النسخ الاحتياطي (استيراد/تصدير)
  · الأمان (منع حقن CSS/الروابط) · الهيدر · شريط التقدّم · الإعدادات.

---

## ٦) التخزين المحلي (localStorage)

| المفتاح | المحتوى |
|---|---|
| `adhkari_list_v1` | الأذكار (النص · العدد · المجموعة) |
| `adhkari_groups_v1` | أسماء المجموعات |
| `adhkari_settings_v1` | الستايل · الخلفيات · الخط · الإضاءة |
| `adhkari_counts_v1` | عدّاد كل ذكر حسب معرّفه |
| `adhkari_progress_v1` | الذكر الحالي والمجموعة وحالة الإتمام |
| `adhkari_float_v1` | مكان الزر العائم |

- أي قيمة تالفة أو من نوع غلط بترجع للافتراضي بدل ما التطبيق يقع، ولو الإقلاع فشل بيظهر شريط
  «إصلاح البيانات» في آخر الشاشة.
- النسخة الاحتياطية **v2** بتشمل الأذكار والمجموعات والإعدادات والعدّادات ومكان التوقف
  (ملفات v1 القديمة لسه مقروءة). الاستيراد بيمر على تحقّق كامل (منع حقن CSS/الروابط الخارجية).

### ليه `app://` في نسخة الكمبيوتر؟
Electron بيمنع أحيانًا `localStorage` على `file://`، فالنسخة بتقدّم الملفات من بروتوكول داخلي
`app://` (مسجّل كـstandard + secure). كل الطلبات بتتحقق إنها جوّه مجلد التطبيق
(حماية من الخروج بـ`../`)، وأي رابط خارجي بيتفتح في المتصفح مش جوّه التطبيق.

---

## ٧) أين تعدّل إيه؟

| عايز تعدّل | المكان |
|---|---|
| نص/شكل الشاشة الرئيسية · الستايلات · العدّاد | `adhkar-app/www/index.html` (CSS في أول الملف، JS بعده) |
| الأذكار الافتراضية | `adhkar-app/www/index.html` (قسم البيانات الأولية `SEED`) |
| الخطوط والصور | `adhkar-app/www/img/` |
| أيقونة الأندرويد | `adhkar-app/app-icons/` (وبتتنسخ وقت البناء في الـCI) |
| أيقونة ويندوز | `adhkari-desktop/icon.ico` |
| نسخة الإصدار | `package.json` · `adhkar-app/package.json` · `adhkari-desktop/package.json` · `package-lock.json` |

خطوات إصدار نسخة جديدة + التوقيع: [release-and-signing.md](release-and-signing.md).
