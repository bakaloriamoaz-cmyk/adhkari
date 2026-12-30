const { app, BrowserWindow, Menu, shell, protocol, session, dialog } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

/* ---------------------------------------------------------------------------
   أذكاري — نسخة الكمبيوتر
   • الواجهة بتتقدّم على بروتوكول app:// (مش file://) عشان localStorage يشتغل مضمون.
   • الملفات بتتقري بـfs مش بـnet.fetch — ده مهم جدًا: الملفات جوه app.asar
     والـnet.fetch مبيقراش الـasar، فالنتيجة كانت نافذة سوداء فاضية في النسخة المثبّتة.
   • أي فشل في التحميل بيتكتب في log.txt جنب بيانات التطبيق، وبيتعرض للمستخدم برسالة
     فيها مكان اللوج بدل ما النافذة تفضل سودا من غير تفسير.
--------------------------------------------------------------------------- */

const SMOKE = process.argv.includes("--smoke-test") || process.env.ADHKARI_SMOKE_TEST === "1";
const SAFE_MODE = process.argv.includes("--safe-mode") || process.env.ADHKARI_SAFE_MODE === "1";

const ROOT = __dirname;          // جوه app.asar: .../app.asar/app
let win = null;
let logStream = null;

/* ---------------------------- اللوج ---------------------------- */
function logPath() {
  try { return path.join(app.getPath("userData"), "log.txt"); } catch (e) { return null; }
}
function log(...parts) {
  const line = `[${new Date().toISOString()}] ${parts.join(" ")}`;
  if (SMOKE) console.log(line);
  try {
    if (!logStream) {
      const p = logPath();
      if (!p) return;
      fs.mkdirSync(path.dirname(p), { recursive: true });
      /* نعمل rotate بسيط: لو اللوج عدّى 512 كيلو نبدأ من جديد */
      try { if (fs.statSync(p).size > 512 * 1024) fs.unlinkSync(p); } catch (e) {}
      logStream = fs.createWriteStream(p, { flags: "a" });
    }
    logStream.write(line + "\n");
  } catch (e) { /* مفيش لوج = ما نكسرش التطبيق */ }
}

process.on("uncaughtException", (err) => {
  log("uncaughtException:", err && (err.stack || err.message) || String(err));
  if (!SMOKE) {
    dialog.showErrorBox(
      "أذكاري — خطأ غير متوقع",
      "حصل خطأ ومقدرناش نكمّل.\n\nمكان ملف السجل:\n" + (logPath() || "(غير متاح)")
    );
  }
  app.exit(1);
});
process.on("unhandledRejection", (err) => {
  log("unhandledRejection:", err && (err.stack || err.message) || String(err));
});

/* في الوضع الآمن بنوقف تسريع الرسوميات — ده أهم حل لشاشة سودا على أجهزة
   كروت الشاشة بتاعتها قديمة أو تعريفاتها مكسورة. */
if (SAFE_MODE) app.disableHardwareAcceleration();

/* استهلاك ذاكرة أقل للأجهزة الضعيفة (2 جيجا أو أقل) */
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=256 --max-semi-space-size=4");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
app.commandLine.appendSwitch("disable-background-timer-throttling");

protocol.registerSchemesAsPrivileged([{
  scheme: "app",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
}]);

/* ----------------------- تقديم الملفات ----------------------- */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain; charset=utf-8"
};

function resolveInside(rel) {
  const full = path.normalize(path.join(ROOT, rel));
  const inside = path.relative(ROOT, full);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) return null;
  return full;
}

function pathFromAppUrl(u) {
  let rel = decodeURIComponent(String(u).replace(/^app:\/\/[^/]*\/?/, "").split("?")[0].split("#")[0]);
  if (!rel) rel = "index.html";
  return resolveInside(rel);
}

async function serveAppUrl(req) {
  const file = pathFromAppUrl(req.url);
  if (!file) return new Response("not found", { status: 404 });
  try {
    const data = await fs.promises.readFile(file);
    return new Response(data, {
      status: 200,
      headers: { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" }
    });
  } catch (e) {
    log("serve 404:", file, e && e.code);
    return new Response("not found", { status: 404 });
  }
}

function missingWebFiles() {
  try { return !fs.existsSync(path.join(ROOT, "index.html")); } catch (e) { return true; }
}

/* ------------------------- النافذة ------------------------- */
function createWindow() {
  const winIcon = path.join(__dirname, "..", "icon.ico");
  win = new BrowserWindow({
    ...(fs.existsSync(winIcon) ? { icon: winIcon } : {}),
    width: 460,
    height: 940,
    minWidth: 360,
    minHeight: 560,
    backgroundColor: "#0d1512",
    title: "أذكاري",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
      backgroundThrottling: false
    }
  });

  Menu.setApplicationMenu(null);

  win.once("ready-to-show", () => { if (win) win.show(); });

  /* كل رابط خارجي يفتح في المتصفح مش جوه التطبيق */
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("app://")) return;
    e.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });

  /* F11 ملء الشاشة · Esc خروج · Ctrl+R إعادة تحميل */
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === "Escape" && win.isFullScreen()) { win.setFullScreen(false); e.preventDefault(); }
    if ((input.control || input.meta) && input.key && input.key.toLowerCase() === "r") { win.reload(); e.preventDefault(); }
  });

  win.webContents.on("render-process-gone", (e, details) => {
    log("render-process-gone:", details && details.reason, details && details.exitCode);
  });
  win.webContents.on("preload-error", (e, p, err) => log("preload-error:", p, err && err.message));

  loadApp();
  return win;
}

