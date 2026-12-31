#!/usr/bin/env node
/**
 * يبني **نسخة المتصفح** (أخف نسخة ممكنة): ملف ZIP فيه التطبيق والصور زي ما هم.
 *
 * ليه؟ نسخة Electron بتاخد ~٨٠ ميجا على القرص وذاكرة أكبر، وده كتير على الأجهزة
 * الضعيفة (٢ جيجا رام أو أقل). نسخة المتصفح بتتفتح بدوسة مزدوجة في أي متصفح
 * (ويندوز · آيفون · ماك · لينكس) — بدون تثبيت، وبدون إنترنت، وبذاكرة أقل بكتير.
 *
 * الاستخدام:
 *   node tools/build-web.js
 * الناتج:
 *   dist-web/Adhkari-<النسخة>-web.zip
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const WWW = path.join(ROOT, "adhkar-app", "www");
const OUT_DIR = path.join(ROOT, "dist-web");

const LAUNCHER_VBS = String.raw`' أذكاري — يفتح التطبيق في نافذة مستقلة (بدون شريط عناوين ولا تثبيت)
Option Explicit
Dim fso, sh, base, url, cands, i, exe, cmd

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")

base = fso.GetParentFolderName(WScript.ScriptFullName)
url  = "file:///" & Replace(base & "\index.html", "\", "/")

cands = Array( _
  sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe", _
  sh.ExpandEnvironmentStrings("%ProgramFiles%")      & "\Microsoft\Edge\Application\msedge.exe", _
  sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Google\Chrome\Application\chrome.exe", _
  sh.ExpandEnvironmentStrings("%ProgramFiles%")      & "\Google\Chrome\Application\chrome.exe", _
  sh.ExpandEnvironmentStrings("%LOCALAPPDATA%")      & "\Google\Chrome\Application\chrome.exe" _
)

exe = ""
For i = 0 To UBound(cands)
  If fso.FileExists(cands(i)) Then
    exe = cands(i)
    Exit For
  End If
Next

If exe = "" Then
  ' مفيش Edge ولا Chrome — نفتح بالمتصفح الافتراضي
  sh.Run """" & base & "\index.html""", 1, False
Else
  cmd = """" & exe & """ --app=""" & url & """ --window-size=470,950"
  sh.Run cmd, 1, False
End If
`;

const README = `أذكاري — نسخة المتصفح
======================

١) فك ضغط الملف في أي مكان (سطح المكتب مثلاً).
٢) دوس على index.html دوسة مزدوجة — هيفتح في المتصفح ويعمل زي التطبيق بالظبط.
٣) عشان تبقى زي أيقونة تطبيق: من قائمة المتصفح اختار «تثبيت» أو «إضافة إلى الشاشة الرئيسية».

مفيش إنترنت مطلوب، وكل بياناتك محفوظة في المتصفح على جهازك.

طريقة ٢ (زي تطبيق بنافذة خاصة وبدون شريط عناوين):
  دوس دبل كليك على «تشغيل أذكاري.vbs».
  بيفتح التطبيق في نافذة مستقلة باستخدام Microsoft Edge أو Chrome الموجود على جهازك.
  لو عايز أيقونة على سطح المكتب: كليك يمين على الملف → إرسال إلى → سطح المكتب (اختصار).

لو المتصفح مسح البيانات (مسح بيانات التصفح)، ارجعها من ملف النسخ الاحتياطي جوه التطبيق.

ملاحظة: دي أخف نسخة — مناسبة للأجهزة القديمة أو اللي ذاكرتها ٢ جيجا أو أقل.
نسخة ويندوز (exe) أخف في الاستخدام اليومي (أيقونة + اختصارات) بس بتاخد ذاكرة أكتر.
`;

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function humanSize(bytes) {
  return (bytes / 1048576).toFixed(2) + " ميجا";
}

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return total;
}

function zipDir(zipPath, parentDir, folderName) {
  rmrf(zipPath);
  try {
    execFileSync("zip", ["-qr", path.basename(zipPath), folderName], { cwd: parentDir });
    return true;
  } catch (e) {
    /* لو مفيش zip على الجهاز (ويندوز مثلاً) نستخدم بايثون */
    try {
      execFileSync("python3", ["-m", "zipfile", "-c", zipPath, folderName], { cwd: parentDir });
      return true;
    } catch (e2) {
      console.error("✖ مش لاقي أداة zip ولا python3:", e2.message);
      return false;
    }
  }
}

function main() {
  const indexPath = path.join(WWW, "index.html");
  if (!fs.existsSync(indexPath)) {
    console.error("✖ مش لاقي " + indexPath);
    process.exit(1);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "adhkar-app", "package.json"), "utf8"));
  const zipName = `Adhkari-${pkg.version}-web.zip`;
  const zipPath = path.join(OUT_DIR, zipName);
  const stageName = `Adhkari-${pkg.version}`;
  const STAGE = path.join(OUT_DIR, stageName);

  rmrf(STAGE);
  copyDir(WWW, STAGE);
  fs.writeFileSync(path.join(STAGE, "اقرأني.txt"), README, "utf8");

  /* الصور الأصلية الثقيلة (٤.٩ ميجا و٥ ميجا) مش مستخدمة في العرض —
     التطبيق بيستخدم نسخ 1600 بكسل. استبعادها بيخلي الحزمة ~١ ميجا بدل ٦.٤. */
  const HEAVY = ["photo-flag.jpg", "photo-fist.png"];
  let saved = 0;
  HEAVY.forEach(f => {
    const fp = path.join(STAGE, "img", f);
    if (fs.existsSync(fp)) { saved += fs.statSync(fp).size; fs.unlinkSync(fp); }
  });
  if (saved) console.log(`  استبعدنا الصور الأصلية الثقيلة (${(saved / 1048576).toFixed(1)} ميجا) — العرض بيستخدم نسخ 1600 بكسل`);
  /* مشغّل بيفتح التطبيق في نافذة مستقلة (بدون exe — مفيد للأجهزة الضعيفة) */
  fs.writeFileSync(path.join(STAGE, "تشغيل أذكاري.vbs"), "\ufeff" + LAUNCHER_VBS, "utf8");

  /* فحص: كل مسار نسبي في index.html لازم يكون موجود فعلًا */
  const html = fs.readFileSync(indexPath, "utf8");
  const refs = [...html.matchAll(/(?:src|href)="(?!data:|https?:|#|app:)([^"]+)"/g)].map((m) => m[1]);
  const missing = [...new Set(refs)].filter((r) => !fs.existsSync(path.join(STAGE, r)));
  if (missing.length) {
    console.error("✖ ملفات مذكورة في index.html ومش موجودة في الحزمة:", missing.join(", "));
    process.exit(1);
  }

  if (!zipDir(zipPath, OUT_DIR, stageName)) process.exit(1);
  rmrf(STAGE);

  console.log(`✓ ${path.relative(ROOT, zipPath)} · ${humanSize(fs.statSync(zipPath).size)} (مضغوط) · ${humanSize(dirSize(WWW))} خام`);
  console.log("  بيتفك في أي مكان ويتفتح بـ index.html — بدون تثبيت وبدون إنترنت.");
}

main();
