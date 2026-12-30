#!/usr/bin/env node
/**
 * نسخ واجهة التطبيق من المصدر الوحيد (adhkar-app/www) إلى نسخة الكمبيوتر.
 *
 * سبب وجود الملف: قبل كده كان فيه نسختين متطابقتين من index.html (753KB لكل واحدة)
 * وصور مكرّرة (5.8MB × 2)، فأي إصلاح لازم يتكرر مرتين. دلوقتي المصدر واحد
 * والنسخة التانية بتتولّد تلقائيًا قبل `npm start` أو قبل بناء الويندوز.
 */
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "..", "adhkar-app", "www");
const DEST = path.join(__dirname, "..", "adhkari-desktop", "app");
const FILES = ["index.html", "manifest.json"];
const DIRS = ["img"];

function copyFile(rel) {
  const from = path.join(SRC, rel);
  if (!fs.existsSync(from)) {
    console.warn("⚠️  مش موجود: " + rel);
    return false;
  }
  fs.mkdirSync(path.dirname(path.join(DEST, rel)), { recursive: true });
  fs.copyFileSync(from, path.join(DEST, rel));
  return true;
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.error("✖ مجلد المصدر مش موجود: " + SRC);
    process.exit(1);
  }
  fs.mkdirSync(DEST, { recursive: true });

  FILES.forEach(copyFile);
  DIRS.forEach((dir) => {
    const from = path.join(SRC, dir);
    if (!fs.existsSync(from)) return;
    fs.mkdirSync(path.join(DEST, dir), { recursive: true });
    for (const entry of fs.readdirSync(from)) {
      copyFile(path.join(dir, entry));
    }
  });

  const index = path.join(DEST, "index.html");
  if (!fs.existsSync(index)) {
    console.error("✖ فشل توليد app/index.html");
    process.exit(1);
  }
  const kb = Math.round(fs.statSync(index).size / 1024);
  console.log("✅ تم مزامنة واجهة التطبيق → adhkari-desktop/app (index.html: " + kb + "KB)");
}

main();
