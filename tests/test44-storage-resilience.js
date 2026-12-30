/* فحوصات: مقاومة تلف التخزين + تنقية الإعدادات المستوردة + نسخة احتياطية v2
   + نافذة التعديل الداخلية (بدل prompt) + تنظيف العدّادات المحذوفة */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

const APP = 'file://' + path.join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

const boot = async (b, seed) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  if (seed) {
    await p.addInitScript((data) => {
      Object.keys(data).forEach(k => { try { localStorage.setItem(k, data[k]); } catch (e) {} });
    }, seed);
  }
  await p.goto(APP);
  await p.waitForTimeout(800);
  return { ctx, p, errs };
};

(async () => {
  const b = await chromium.launch();

  /* ===== 1) تخزين تالف لا يسقِط التطبيق ===== */
  const bad = {
    'adhkari_list_v1': '{"not":"array"}',
    'adhkari_settings_v1': '"oops"',
    'adhkari_counts_v1': '[1,2,3]',
    'adhkari_progress_v1': '{broken'
  };
  const t1 = await boot(b, bad);
  const st1 = await t1.p.evaluate(() => ({
    adhkar: adhkar.length,
    groups: groups.length,
    theme: document.body.dataset.theme,
    text: document.getElementById('dhikrText').textContent.trim().length,
    fatal: document.getElementById('fatalBar').classList.contains('hidden'),
    counted: Object.keys(counts).length
  }));
  ok('التطبيق بيفتح رغم تلف البيانات', st1.adhkar > 0 && st1.text > 0, `adhkar=${st1.adhkar}`);
  ok('الإعدادات التالفة رجعت للافتراضي (بدون انهيار)', st1.theme === 'gold', st1.theme);
  ok('الأذكار التالفة رجعت للافتراضي (97 ذكر)', st1.adhkar === 97, `adhkar=${st1.adhkar}`);
  ok('العدّادات التالفة اتنضفت', st1.counted === 0, `counts=${st1.counted}`);
  ok('شريط الإنقاذ مخفي لما التطبيق يشتغل', st1.fatal === true);
  ok('مفيش أخطاء JS غير متوقعة', t1.errs.length === 0, t1.errs.slice(0, 2).join(' | '));
  await t1.ctx.close();

  /* ===== 2) نسخة احتياطية v2 شاملة ===== */
  const t2 = await boot(b);
  const bk = await t2.p.evaluate(() => {
    settings.theme = 'neon'; save();
    adhkar.push({ id: 'custom-x', text: 'ذكر مخصص للاختبار', count: 7, cat: 'أذكار عامة' }); save();
    counts['custom-x'] = 4; currentGroup = 'أذكار عامة'; computeView(); current = 0; done = 4; saveProgress();
    const o = JSON.parse(backupPayload());
    return {
      v: o.v,
      hasGroups: Array.isArray(o.groups) && o.groups.length > 0,
      hasCounts: !!o.counts && o.counts['custom-x'] === 4,
      hasProgress: !!o.progress && o.progress.group === 'أذكار عامة' && o.progress.done === 4,
      hasSettings: !!o.settings && o.settings.theme === 'neon'
    };
  });
  ok('النسخة الاحتياطية بقت v2', bk.v === 2, String(bk.v));
  ok('النسخة فيها المجموعات', bk.hasGroups === true);
  ok('النسخة فيها العدّادات', bk.hasCounts === true);
  ok('النسخة فيها مكان التوقف', bk.hasProgress === true);
  ok('النسخة فيها الإعدادات', bk.hasSettings === true);

  /* ===== 3) تنقية إعدادات مستوردة خطيرة ===== */
  const clean = await t2.p.evaluate(() => {
    const evil = {
      theme: 'hacker',
      fontScale: 99,
      mainBg: { type: 'gradient', value: 'url(https://evil.test/pixel.png)' },
      cardBg: { type: 'image', value: 'javascript:alert(1)' },
      textColor: { type: 'color', value: 'red;background:url(http://evil.test)' },
      textStroke: { width: 99, color: 'red;background:url(x)' },
      doneTitle: 'ط'.repeat(500),
      led: 'yes'
    };
    const s = sanitizeSettings(evil);
    return {
      theme: s.theme,
      fontScale: s.fontScale,
      mainBgSafe: !/https?:|evil/.test(s.mainBg.value || ''),
      cardBg: s.cardBg.type,
      textColor: s.textColor.type,
      strokeW: s.textStroke.width,
      strokeC: s.textStroke.color,
      titleLen: s.doneTitle.length,
      led: s.led
    };
  });
  ok('ستايل غير معروف بيرجع للافتراضي', clean.theme === 'gold', clean.theme);
  ok('حجم الخط البعيد بيتقصّر لحد المسموح', clean.fontScale === 2, String(clean.fontScale));
  ok('خلفية فيها رابط خارجي اترفضت', clean.mainBgSafe === true);
  ok('خلفية javascript: اترفضت', clean.cardBg === 'auto', clean.cardBg);
  ok('لون نص فيه حقن CSS اترفض', clean.textColor === 'auto', clean.textColor);
  ok('حدود النص اتقصّرت ولونها اترفض', clean.strokeW === 1.6 && clean.strokeC === 'auto', `${clean.strokeW}|${clean.strokeC}`);
  ok('عنوان الإتمام اتقصّر لـ80 حرف', clean.titleLen === 80, String(clean.titleLen));

  /* ===== 4) نافذة التعديل بدل prompt ===== */
  const modal = await t2.p.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    document.querySelector('.nav-btn[data-view="List"]').click();
    await wait(150);
    /* بنعدّل أول ذكر في القائمة المعروضة (مش بالضرورة adhkar[0]) */
    const items = listItems();
    if (!items.length) return { error: 'empty-list' };
    const target = items[0];
    const idx = target.i;
    const beforeText = target.d.text, beforeCount = target.d.count;
    const editBtn = document.querySelector('.dhikr-item .mini-btn[data-act="edit"]');
    if (!editBtn) return { error: 'no-edit-button' };
    editBtn.click();
    await wait(150);
    const opened = !document.getElementById('editModal').classList.contains('hidden');
    const prefillText = document.getElementById('editText').value;
    const prefillNum = document.getElementById('editNum').value;
    document.getElementById('editText').value = 'نص بعد التعديل';
    document.getElementById('editNum').value = '9';
    document.getElementById('editSave').click();
    await wait(200);
    return {
      beforeText, beforeCount, opened, prefillText, prefillNum,
      after: adhkar[idx].text, countValue: adhkar[idx].count,
      closed: document.getElementById('editModal').classList.contains('hidden')
    };
  });
  ok('زر التعديل بيفتح نافذة داخلية', modal.opened === true, modal.error || '');
  ok('النافذة بتفتح على القيم الحالية',
    modal.prefillText === modal.beforeText && modal.prefillNum === String(modal.beforeCount),
    `${String(modal.prefillText || '').slice(0, 14)}|${modal.prefillNum}`);
  ok('الحفظ بغيّر النص', modal.after === 'نص بعد التعديل', String(modal.after || '').slice(0, 14));
  ok('الحفظ بغيّر العدد', modal.countValue === 9, String(modal.countValue));
  ok('النافذة بتتقفل بعد الحفظ', modal.closed === true);

  /* ===== 5) حذف ذكر بيشيل عدّاده ===== */
  const prune = await t2.p.evaluate(async () => {
    counts['ghost-id'] = 5; save(); saveProgress();
    const victim = adhkar.findIndex(d => d.id === 'custom-x');
    adhkar.splice(victim > -1 ? victim : 0, 1);
    pruneCounts(); save();
    return { ghost: Object.keys(counts).filter(k => k === 'ghost-id' || k === 'custom-x').length, saved: save() };
  });
  ok('العدّادات اليتيمة بتتشال', prune.ghost === 0, String(prune.ghost));
  await t2.ctx.close();

  /* ===== 6) استيراد ملف v2 بيرجّع العدّادات ومكان التوقف ===== */
  const tmpFile = path.join(os.tmpdir(), 'adhkari-test-backup.json');
  const t3 = await boot(b);
  const payload = await t3.p.evaluate(() => {
    const list = adhkar.slice(0, 3).map(d => ({ id: d.id, text: d.text, count: 3, cat: 'أذكار الصباح' }));
    list[0].id = 'imp-1'; list[1].id = 'imp-2'; list[2].id = 'imp-3';
    return JSON.stringify({
      app: 'adhkari', v: 2, adhkar: list,
      groups: [{ id: 'g1', name: 'أذكار الصباح' }],
      settings: { theme: 'rose', fontScale: 1.2 },
      counts: { 'imp-1': 2, 'ghost': 9 },
      progress: { current: 1, done: 2, finished: false, group: 'أذكار الصباح' }
    });
  });
  fs.writeFileSync(tmpFile, payload, 'utf8');
  await t3.p.setInputFiles('#importFile', tmpFile);
  await t3.p.waitForTimeout(700);
  const imp = await t3.p.evaluate(() => ({
    adhkar: adhkar.length,
    theme: document.body.dataset.theme,
    counts: Object.keys(counts).length,
    hasGhost: !!counts['ghost'],
    group: currentGroup,
    current, done
  }));
  ok('الاستيراد رجّع الأذكار', imp.adhkar === 3, String(imp.adhkar));
  ok('الاستيراد رجّع الستايل', imp.theme === 'rose', imp.theme);
  ok('الاستيراد رجّع العدّادات الخاصة بالأذكار الموجودة', imp.counts === 1 && imp.hasGhost === false, `${imp.counts}|ghost=${imp.hasGhost}`);
  ok('الاستيراد رجّع مكان التوقف', imp.group === 'أذكار الصباح' && imp.current === 1, `${imp.group}|${imp.current}`);
  await t3.ctx.close();

  try { fs.unlinkSync(tmpFile); } catch (e) {}

  console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
