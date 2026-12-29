const { app, BrowserWindow, Menu, shell, protocol, net, session, dialog } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

let win = null;

/* بنقدّم الملفات على بروتوكول «app://» بدل file:// — كده التخزين المحلي
   (localStorage: العدّادات والإعدادات) شغال ومحفوظ بشكل مضمون. */
protocol.registerSchemesAsPrivileged([{
  scheme: "app",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
}]);

/* واجهة التطبيق بتتولّد من المصدر الوحيد: adhkar-app/www
   (npm run sync:desktop — أو تلقائيًا قبل npm start). */
const ROOT = __dirname;

function toFileURL(u){
  let rel = decodeURIComponent(String(u).replace(/^app:\/\/app\/?/, "").split("?")[0].split("#")[0]);
  if (!rel) rel = "index.html";
  const full = path.normalize(path.join(ROOT, rel));
  /* حماية من الخروج بره مجلد التطبيق: path.relative أدق من startsWith
     (startsWith كان بيسمح بمجلد شقيق بنفس البداية مثل /app-secret). */
  const inside = path.relative(ROOT, full);
  if (inside.startsWith("..") || path.isAbsolute(inside)) return null;
  return pathToFileURL(full).toString();
}

function missingWebFiles(){
  return !fs.existsSync(path.join(ROOT, "index.html"));
}

function createWindow() {
  win = new BrowserWindow({
    width: 420,
    height: 900,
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
      webSecurity: true
    }
  });

  Menu.setApplicationMenu(null);
  win.loadURL("app://app/index.html");
  win.once("ready-to-show", () => win.show());

  /* كل رابط خارجي يفتح في المتصفح مش جوه التطبيق */
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  /* منع أي تنقّل داخل النافذة يخرج عن ملفات التطبيق (will-navigate مش مغطّى
     بـ setWindowOpenHandler لأنه بيخص الروابط اللي بتغيّر الصفحة نفسها). */
  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("app://")) return;
    e.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });

  /* F11 ملء الشاشة — Esc يخرج منه */
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === "Escape" && win.isFullScreen()) { win.setFullScreen(false); e.preventDefault(); }
    if ((input.control || input.meta) && input.key.toLowerCase() === "r") { win.reload(); e.preventDefault(); }
  });
}

app.whenReady().then(() => {
  /* التطبيق بيشتغل أوفلاين بالكامل — مفيش أي صلاحية (كاميرا/موقع/إشعارات) */
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(false));

  protocol.handle("app", (req) => {
    const f = toFileURL(req.url);
    if (!f) return new Response("not found", { status: 404 });
    return net.fetch(f);
  });

  if (missingWebFiles()) {
    dialog.showErrorBox(
      "ملفات الواجهة ناقصة",
      "شغّل الأمر ده مرة واحدة من جذر المستودع:\n\nnpm run sync:desktop\n\n(بيتولّد adhkari-desktop/app/index.html من adhkar-app/www)"
    );
    app.quit();
    return;
  }

  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
