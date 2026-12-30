# 🚀 إصدار نسخة جديدة + توقيع الأندرويد

كل خطوات الإصدار، وتفاصيل مفتاح التوقيع، وسبب أهمية النسخة الاحتياطية للمفتاح.

---

## ١) خطوات إصدار نسخة (checklist)

1. **ارفع النسخة** في الأربعة ملفات (لازم يكونوا نفس الرقم):
   `package.json` · `adhkar-app/package.json` · `adhkari-desktop/package.json` · `package-lock.json`
2. **حدّث** `CHANGELOG.md` بقسم جديد `## [x.y.z]`.
3. **حدّث** أسماء الملفات في `README.md` لو اتغيّرت (الأسماء فيها رقم النسخة).
4. اعمل commit وادمج في `main` بعد ما الفحوصات تنجح.
5. **وسم الإصدار:**
   ```bash
   git tag -a v1.11.0 -m "أذكاري 1.11.0"
   git push origin v1.11.0
   ```
6. الوسم بيشغّل تلقائيًا: **بناء APK** + **بناء ويندوز (x64 · ia32 · arm64)**، والاتنين
   بيرفعوا ملفاتهم على **Release** جديد بنفس رقم الوسم.
7. راجع الـRelease: لازم يبقى فيه **٩ ملفات** (APK + ٦ ملفات exe لويندوز 10/11 + exe لويندوز 7/8 + `Adhkari-<ver>-web.zip`).

> `versionCode` الأندرويد بيتحسب تلقائيًا من النسخة: `major*10000 + minor*100 + patch`
> (مثال: `1.11.0` → `11100`). لازم يزيد مع كل إصدار، وإلا أندرويد بيرفض التحديث فوق القديم.

---

## ٢) مفتاح توقيع الأندرويد — أهم حاجة في المشروع

بدون مفتاح توقيع ثابت:
- الأندرويد بيرفض تحديث التطبيق فوق نفسه (لازم مسح وتسطيب من الأول).
- مستحيل الرفع على Google Play.

### الملفات (مش موجودة في Git — متعمّد)

| الملف | إيه ده |
|---|---|
| `.ci/release.keystore` | المفتاح نفسه (PKCS12 · RSA 2048 · صلاحية 45 سنة · alias `adhkari`) |
| `.ci/ANDROID_KEYSTORE_BASE64.txt` | نفس المفتاح بصيغة base64 (ده اللي بيتحط في السر) |
| `.ci/keystore-secrets.txt` | الباسوردات + البصمة SHA-256 + تعليمات الإدخال |

المجلد `.ci/` **مستثنى في `.gitignore`** — عشان كده مش مرفوع على GitHub بأي شكل.

> ⚠️ **اعمل نسخة احتياطية من المفتاح والباسورد في مكان آمن (مدير باسوردات + نسخة على فلاشة).**
> لو ضاع المفتاح، مفيش تحديثات مستقبلية ممكنة لنفس التطبيق — هتحتاج تغيّر `appId` وتبدأ صفحة
> جديدة على Google Play.

### الأسرار الأربعة على GitHub

`Settings` → `Secrets and variables` → `Actions` → **New repository secret** (٤ مرات، كل واحد باسمه):

| الاسم | القيمة |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | محتوى `.ci/ANDROID_KEYSTORE_BASE64.txt` كامل (سطر واحد) |
| `ANDROID_KEYSTORE_PASSWORD` | باسورد الـkeystore |
| `ANDROID_KEY_ALIAS` | `adhkari` |
| `ANDROID_KEY_PASSWORD` | نفس باسورد الـkeystore |

الأسرار دي مش بتتقري من المكتبات — ليه؟ لأن `gh secret set` بيحتاج صلاحية
`actions:write` على المستودع، والـGitHub App المستخدم في الأتمتة مبيملكهاش (بيرجّع 403).
لازم تتحط من الواجهة أو من جهازك بـ`gh` بعد تسجيل دخولك.

---

## ٣) إزاي البناء بيستخدم المفتاح؟

الترتيب في `.github/workflows/build-apk.yml`:

1. `فك تشفير مفتاح التوقيع` — بيفك `ANDROID_KEYSTORE_BASE64` ويكتب `.ci/release.keystore`.
2. `التأكد إن مفتاح التوقيع والباسوردات سليمة` — `keytool` بيتأكد من (أ) الباسورد والـalias،
   (ب) باسورد المفتاح نفسه. لو فيه سر غلط، البناء بيقف هنا برسالة واضحة **قبل** ما يضيّع وقت.
