/* فحوصات الأداء: هل التطبيق خفيف وسريع على جهاز ضعيف؟
   بنحاكي جهاز قديم: معالج بطيء ٤ مرات (CPU throttle 4x) + نواتين بس + ذاكرة معلنة ١ جيجا،
   وبنقيس: زمن الإقلاع · سرعة استجابة العدّاد للدوس · سلاسة الحركة · حجم الذاكرة المستخدمة.
   الحدود متساهلة عن قصد (بيئة CI مش جهاز حقيقي) — الهدف نكتشف التدهور الكبير بس. */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

(async () => {
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });

  /* محاكاة جهاز ضعيف قبل ما الصفحة تفتح */
  await ctx.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'deviceMemory', { get: () => 1 });
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
    } catch (e) {}
  });

  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));

  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  /* ===== ١) زمن الإقلاع ===== */
  const t0 = Date.now();
  await p.goto(APP);
  await p.waitForFunction(() => document.querySelector('#ringNum') !== null, null, { timeout: 15000 });
  const wall = Date.now() - t0;
  const nav = await p.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] || {};
    return { dcl: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0) };
  });
  await p.waitForTimeout(400);

  console.log(`   عدد ملّي: DCL=${nav.dcl}ms · load=${nav.load}ms · جاهز للاستخدام=${wall}ms (بمعالج أبطأ ٤×)`);
  ok('التطبيق بيفتح في أقل من ٤ ثواني على معالج أبطأ ٤ مرات', wall < 4000, `${wall}ms`);

  /* ===== ٢) استجابة العدّاد للدوس ===== */
  const tap = await p.evaluate(async () => {
    const card = document.getElementById('dhikrCard');
    const num = document.getElementById('ringNum');
    const samples = [];
    for (let i = 0; i < 10; i++) {
      const before = num.textContent;
      const t = performance.now();
      card.click();
      /* بنستنى لحد ما الرقم يتغيّر فعلاً — ده الإحساس الحقيقي بالاستجابة */
      while (num.textContent === before && performance.now() - t < 500) {
        await new Promise(r => requestAnimationFrame(r));
      }
      samples.push(performance.now() - t);
      await new Promise(r => setTimeout(r, 60));
    }
    samples.sort((a, b) => a - b);
    return { median: Math.round(samples[Math.floor(samples.length / 2)]), worst: Math.round(samples[samples.length - 1]) };
  });
  console.log(`   استجابة العدّاد: وسيط ${tap.median}ms · أسوأ حالة ${tap.worst}ms`);
  ok('الدوسة بتحدّث العدّاد في أقل من ٤٠٠ مللي ثانية', tap.worst < 400, `أسوأ ${tap.worst}ms`);

  /* ===== ٣) سلاسة الحركة (إطارات في الثانية) ===== */
  const fps = await p.evaluate(async () => {
    const card = document.getElementById('dhikrCard');
    let frames = 0;
    let worst = 0;
    let last = performance.now();
    const start = last;
    card.click();
    while (performance.now() - start < 1200) {
      await new Promise(r => requestAnimationFrame(r));
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
      frames++;
    }
    const secs = (performance.now() - start) / 1000;
    return { fps: Math.round(frames / secs), worstFrame: Math.round(worst) };
  });
  console.log(`   الحركة: ${fps.fps} إطار/ثانية · أطول تأخير إطار ${fps.worstFrame}ms`);
  ok('الحركة بتفضل ٢٠ إطار/ثانية على الأقل أثناء التسبيح', fps.fps >= 20, `${fps.fps} fps`);

  /* ===== ٤) الذاكرة المستخدمة بعد الإقلاع ===== */
  const mem = await p.evaluate(() => {
    const m = performance.memory || {};
    return {
      heap: Math.round((m.usedJSHeapSize || 0) / 1048576),
      total: Math.round((m.totalJSHeapSize || 0) / 1048576)
    };
  });
  console.log(`   الذاكرة: heap=${mem.heap} ميجا · محجوز=${mem.total} ميجا`);
  ok('ذاكرة التطبيق نفسها أقل من ٨٠ ميجا بعد الإقلاع', mem.heap > 0 && mem.heap < 80, `${mem.heap} ميجا`);

  /* ===== ٥) مفيش أخطاء JS ===== */
  ok('مفيش أي خطأ JavaScript أثناء الحمل والاستخدام', errs.length === 0, errs.slice(0, 2).join(' | '));

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