let loadAttempts = 0;
async function loadApp() {
  loadAttempts += 1;
  const target = "app://app/index.html";
  try {
    await win.loadURL(target);
    log("loaded ok:", target, "attempt", loadAttempts);
    return true;
  } catch (e) {
    log("loadURL failed:", target, e && (e.code || e.message));
  }
  /* محاولة ثانية: file:// مباشرة (بتشتغل حتى لو البروتوكول الداخلي وقع) */
  try {
    const fallback = pathToFileURL(path.join(ROOT, "index.html")).toString();
    await win.loadURL(fallback);
    log("loaded via file:// fallback:", fallback);
    return true;
  } catch (e) {
    log("file:// fallback failed:", e && (e.code || e.message));
  }
  showFatal();
  return false;
}

function showFatal() {
  if (SMOKE) { smokeResult(false, "load failed"); return; }
  const p = logPath() || "(غير متاح)";
  dialog.showErrorBox(
    "أذكاري — مقدرش يفتح الواجهة",
    "البرنامج اشتغل لكن ملفات الواجهة مش راضية تتحمّل.\n\n" +
    "جرّب بالترتيب:\n" +
    "١) اقفل البرنامج وشغّله تاني (كليك يمين → Run as administrator لو لزم)\n" +
    "٢) شغّله بالوضع الآمن:  Adhkari.exe --safe-mode\n" +
    "٣) ابعت ملف السجل ده للمطوّر:\n" + p + "\n\n" +
    "(في أول سطرين من اللوج بنلاقي السبب بالظبط)"
  );
  app.exit(2);
}

/* ---------------------- وضع الفحص الذاتي ---------------------- */
/* بينادى في الـCI بعد التغليف: Adhkari.exe --smoke-test
   بيتأكد إن النافذة فتحت والواجهة اتحمّلت فعلاً، وبيرجّع كود خروج 0/1. */
function smokeOut(text) {
  const arg = process.argv.find((a) => a.startsWith("--smoke-out="));
  const target = arg ? arg.slice("--smoke-out=".length) : process.env.ADHKARI_SMOKE_OUT;
  if (!target) return;
  try { fs.writeFileSync(target, text, "utf8"); } catch (e) { log("smoke-out write failed:", e && e.message); }
}
function smokeResult(ok, extra) {
  const msg = (ok ? "SMOKE_OK" : "SMOKE_FAIL") + " " + (extra || "");
  console.log(msg);
  smokeOut(msg);
  app.exit(ok ? 0 : 1);
}
async function runSmoke() {
  log("smoke test start");
  win.webContents.once("did-finish-load", async () => {
    try {
      await new Promise((r) => setTimeout(r, 1200));
      const info = await win.webContents.executeJavaScript(
        `(() => {
          const b = document.body;
          return {
            title: document.title,
            bodyLen: b ? b.innerText.trim().length : 0,
            cards: document.querySelectorAll('.card, .dhikr-card, #card').length,
            bg: getComputedStyle(document.body).backgroundColor,
            url: location.href
          };
        })()`
      );
      const ok = !!(info && info.bodyLen > 40);
      log("smoke info:", JSON.stringify(info));
      smokeResult(ok, JSON.stringify(info));
    } catch (e) {
      log("smoke evaluate failed:", e && e.message);
      smokeResult(false, String(e && e.message));
    }
  });
  setTimeout(() => { log("smoke timeout"); smokeResult(false, "timeout"); }, 25000);
}

/* ------------------------- التشغيل ------------------------- */
app.whenReady().then(() => {
  log("app ready · electron", process.versions.electron, "· safe-mode", SAFE_MODE ? "on" : "off");

  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(false));

  protocol.handle("app", serveAppUrl);

  if (missingWebFiles()) {
    const msg = "ملفات الواجهة ناقصة (index.html مش موجود جوه التطبيق)";
    log(msg);
    if (SMOKE) return smokeResult(false, msg);
    dialog.showErrorBox("ملفات الواجهة ناقصة",
      "شغّل الأمر ده مرة واحدة من جذر المستودع:\n\nnpm run sync:desktop\n\n" +
      "(بيتولّد adhkari-desktop/app/index.html من adhkar-app/www)");
    app.quit();
    return;
  }

  createWindow();
  if (SMOKE) runSmoke();

  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch((e) => {
  log("whenReady failed:", e && (e.stack || e.message));
  if (SMOKE) return smokeResult(false, String(e && e.message));
  dialog.showErrorBox("أذكاري — مقدرش يبدأ", String(e && (e.stack || e.message)) + "\n\nالسجل: " + (logPath() || ""));
  app.exit(3);
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("before-quit", () => { try { if (logStream) logStream.end(); } catch (e) {} });