3. `ضبط النسخة والتوقيع` — `tools/patch-android.js` بيضيف `signingConfigs.release` لـ`build.gradle`
   ويقرا الباسوردات من متغيرات البيئة وقت البناء (مفيش أي سر مكتوب في الملفات).
4. `بناء APK` — `assembleRelease` لو المفتاح موجود، وإلا `assembleDebug` مع تحذير.
5. `التحقق من توقيع الـAPK` — `apksigner --print-certs` بيطبع الشهادة، وبيحذّر لو رجعت
   `CN=Android Debug`، وبيعلّق النتيجة على الـPR.
6. `نشر على Releases` عند وسم `v*` — بإعادة محاولة (٦ مرات) لأن أكتر من مهمة بتنشر في نفس اللحظة.

### بناء موقّع من جهازك

```bash
export ANDROID_KEYSTORE_PATH="$PWD/.ci/release.keystore"
export ANDROID_KEYSTORE_PASSWORD=...   # من .ci/keystore-secrets.txt
export ANDROID_KEY_ALIAS=adhkari
export ANDROID_KEY_PASSWORD=...
node tools/patch-android.js && bash adhkar-app/build.sh
```

من غير المتغيرات دي، البناء بيدخل وضع debug تلقائيًا وقيم التوقيع بتتشال من `build.gradle`.

---

## ٤) التحقق من ملف APK بنفسك

```bash
apksigner verify --print-certs Adhkari-1.10.1.apk
```

المتوقع:
```
Signer #1 certificate DN: C=PS, OU=Android, O=Adhkari, CN=Adhkari
Signer #1 certificate SHA-256 digest: 1f8e1bbc…   ← نفس البصمة في .ci/keystore-secrets.txt
```

لو ظهر `CN=Android Debug` فالنسخة دي debug: بتشتغل للتجربة لكن مش هتقبل التحديث فوق نسخة موقّعة.

---

## ٥) أخطاء شائعة في الـCI (وحلولها)

| الخطأ | السبب والحل |
|---|---|
| `Resource not accessible by integration` عند `gh secret set` | الـtoken بتاع الأتمتة مالوش صلاحية على الأسرار — تُضاف من الواجهة |
| خطأ في خطوة «تسمية الملف بالنسخة» | مهام `build` بتشغّل الأوامر جوّه `adhkar-app` افتراضيًا — أي أمر من جذر المستودع محتاج `working-directory: .` |
| البناء بيفشل عند gradle بعد إضافة التوقيع | لازم `signingConfig` يتحط جوّه `buildTypes.release` (مش جوّه `signingConfigs.release`) — اتصلّح في `tools/patch-android.js` |
| Release ناقص ملفات (مثلاً x64) | تعارض إنشاء الـRelease من أكتر من مهمة في نفس الوقت — اتحلّ بإعادة المحاولة |
| `App not installed` عند تحديث أندرويد | التوقيع اتغيّر بين النسختين — لازم مسح النسخة القديمة مرة واحدة |
| فشل بناء ويندوز `EPERM` / `ENOENT` | تعارض ملفات مؤقتة — أعد تشغيل المهمة (rerun) |
| فشل خطوة «فحص إن البرنامج بيفتح فعلاً» | التطبيق المغلّف مش بيحمّل الواجهة — شوف تعليق الـCI على الـPR (بيحتوي نتيجة الـsmoke) |
| أيقونة ويندوز مش زي الموبايل | شغّل `npm run icons` (بيولّد `adhkari-desktop/icon.ico` من أيقونة الموبايل) |

---

## ٦) أين ملفات الـRelease؟

| الملف | إيه ده |
|---|---|
| `Adhkari-<ver>.apk` | نسخة الأندرويد (موقّعة بمفتاح الإصدار) |
| `Adhkari-<ver>-x64-portable.exe` | ويندوز 64-بت — ملف واحد بدون تثبيت |
| `Adhkari-<ver>-x64-setup.exe` | ويندوز 64-بت — مثبّت |
| `Adhkari-<ver>-ia32-…` | ويندوز 32-بت |
| `Adhkari-<ver>-arm64-…` | ويندوز ARM |
| `Adhkari-<ver>-win7-ia32-portable.exe` | ويندوز 7/8 (Electron 22) — للأجهزة القديمة جدًا |
| `Adhkari-<ver>-web.zip` | نسخة المتصفح (الأخف — ~٦ ميجا) |

المصدر: تبويب **Actions** → آخر تشغيل → **Artifacts** (نسخة مؤقتة ٩٠ يوم)، أو
**Releases** (النسخة الدائمة اللي المستخدمين بينزّلوا منها).
