#!/usr/bin/env node
/**
 * سيرفر تطوير بسيط بدون أي اعتماديات خارجية.
 *   npm run dev     → http://localhost:8080
 * بيقدّم adhkar-app/www فقط (نفس الملف اللي بيتحط في الـ APK والنسخة المكتبية).
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const REPO = path.join(__dirname, "..");
const ROOT = path.join(REPO, "adhkar-app", "www");        /* التطبيق */
const TOOLS = path.join(REPO, "tools");                   /* صفحات معاينة/تصميم */
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml"
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || "/").split("?")[0]);

  /* اختصار: /preview → صفحة أشكال الثيم */
  if (url === "/preview" || url === "/themes" || url === "/variants") {
    res.writeHead(302, { location: "/tools/palestine-variants.html", "cache-control": "no-store" }).end();
    return;
  }

  /* /tools/* → صفحات المعاينة (مثال: /tools/palestine-variants.html) */
  let base = ROOT, rel;
  if (url === "/tools" || url.startsWith("/tools/")) {
    base = TOOLS;
    rel = url.replace(/^\/tools\/?/, "") || "palestine-variants.html";
  } else {
    rel = url === "/" ? "index.html" : url.replace(/^\/+/, "");
  }
  const file = path.normalize(path.join(base, rel));

  // ما نخرجش بره المجلد المسموح
  if (path.relative(base, file).startsWith("..")) {
    res.writeHead(403).end("forbidden");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("not found");
      return;
    }
    res.writeHead(200, {
      "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log("▶ التطبيق:      http://localhost:" + PORT + "/");
  console.log("▶ معاينة الثيمات: http://localhost:" + PORT + "/tools/palestine-variants.html");
  console.log("  (أو باختصار: /preview)");
  console.log("  (المصدر: " + ROOT + ")");
});
