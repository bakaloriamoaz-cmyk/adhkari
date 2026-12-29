const { app, BrowserWindow, Menu, shell, protocol, net } = require("electron");
const path = require("path");

let win = null;

/* بنقدّم الملفات على بروتوكول «app://» بدل file:// — كده التخزين المحلي
   (localStorage: العدّادات والإعدادات) شغال ومحفوظ بشكل مضمون. */
protocol.registerSchemesAsPrivileged([{
  scheme: "app",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
}]);

const ROOT = __dirname;
function toFileURL(u){
  let rel = decodeURIComponent(u.replace(/^app:\/\/app\/?/, "").split("?")[0].split("#")[0]);
  if (!rel) rel = "index.html";
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT)) return null;          /* ما نخرجش بره مجلد التطبيق */
  return require("url").pathToFileURL(full).toString();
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
      spellcheck: false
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

  /* F11 ملء الشاشة — Esc يخرج منه */
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === "Escape" && win.isFullScreen()) { win.setFullScreen(false); e.preventDefault(); }
    if ((input.control || input.meta) && input.key.toLowerCase() === "r") { win.reload(); e.preventDefault(); }
  });
}

app.whenReady().then(() => {
  protocol.handle("app", (req) => {
    const f = toFileURL(req.url);
    if (!f) return new Response("not found", { status: 404 });
    return net.fetch(f);
  });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
