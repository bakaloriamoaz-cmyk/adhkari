/* فحوصات: حركة عدّاد ثيم فلسطين مع كل تسبيحة
   (كلاس ps-tap + وميض دوّار + مؤشر تقدّم العلم) + احترام تقليل الحركة */
const { chromium } = require('playwright');
const path = require('path');

const APP = 'file://' + path.join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  await p.goto(APP);
  await p.waitForTimeout(700);

  await p.evaluate(() => {
    settings.theme = 'palestine';
    settings.led = false;
    settings.autoNext = false;
    save(); applySettings();
    currentGroup = 'أذكار الصباح'; computeView();
    current = 0; done = 0; finished = false; render();
  });
  await p.waitForTimeout(150);

  /* ١) عنصر الوميض موجود وشكله متظبّط */
  const sheen = await p.evaluate(() => {
    const el = document.querySelector('.ring .ps-sheen');
    if (!el) return { exists: false };
    const cs = getComputedStyle(el);
    return { exists: true, position: cs.position, masked: !!(cs.maskImage || cs.webkitMaskImage), opacity: cs.opacity };
  });
  ok('عنصر الوميض موجود جوه العدّاد', sheen.exists === true);
  ok('الوميض طبقة فوق الحلقة ومقصوص بشكل دائري', sheen.position === 'absolute' && sheen.masked === true, `${sheen.position}|${sheen.masked}`);

  /* ٢) الدوسة بتضيف كلاس الحركة */
  const tap = await p.evaluate(async () => {
    const card = document.getElementById('dhikrCard');
    const ring = document.querySelector('.ring');
    card.click();
    await new Promise(r => setTimeout(r, 30));
    const has = ring.classList.contains('ps-tap');
    const animName = getComputedStyle(ring).animationName;
    const sheenAnim = getComputedStyle(document.querySelector('.ring .ps-sheen')).animationName;
    const numAnim = getComputedStyle(document.getElementById('ringNum')).animationName;
    return { has, animName, sheenAnim, numAnim };
  });
  ok('الدوسة بتشغّل كلاس الحركة على العدّاد', tap.has === true);
  ok('فيها توهّج على الحلقة', /psGlowPop/.test(tap.animName), tap.animName);
  ok('وفيها وميض دوّار على العلم', /psSweep/.test(tap.sheenAnim), tap.sheenAnim);
  ok('وفيها نبضة على الرقم', /psNumPop/.test(tap.numAnim), tap.numAnim);

  /* ٣) الكلاس بيتشال لوحده بعد الحركة (مش بيفضل عالق) */
  await p.waitForTimeout(900);
  const cleared = await p.evaluate(() => !document.querySelector('.ring').classList.contains('ps-tap'));
  ok('الحركة بتترجع لحالتها بعد ما تخلص', cleared === true);

  /* ٣.١) خط العدّاد: نفس حركة باقي الثيمات (stroke-dashoffset بانتقال ناعم) */
  const line = await p.evaluate(() => {
    const c = document.getElementById('ringProg');
    const cs = getComputedStyle(c);
    const afterCs = getComputedStyle(document.querySelector('.ring'), '::after');
    return {
      stroke: cs.stroke,
      transProp: cs.transitionProperty,
      transDur: cs.transitionDuration,
      svgZ: getComputedStyle(document.querySelector('.ring svg')).zIndex,
      afterContent: afterCs.content,
      afterMask: afterCs.maskImage || afterCs.webkitMaskImage || 'none'
    };
  });
  ok('خط العدّاد ظاهر في ثيم فلسطين (مش transparent)', line.stroke !== 'rgba(0, 0, 0, 0)' && line.stroke !== 'none', line.stroke);
  ok('الخط بيلون بتدرّج العلم', /psRingGrad/.test(line.stroke), line.stroke);
  ok('للخط نفس انتقال باقي الثيمات (stroke-dashoffset)', /stroke-dashoffset/.test(line.transProp) && line.transDur === '0.3s',
     `${line.transProp} ${line.transDur}`);
  ok('الخط فوق قرص العلم', Number(line.svgZ) > 0, line.svgZ);
  ok('قوس الـmask القديم اتشال (مفيش قوس مزدوج)', line.afterMask === 'none',
     `${line.afterContent} | ${line.afterMask}`);

  /* ٣.٢) نفس الدوسة بتحرّك الخط (stroke-dashoffset بيقل) */
  const lineTap = await p.evaluate(async () => {
    const c = document.getElementById('ringProg');
    const idx = viewList.findIndex(d => (d.count | 0) >= 5);
    current = idx < 0 ? 0 : idx;
    done = 0; finished = false; render();
    await new Promise(r => setTimeout(r, 60));
    const before = parseFloat(c.style.strokeDashoffset || '0');
    document.getElementById('dhikrCard').click();
    await new Promise(r => setTimeout(r, 60));
    const after = parseFloat(c.style.strokeDashoffset || '0');
    return { before, after };
  });
  ok('الدوسة بتحرّك خط العدّاد', lineTap.after < lineTap.before, `${lineTap.before} → ${lineTap.after}`);

  /* ٤) مؤشر تقدّم العلم بيتحرك مع العدّاد */
  const prog = await p.evaluate(async () => {
    /* نختار ذكر عدده أكبر من ٥ عشان التقدّم يبان بوضوح */
    const idx = viewList.findIndex(d => (d.count | 0) >= 5);
    current = idx < 0 ? 0 : idx;
    done = 0; finished = false; render();
    await new Promise(r => setTimeout(r, 80));
    const ring = document.querySelector('.ring');
    const before = parseFloat(getComputedStyle(ring).getPropertyValue('--ps-prog')) || 0;
    document.getElementById('dhikrCard').click();
    await new Promise(r => setTimeout(r, 120));
    const after = parseFloat(getComputedStyle(ring).getPropertyValue('--ps-prog')) || 0;
    return { before, after };
  });
  ok('مؤشر التقدّم على شكل العلم بيتحرك مع العدّاد', prog.after > prog.before, `${prog.before} → ${prog.after}`);

  /* ٥) احترام تقليل الحركة */
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const p2 = await ctx2.newPage();
  await p2.goto(APP);
  await p2.waitForTimeout(600);
  const reduced = await p2.evaluate(async () => {
    settings.theme = 'palestine'; save(); applySettings(); render();
    const ring = document.querySelector('.ring');
    document.getElementById('dhikrCard').click();
    await new Promise(r => setTimeout(r, 40));
    return {
      hasClass: ring.classList.contains('ps-tap'),
      animName: getComputedStyle(ring).animationName
    };
  });
  ok('مع «تقليل الحركة» مفيش أنيميشن', reduced.animName === 'none' || reduced.hasClass === false, `${reduced.animName}|${reduced.hasClass}`);
  await ctx2.close();

  ok('مفيش أخطاء JS', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
