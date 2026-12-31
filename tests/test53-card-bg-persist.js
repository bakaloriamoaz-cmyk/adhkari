/* فحص ثبات خلفية البطاقة (زي «قبضة الحرية») مع النيون شغال.
   الباج اللي الملف ده بيقفله: خلفيات البطاقة الجاهزة اللي فيها url()/gradient كانت
   بتتحفظ بنوع "color"، والتحقق عند الإقلاع كان بيرفضها فيرجّع «حسب الستايل». */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

const FIST = 'linear-gradient(var(--card-veil),var(--card-veil)), url("img/bg-fist-1600.jpg") center/cover no-repeat, #fffdf6';
const GOLD = 'linear-gradient(150deg,#fdf6dd,#f3e2a7)';

const cardImg = (p) => p.evaluate(() => {
  const el = document.getElementById('dhikrCard');
  return {
    img: el ? getComputedStyle(el).backgroundImage : '',
    card: el ? getComputedStyle(el).backgroundColor : '',
    led: el ? el.classList.contains('led') : false,
    type: typeof settings === 'object' ? settings.cardBg.type : '',
    value: typeof settings === 'object' ? String(settings.cardBg.value || '') : ''
  };
});

const readLS = (p) => p.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('adhkari_settings_v1') || '{}'); } catch (e) { return {}; }
});

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept());
  await p.goto(APP);
  await p.waitForTimeout(800);
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.reload();
  await p.waitForTimeout(800);

  /* ================= ١) اختيار «قبضة الحرية» من الإعدادات (كليب حقيقي) ================= */
  const clicked = await p.evaluate(() => {
    const btns = [...document.querySelectorAll('#cardBgSwatches .swatch')];
    const btn = btns.find(x => x.title === 'قبضة الحرية (صورتك)');
    if (!btn) return {found: false, n: btns.length};
    btn.click();
    return {found: true, n: btns.length, cls: btn.className};
  });
  console.log('PICK: ' + JSON.stringify(clicked));
  ok('زرار «قبضة الحرية» موجود في إعدادات خلفية البطاقة', clicked.found === true, `عدد الأزرار=${clicked.n}`);

  const afterPick = await cardImg(p);
  ok('الخلفية بتتطبق فورًا على البطاقة', afterPick.img.indexOf('bg-fist-1600') !== -1, afterPick.img.slice(0, 60));
  ok('بتتحفظ بنوعها الصح (gradient مش color)', afterPick.type === 'gradient', afterPick.type);

  /* ================= ٢) بعد إعادة التشغيل: لسه موجودة ================= */
  await p.reload();
  await p.waitForTimeout(900);
  const afterReload = await cardImg(p);
  console.log('RELOAD: ' + JSON.stringify({type: afterReload.type, img: afterReload.img.slice(0, 60)}));
  ok('خلفية البطاقة فضلت بعد إعادة التشغيل', afterReload.img.indexOf('bg-fist-1600') !== -1, afterReload.img.slice(0, 60));
  ok('وقيمتها المحفوظة لسه كاملة', afterReload.value.indexOf('bg-fist-1600') !== -1, afterReload.value.slice(0, 40));

  /* ================= ٣) + النيون شغال: ما بيتلغاش ================= */
  const ledOn = await p.evaluate(() => {
    settings.led = true; save(); applySettings();
    try { if (typeof applyLed === 'function') applyLed(); } catch (e) {}
    return {on: !!settings.led};
  });
  await p.waitForTimeout(200);
  await p.reload();
  await p.waitForTimeout(900);
  const afterLed = await cardImg(p);
  console.log('LED: ' + JSON.stringify({led: afterLed.led, img: afterLed.img.slice(0, 60)}));
  ok('النيون لسه شغال بعد إعادة التشغيل', afterLed.led === true);
  ok('الخلفية ما اتلغتش والنيون شغال', afterLed.img.indexOf('bg-fist-1600') !== -1, afterLed.img.slice(0, 60));

  /* ================= ٤) خلفية بطاقة تدرّج فاتح (زي «ذهبي فاتح») ================= */
  await p.evaluate((css) => {
    const btns = [...document.querySelectorAll('#cardBgSwatches .swatch')];
    const btn = btns.find(x => x.title === 'ذهبي فاتح');
    if (btn) btn.click(); else { settings.cardBg = bgFromCss(css); save(); applySettings(); }
  }, GOLD);
  await p.reload();
  await p.waitForTimeout(900);
  const gold = await cardImg(p);
  ok('تدرّج «ذهبي فاتح» بيفضل بعد إعادة التشغيل', gold.img.indexOf('linear-gradient') !== -1 && gold.value.indexOf('#fdf6dd') !== -1,
    gold.img.slice(0, 50));

  /* ================= ٥) إصلاح ذاتي لبيانات محفوظة قديمة (نوعها غلط) ================= */
  await p.evaluate((css) => {
    /* بنكتب الشكل القديم الباگ من جوه التطبيق نفسه — لأن قبل التحميل فيه flushState()
       بيكتب الإعدادات الحالية، فأي كتابة مباشرة على localStorage بتتمسح. */
    settings.cardBg = {type: 'color', value: css};
    settings.led = true;
    save();
  }, FIST);
  await p.reload();
  await p.waitForTimeout(900);
  const healed = await cardImg(p);
  console.log('HEAL: ' + JSON.stringify({type: healed.type, img: healed.img.slice(0, 60)}));
  ok('الإعداد القديم الباگ بيتصلّح لوحده (color → gradient)', healed.type === 'gradient', healed.type);
  ok('والصورة بترجع تترسم', healed.img.indexOf('bg-fist-1600') !== -1, healed.img.slice(0, 60));

  /* ================= ٦) الحفظ لسه سليم في التخزين ================= */
  const ls = await readLS(p);
  const lsType = ls.cardBg && ls.cardBg.type;
  ok('النوع المحفوظ في التخزين صح', lsType === 'gradient', String(lsType));

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
