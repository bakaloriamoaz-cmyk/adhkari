const { app, BrowserWindow, Menu, shell, protocol, session, dialog, ipcMain } = require("electron");
const fs = require("fs");
const os = require("os");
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
const DIAGNOSE = process.argv.includes("--diagnose");

/* مسار بيانات ثابت ومفهوم للجميع: %APPDATA%\Adhkari
   (قبل كده كان اسم مجلد الحزمة adhkari-desktop) — وبننقل بيانات المستخدم القديمة
   مرة واحدة عشان العدّادات والإعدادات ما تضيعش. */
function setupUserData() {
  try {
    const appData = app.getPath("appData");
    const target = path.join(appData, "Adhkari");
    const legacy = path.join(appData, "adhkari-desktop");
    if (!fs.existsSync(target) && fs.existsSync(legacy)) {
      try { fs.cpSync(legacy, target, { recursive: true }); } catch (e) {}
    }
    app.setPath("userData", target);
  } catch (e) { /* لو فشل نكمّل بالافتراضي */ }
}
setupUserData();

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

/* الأجهزة الضعيفة (٣ جيجا أو أقل): بنقفل تسريع الرسوميات تلقائيًا.
   عملية الـGPU لوحدها بتاخد ٥٠–١٠٠ ميجا، والواجهة كلها CSS خفيف مش محتاجاه —
   وده بيفرق جدًا على جهاز ٢ جيجا. الوضع الآمن اليدوي بيعمل نفس الحاجة. */
const LOW_RAM = os.totalmem() < 3 * 1024 * 1024 * 1024;

log(
  "==== start ====",
  "electron", process.versions.electron,
  "chrome", process.versions.chrome,
  "arch", process.arch,
  "win", (typeof process.getSystemVersion === "function" ? process.getSystemVersion() : os.release()),
  "ram", Math.round(os.totalmem() / 1048576) + "MB",
  "free", Math.round(os.freemem() / 1048576) + "MB",
  "safe-mode", (SAFE_MODE || LOW_RAM) ? "on" : "off"
);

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

/* ملاحظة مهمة: ما بنقفلش تسريع الرسوميات تلقائيًا على الذاكرة القليلة.
   القرار ده كان بيزوّد التقطيع لأن الرسم بيرجع للمعالج. تسريع الرسوميات بيخلي
   الحركة أنعم — والتخفيف بيتم من جوه التطبيق (وضع الأداء) مش من الـElectron.
   لو كارت الشاشة/التعريف فيه مشكلة، المستخدم يشغّل --safe-mode بنفسه. */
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

function registerAppProtocol() {
  if (typeof protocol.handle === "function" && typeof Response === "function") {
    protocol.handle("app", serveAppUrl);
    log("protocol: app:// via handle()");
    return;
  }
  /* Electron 21/22 (نسخة ويندوز 7/8) مفيهمش protocol.handle ولا Response عام */
  protocol.registerBufferProtocol("app", (req, cb) => {
    const file = pathFromAppUrl(req.url);
    if (!file) return cb({ error: -6 });
    fs.readFile(file, (err, data) => {
      if (err) { log("serve 404:", file, err && err.code); return cb({ error: -6 }); }
      cb({ mimeType: MIME[path.extname(file).toLowerCase()] || "application/octet-stream", data });
    });
  }, (err) => { if (err) log("registerBufferProtocol failed:", err && err.message); });
  log("protocol: app:// via registerBufferProtocol()");
}

function missingWebFiles() {
  try { return !fs.existsSync(path.join(ROOT, "index.html")); } catch (e) { return true; }
}

/* ---------------- حفظ الإعدادات على القرص (مش على localStorage بس) ----------------
   ليه؟ لأن كروم بيكتب localStorage/IndexedDB على القرص بشكل مؤجّل، ولو التطبيق
   اتقفل بسرعة (أو العملية اتقتلت) الخلفية والإعدادات ترجع لأول مرة. فبنكتب نسخة
   JSON في %APPDATA%\Adhkari\settings-store.json مع كل حفظ، والواجهة بتقراها
   في preload قبل أي سكربت، والصور بتتحفظ كملفات في مجلد media.
--------------------------------------------------------------------------------- */
function storeFile() { return path.join(app.getPath("userData"), "settings-store.json"); }
function mediaDir() { return path.join(app.getPath("userData"), "media"); }
function safeName(key) {
  return String(key || "img").replace(/[^\w.-]/g, "_").slice(0, 80) + ".txt";
}

function writeStore(keys) {
  try {
    const file = storeFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const payload = JSON.stringify({ ts: Date.now(), keys: keys || {} });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, payload, "utf8");
    fs.renameSync(tmp, file);                    /* كتابة ذرّية: مفيش ملف نص-نص */
    return true;
  } catch (e) {
    log("store: write failed", e && e.message);
    return false;
  }
}

