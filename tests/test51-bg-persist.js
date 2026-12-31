/* فحوصات ثبات الخلفية: هل الخلفية اللي اختارها المستخدم بتفضل بعد ما يقفل التطبيق؟
   (الصور بقت تتحفظ في IndexedDB، والإعدادات في localStorage بمفتاح صغير) */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

/* بنستنى لحد ما الصورة تتحمّل من IndexedDB بعد إعادة التشغيل */
async function waitImage(p, key, ms = 6000) {
  try {
    /* ملاحظة: settings معرّف بـlet في نطاق السكربت مش على window */
    await p.waitForFunction(
      (k) => typeof settings !== 'undefined' && settings[k] && settings[k].type === 'image'
        && String(settings[k].value || '').indexOf('data:image') === 0,
      key, { timeout: ms, polling: 100 }
    );
    return true;
  } catch (e) { return false; }
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept());

  await p.goto(APP);
  await p.waitForTimeout(700);

  /* ---------- ١) تدرّج جاهز ---------- */
  const g1 = await p.evaluate(() => {
    const preset = BG_PRESETS[2];
    settings.mainBg = { type: 'gradient', value: preset.css };
    const okSave = save(); applySettings();
    return { okSave, name: preset.name };
  });
  await p.reload(); await p.waitForTimeout(700);
  const a1 = await p.evaluate(() => ({
    type: settings.mainBg.type,
    painted: (getComputedStyle(document.getElementById('bgLayer')).backgroundImage || getComputedStyle(document.getElementById('bgLayer')).background).length > 3
  }));
  console.log(`BG: gradient saved=${g1.okSave} type=${a1.type} painted=${a1.painted} name=${g1.name}`);
  ok('الخلفية الجاهزة (تدرّج) بتفضل بعد إعادة التشغيل', a1.type === 'gradient' && a1.painted);

  /* ---------- ٢) لون مخصص ---------- */
  await p.evaluate(() => { settings.mainBg = { type: 'color', value: '#123456' }; save(); applySettings(); });
  await p.reload(); await p.waitForTimeout(700);
  const a2 = await p.evaluate(() => ({ type: settings.mainBg.type, value: settings.mainBg.value }));
  console.log(`BG: color after reload type=${a2.type} value=${a2.value}`);
  ok('لون الخلفية المخصص بيفضل بعد إعادة التشغيل', a2.type === 'color' && a2.value === '#123456');

  /* ---------- ٣) صورة صغيرة ---------- */
  const s3 = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 700;
    const g = c.getContext('2d');
    g.fillStyle = '#0b3d2e'; g.fillRect(0, 0, 400, 700);
    g.fillStyle = '#e4c46a'; g.fillRect(40, 40, 320, 620);
    const url = c.toDataURL('image/jpeg', 0.8);
    const okSet = await setImageBg('mainBg', url);
    return { okSet, len: url.length };
  });
  await p.reload();
  const i3 = await waitImage(p, 'mainBg');
  const a3 = await p.evaluate(() => ({
    type: settings.mainBg.type,
    imgSet: (getComputedStyle(document.getElementById('bgLayer')).backgroundImage || '').includes('data:image')
  }));
  console.log(`BG: smallImage len=${s3.len} set=${s3.okSet} hydrated=${i3} type=${a3.type} imgSet=${a3.imgSet}`);
  ok('الصورة الصغيرة بتفضل بعد إعادة التشغيل', i3 && a3.imgSet);

  /* ---------- ٤) صورة كبيرة (سيناkيو كاميرا الموبايل) ---------- */
  const s4 = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 2400;
    const g = c.getContext('2d');
    for (let i = 0; i < 8000; i++) {
      g.fillStyle = `hsl(${(i * 37) % 360},60%,${20 + (i % 50)}%)`;
      g.fillRect(Math.random() * 1600, Math.random() * 2400, 90, 90);
    }
    const url = c.toDataURL('image/jpeg', 0.9);
    const okSet = await setImageBg('mainBg', url);
    const stored = localStorage.getItem(LS_SETTINGS) || '';
    return { okSet, len: url.length, storedLen: stored.length };
  });
  await p.reload();
  const i4 = await waitImage(p, 'mainBg');
  const a4 = await p.evaluate(() => ({
    type: settings.mainBg.type,
    len: String(settings.mainBg.value || '').length
  }));
  console.log(`BG: bigImage len=${s4.len} set=${s4.okSet} storedLen=${s4.storedLen} hydrated=${i4} type=${a4.type} len=${a4.len}`);
  ok('الصورة الكبيرة بتفضل بعد إعادة التشغيل', i4 && a4.type === 'image');
  ok('الإعدادات المحفوظة في localStorage صغيرة (الصورة في IndexedDB)', s4.storedLen < 200000, `${s4.storedLen} حرف`);

  /* ---------- ٥) تخزين localStorage ممتلئ: الصورة لازم تفضل تتحفظ ---------- */
  const s5 = await p.evaluate(async () => {
    let filled = 0;
    try {
      const chunk = 'x'.repeat(200000);
      for (let i = 0; i < 60; i++) { localStorage.setItem('fill_' + i, chunk); filled += chunk.length; }
    } catch (e) { /* الطبيعي */ }
    const c = document.createElement('canvas'); c.width = 900; c.height = 1400;
    const g = c.getContext('2d');
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `hsl(${(i * 91) % 360},70%,45%)`;
      g.fillRect(Math.random() * 900, Math.random() * 1400, 80, 80);
    }
    const url = c.toDataURL('image/jpeg', 0.9);
    const okSet = await setImageBg('mainBg', url);
    const type = settings.mainBg.type;
    Object.keys(localStorage).filter(k => k.startsWith('fill_')).forEach(k => localStorage.removeItem(k));
    return { okSet, filled, type, len: url.length };
  });
  await p.reload();
  const i5 = await waitImage(p, 'mainBg');
  console.log(`BG: fullStorage set=${s5.okSet} filled=${s5.filled} hydrated=${i5}`);
  ok('لو localStorage ممتلئ الصورة بتفضل محفوظة (IndexedDB)', s5.okSet === true && i5);

  /* ---------- ٦) باقي الإعدادات لسه بتتحفظ ---------- */
  await p.evaluate(() => {
    settings.cardBg = { type: 'color', value: '#20140a' };
    settings.fontScale = 1.15;
    save(); applySettings();
  });
  await p.reload(); await p.waitForTimeout(900);
  const a6 = await p.evaluate(() => ({ card: settings.cardBg, fs: settings.fontScale }));
  console.log(`BG: otherSettings card=${a6.card.type}:${a6.card.value} fontScale=${a6.fs}`);
  ok('خلفية البطاقة وحجم الخط بيتحفظوا كمان', a6.card.value === '#20140a' && Math.abs(a6.fs - 1.15) < 0.001);

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
