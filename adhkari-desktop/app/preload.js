/* أذكاري — نسخة الكمبيوتر: جسر الحفظ على القرص
   -----------------------------------------------------------------------------
   المشكلة اللي بيحلها: لو التطبيق اتقفل بسرعة أو العملية اتقتلت، كروم ممكن
   ما يلحقش يكتب localStorage/IndexedDB على القرص — فالخلفية والإعدادات ترجع
   لأول مرة. الحل: نسخة على القرص في %APPDATA%\Adhkari\settings-store.json
   بتتكتب مع كل حفظ، وبتتحمّل هنا **قبل** أي سكربت في الصفحة.
------------------------------------------------------------------------------ */
const { ipcRenderer, contextBridge } = require("electron");

/* ١) استرجاع الإعدادات من القرص قبل إقلاع الواجهة (مزامن — لازم يخلص بدري) */
(function restoreFromDisk() {
  try {
    const snap = ipcRenderer.sendSync("store:read");
    if (!snap || !snap.keys) return;
    const ts = Number(snap.ts || 0);
    const localTs = Number(localStorage.getItem("__adhkari_disk_ts") || 0);
    if (ts && ts < localTs) return;               /* النسخة المحلية أحدث */
    let n = 0;
    for (const k in snap.keys) {
      if (!/^adhkari_/.test(k)) continue;
      try { localStorage.setItem(k, snap.keys[k]); n++; } catch (e) {}
    }
    try { localStorage.setItem("__adhkari_disk_ts", String(ts)); } catch (e) {}
    if (n) console.log("adhkari: استرجعنا", n, "مفتاح من القرص");
  } catch (e) { /* لو فشل نكمل بالتخزين المحلي زي الأول */ }
})();

/* ٢) واجهة بسيطة للواجهة (media = الصور الكبيرة بره localStorage) */
contextBridge.exposeInMainWorld("adhkariDisk", {
  save(keys) { try { ipcRenderer.send("store:write", keys); } catch (e) {} },
  mediaGet(key) { return ipcRenderer.invoke("media:get", key); },
  mediaSet(key, val) { return ipcRenderer.invoke("media:set", key, val); },
  mediaDel(key) { return ipcRenderer.invoke("media:del", key); }
});

/* ٣) لما النافذة تتقفل: نطلب من الواجهة تحفظ فورًا قبل ما البرنامج يخرج */
ipcRenderer.on("app:flush", () => {
  try { window.dispatchEvent(new Event("adhkari-flush")); } catch (e) {}
});