function readStoreFile() {
  try { return JSON.parse(fs.readFileSync(storeFile(), "utf8")); } catch (e) { return null; }
}

ipcMain.on("store:read", (e) => {
  const snap = readStoreFile();
  if (!snap || !snap.keys) log("store: no disk copy yet — نكمل بالتخزين المحلي");
  e.returnValue = snap || null;
});

ipcMain.on("store:write", (e, keys) => { writeStore(keys); });

ipcMain.handle("media:set", (e, key, val) => {
  try {
    if (typeof val !== "string") return false;
    fs.mkdirSync(mediaDir(), { recursive: true });
    const f = path.join(mediaDir(), safeName(key));
    const tmp = f + ".tmp";
    fs.writeFileSync(tmp, val, "utf8");
    fs.renameSync(tmp, f);
    log("media: saved", safeName(key), val.length, "chars");
    return true;
  } catch (err) { log("media: set failed", err && err.message); return false; }
});

ipcMain.handle("media:get", (e, key) => {
  try {
    const f = path.join(mediaDir(), safeName(key));
    if (!fs.existsSync(f)) return null;
    return fs.readFileSync(f, "utf8");
  } catch (err) { log("media: get failed", err && err.message); return null; }
});

ipcMain.handle("media:del", (e, key) => {
  try { fs.unlinkSync(path.join(mediaDir(), safeName(key))); return true; } catch (err) { return false; }
});

/* ---- سحب الحالة من الواجهة وحفظها (مش معتمدين على أي جسر في preload) ----
   الطريقة: main بيسأل الصفحة نفسها عن مفاتيح التخزين والصور ويحفظها بنفسه.
   كده الحفظ شغال حتى لو الـpreload/contextBridge اتعطّل لأي سبب. */
const DUMP_JS = `(async () => {
  const keys = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf("adhkari_") === 0) keys[k] = localStorage.getItem(k);
    }
  } catch (e) {}
  const media = {};
  try {
    if (typeof mediaGet === "function") {
      const names = ["bg_mainBg", "bg_cardBg"];
      for (let i = 0; i < names.length; i++) {
        const v = await mediaGet(names[i]);
        if (typeof v === "string" && v) media[names[i]] = v;
      }
    }
  } catch (e) {}
  return { keys: keys, media: media, bridge: (typeof window.adhkariDisk) };
})()`;

let pullBusy = false;
async function pullStore(why) {
  if (!win || win.isDestroyed() || !win.webContents || pullBusy) return false;
  pullBusy = true;
  try {
    const snap = await win.webContents.executeJavaScript(DUMP_JS);
    if (!snap || !snap.keys) return false;
    /* حماية: مانكتبش لقطة فاضية/ناقصة فوق نسخة كاملة (مثلاً وقت تحميل الصفحة) */
    if (Object.keys(snap.keys).length < 2) { log("store: pull ignored (empty)", why); return false; }
    writeStore(snap.keys);
    const media = snap.media || {};
    const names = Object.keys(media);
    if (names.length) {
      try { fs.mkdirSync(mediaDir(), { recursive: true }); } catch (e) {}
      names.forEach((k) => {
        try {
          const f = path.join(mediaDir(), safeName(k));
          fs.writeFileSync(f + ".tmp", media[k], "utf8");
          fs.renameSync(f + ".tmp", f);
        } catch (e) { log("media: pull write failed", k, e && e.message); }
      });
    }
    log("store: pulled (" + why + ")", Object.keys(snap.keys).length, "keys ·", names.length, "media · bridge:", snap.bridge);
    return true;
  } catch (e) {
    log("store: pull failed (" + why + ")", e && e.message);
    return false;
  } finally {
    pullBusy = false;
  }
}

/* رجوع الصور من القرص لـIndexedDB (لو اتكتبت في ملفات media) */
async function restoreMediaFromDisk() {
  try {
    const dir = mediaDir();
    if (!fs.existsSync(dir)) return;
    const items = {};
    fs.readdirSync(dir).forEach((f) => {
      if (!/\.txt$/.test(f)) return;
      try { items[f.replace(/\.txt$/, "")] = fs.readFileSync(path.join(dir, f), "utf8"); } catch (e) {}
    });
    if (!Object.keys(items).length) return;
    const n = await win.webContents.executeJavaScript(`(async () => {
      const items = ${JSON.stringify(items)};
      if (typeof mediaPut !== "function" || typeof mediaGet !== "function") return 0;
      let n = 0;
      for (const k in items) {
        let cur = null;
        try { cur = await mediaGet(k); } catch (e) {}
        if (!cur) { try { await mediaPut(k, items[k]); n++; } catch (e) {} }
      }
      if (n && typeof hydrateBgs === "function") { try { await hydrateBgs(); } catch (e) {} }
      return n;
    })()`);
    log("media: restored from disk", n);
  } catch (e) { log("media: restore failed", e && e.message); }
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
      backgroundThrottling: true,
      preload: path.join(__dirname, "preload.js")
    }
  });

  Menu.setApplicationMenu(null);

  win.once("ready-to-show", () => { if (win) win.show(); });

  /* قبل ما النافذة تتقفل: حفظ مضمون على القرص قبل الخروج بضعة أجزاء من الثانية */
  win.on("close", (e) => {
    if (win.__quitting) return;
    e.preventDefault();
    win.__quitting = true;
    try { win.webContents.send("app:flush"); } catch (err) {}
    Promise.race([pullStore("close"), new Promise((r) => setTimeout(r, 2000))]).then(() => {
      try { if (session && session.defaultSession && session.defaultSession.flushStorageData) session.defaultSession.flushStorageData(); } catch (err) {}
      try { win.destroy(); } catch (err) {}
    });
  });

  /* حفظ دوري: لو العملية اتقتلت فجأة، أقصى حاجة تضيع = آخر 20 ثانية */
  const autoSave = setInterval(() => { if (win && !win.isDestroyed() && !win.__quitting) pullStore("auto"); }, 20000);
  win.on("closed", () => { clearInterval(autoSave); });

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
    setTimeout(() => { restoreMediaFromDisk(); }, 1200);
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
const PAGE_PROBE = `(() => {
  const b = document.body;
  return {
    title: document.title,
    bodyLen: b ? b.innerText.trim().length : 0,
    cards: document.querySelectorAll('.card, .dhikr-card, #card').length,
    bg: getComputedStyle(document.body).backgroundColor,
    url: location.href
  };
})()`;

async function probePage() {
  await new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    win.webContents.once("did-finish-load", finish);
    setTimeout(finish, 15000);
  });
  await new Promise((r) => setTimeout(r, 1200));
  try {
    /* لو الـrenderer علّق لأي سبب، ما نستناش للأبد */
    return await Promise.race([
      win.webContents.executeJavaScript(PAGE_PROBE),
      new Promise((_, reject) => setTimeout(() => reject(new Error("probe timeout")), 8000))
    ]);
  } catch (e) {
    log("probe failed:", e && e.message);
    return { error: String(e && e.message) };
  }
}

/* فحص ثبات الخلفية على الكمبيوتر:
   ١) نحفظ لون خلفية مميّز من الواجهة → لازم يظهر في ملف القرص (settings-store.json).
   ٢) نمحي تخزين المتصفح بالكامل ونعيد تحميل الصفحة → preload لازم يرجّع اللون من القرص.
   لو أي خطوة فشلت، الفحص يفشل — ده بالظبط الباج اللي المستخدم بيشتكي منه. */
const SMOKE_BG = "#123456";
async function smokePersistence() {
  try {
    /* بنغيّر إعداد التطبيق نفسه (مش localStorage على طول) عشان save() تحفظه فعلاً */
    await win.webContents.executeJavaScript(`(() => {
      settings.mainBg = {type: "color", value: "${SMOKE_BG}"};
      applySettings();
      save();
      return settings.mainBg.value;
    })()`);
    await new Promise((r) => setTimeout(r, 400));
    const bridgeInfo = await win.webContents.executeJavaScript("(typeof window.adhkariDisk)");
    await pullStore("smoke");                      /* الحفظ الفعلي على القرص */
    const snap = readStoreFile();
    const onDisk = !!(snap && snap.keys && String(snap.keys["adhkari_settings_v1"] || "").indexOf(SMOKE_BG) !== -1);

    /* محاكاة إغلاق البرنامج وفتحه تاني: التخزين المحلي بيضيع، القرص بيفضل */
    await win.webContents.executeJavaScript("localStorage.clear(); true");
    win.webContents.reload();
    await probePage();

    const after = await win.webContents.executeJavaScript(`(() => {
      const el = document.getElementById("bgLayer");
      return {
        painted: el ? getComputedStyle(el).backgroundColor : "",
        keys: Object.keys(localStorage).filter(k => k.indexOf("adhkari_") === 0).length,
        fromDisk: (localStorage.getItem("adhkari_settings_v1") || "").indexOf("${SMOKE_BG}") !== -1,
        bgValue: (typeof settings === "object" && settings.mainBg) ? String(settings.mainBg.value || "") : ""
      };
    })()`);
    const ok = onDisk && after.fromDisk && after.painted === "rgb(18, 52, 86)";
    log("smoke persist:", JSON.stringify({onDisk, bridge: bridgeInfo, after}));
    return { ok, detail: {onDisk, bridge: bridgeInfo, after} };
  } catch (e) {
    log("smoke persist failed:", e && e.message);
    return { ok: false, detail: { error: String(e && e.message) } };
  }
}

async function runSmoke() {
  log("smoke test start");
  /* ساعة أمان: مهما حصل، لازم نرجّع نتيجة ونقفل — عشان الـCI ما يعلّقش */
  const watchdog = setTimeout(() => { log("smoke watchdog"); smokeResult(false, "watchdog"); }, 45000);
  const info = await probePage();
  const persist = await smokePersistence();
  clearTimeout(watchdog);
  const ok = !!(info && !info.error && info.bodyLen > 40) && persist.ok;
  log("smoke info:", JSON.stringify(info), "persist:", JSON.stringify(persist.detail));
  smokeResult(ok, JSON.stringify(Object.assign({}, info, {store: persist.detail})));
}

/* --diagnose: بيكتب ملف تقرير على سطح المكتب المستخدم يبعته، وبيوضّح السبب
   لو البرنامج مش قادر يفتح الواجهة على جهازه. */
async function runDiagnose() {
  log("diagnose start");
  const info = await probePage();
  const lines = [];
  const add = (...a) => lines.push(a.join(" "));
  add("أذكاري — تقرير تشخيص");
  add("التاريخ:", new Date().toISOString());
  add("");
  add("نسخة ويندوز:", (typeof process.getSystemVersion === "function" ? process.getSystemVersion() : os.release()));
  add("المعمارية:", process.arch, "/", os.arch());
  add("الذاكرة الكلية:", Math.round(os.totalmem() / 1048576), "ميجا · المتاح:", Math.round(os.freemem() / 1048576), "ميجا");
  add("Electron:", process.versions.electron, "· Chrome:", process.versions.chrome);
  add("الوضع الآمن:", (SAFE_MODE || LOW_RAM) ? "مفعّل" + (LOW_RAM ? " (تلقائي: ذاكرة أقل من ٣ جيجا)" : "") : "مقفول");
  add("مجلد البيانات:", app.getPath("userData"));
  add("ملف السجل:", logPath());
  add("ملفات الواجهة:", missingWebFiles() ? "ناقصة ✖" : "موجودة ✔");
  try { add("حالة تسريع الرسوميات:", JSON.stringify(app.getGPUFeatureStatus())); } catch (e) { add("GPU: غير متاح"); }
  add("");
  add("نتيجة فحص الشاشة:", JSON.stringify(info));
  const okNow = !!(info && !info.error && info.bodyLen > 40);
  add("الخلاصة:", okNow ? "الواجهة اتحمّلت تمام ✔" : "الواجهة مش بتحمّل ✖ (جرّب --safe-mode)");
  add("");
  add("لو الواجهة مش بتحمّل: جرّب تشغيل البرنامج بـ --safe-mode، وبعدها ابعت الملف ده.");

  let out = null;
  try {
    const desktop = app.getPath("desktop");
    out = path.join(desktop, "Adhkari-تقرير.txt");
    fs.writeFileSync(out, lines.join("\n"), "utf8");
  } catch (e) {
    out = logPath();
    log("diagnose write failed:", e && e.message);
  }
  if (!SMOKE) {
    dialog.showMessageBox({
      type: okNow ? "info" : "warning",
      title: "أذكاري — تقرير التشخيص",
      message: okNow ? "الواجهة شغالة تمام ✅" : "الواجهة مش بتحمّل ❌",
      detail: "التقرير اتحفظ في:\n" + (out || "(غير متاح)") + "\n\nابعت الملف ده لو محتاج مساعدة.",
      buttons: ["تمام"]
    }).then(() => { try { if (out) shell.showItemInFolder(out); } catch (e) {} app.exit(0); });
  } else {
    app.exit(0);
  }
}

/* ------------------------- التشغيل ------------------------- */
app.whenReady().then(() => {
  log("app ready · electron", process.versions.electron, "· safe-mode", SAFE_MODE ? "on" : "off");

  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(false));

  registerAppProtocol();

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
  else if (DIAGNOSE) runDiagnose();

  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch((e) => {
  log("whenReady failed:", e && (e.stack || e.message));
  if (SMOKE) return smokeResult(false, String(e && e.message));
  dialog.showErrorBox("أذكاري — مقدرش يبدأ", String(e && (e.stack || e.message)) + "\n\nالسجل: " + (logPath() || ""));
  app.exit(3);
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("before-quit", () => {
  /* آخر لقطة: ندفع أي بيانات متبقّية للقرص قبل الخروج */
  try { if (session && session.defaultSession && session.defaultSession.flushStorageData) session.defaultSession.flushStorageData(); } catch (e) {}
  try { if (logStream) logStream.end(); } catch (e) {}
});
