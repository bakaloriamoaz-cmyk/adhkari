/* فحوصات: اختصارات الكيبورد + وضع الأداء (perf-light) */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 900, height: 900 } });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept());
  await p.goto(APP);
  await p.waitForTimeout(800);

  /* ================= ١) مسافة = تسبيح ================= */
  const t1 = await p.evaluate(() => {
    currentGroup = null; computeView();
    current = 0; done = 0; finished = false; render();
    return { before: done, num: document.getElementById('ringNum').textContent };
  });
  await p.keyboard.press(' ');
  await p.waitForTimeout(220);
  const a1 = await p.evaluate(() => ({ done, num: document.getElementById('ringNum').textContent }));
  console.log(`KEY: space before=${t1.done}(${t1.num}) after=${a1.done}(${a1.num})`);
  ok('مسافة بتزوّد العدّاد', a1.done === t1.done + 1, `${t1.done} → ${a1.done}`);

  /* Enter كمان */
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  const a1b = await p.evaluate(() => done);
  ok('Enter بيعمل تسبيح كمان', a1b === a1.done + 1, `${a1.done} → ${a1b}`);

  /* ================= ٢) الأسهم = التالي/السابق ================= */
  const before = await p.evaluate(() => current);
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(300);
  const afterNext = await p.evaluate(() => current);
  await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(300);
  const afterPrev = await p.evaluate(() => current);
  console.log(`KEY: current ${before} --→ ${afterNext} --← ${afterPrev}`);
  ok('السهم يمين بينقل للذكر التالي', afterNext !== before, `${before} → ${afterNext}`);
  ok('السهم شمال بيرجع للذكر السابق', afterPrev === before, `${afterNext} → ${afterPrev}`);

  /* السهم تحت كمان = التالي */
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(250);
  const afterDown = await p.evaluate(() => current);
  ok('السهم تحت بينقل للذكر التالي كمان', afterDown !== afterPrev, `${afterPrev} → ${afterDown}`);

  /* ================= ٣) + و - لحجم الخط ================= */
  const f0 = await p.evaluate(() => settings.fontScale);
  await p.keyboard.press('+');
  await p.waitForTimeout(150);
  const f1 = await p.evaluate(() => settings.fontScale);
  await p.keyboard.press('-');
  await p.waitForTimeout(150);
  const f2 = await p.evaluate(() => settings.fontScale);
  console.log(`KEY: fontScale ${f0} → ${f1} → ${f2}`);
  ok('زرار + بيكبّر الخط', f1 > f0, `${f0} → ${f1}`);
  ok('زرار - بيصغّر الخط', f2 <= f1, `${f1} → ${f2}`);

  /* ================= ٤) الكتابة في حقل ما بتتحكمش بالكيبورد ================= */
  const typed = await p.evaluate(async () => {
    const inp = document.getElementById('doneTitleInput');
    if (!inp) return { skip: true };
    const d0 = done;
    inp.focus();
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await new Promise(r => setTimeout(r, 150));
    inp.blur();
    return { skip: false, d0, d1: done };
  });
  if (!typed.skip) {
    ok('الكتابة في حقل الإدخال ما بتزوّدش العدّاد', typed.d1 === typed.d0, `${typed.d0} → ${typed.d1}`);
  }

  /* ================= ٥) وضع الأداء ================= */
  const light = await p.evaluate(async () => {
    settings.theme = 'palestine'; settings.led = true;
    settings.perfMode = 'light';
    save(); applySettings(); applyLed();
    await new Promise(r => setTimeout(r, 200));
    const ring = document.querySelector('.led-ring');
    return {
      cls: document.body.classList.contains('perf-light'),
      ledAnim: ring ? getComputedStyle(ring).animationName : 'none',
      shadow: getComputedStyle(document.getElementById('dhikrCard')).boxShadow
    };
  });
  console.log(`PERF: light class=${light.cls} ledAnim=${light.ledAnim} shadow=${light.shadow.slice(0, 20)}`);
  ok('«أخف» بتضيف كلاس perf-light', light.cls === true);
  ok('«أخف» بتوقف حركة الليد', light.ledAnim === 'none', light.ledAnim);
  ok('«أخف» بتشيل ظلال البطاقة', light.shadow === 'none', light.shadow.slice(0, 30));

  const high = await p.evaluate(async () => {
    settings.perfMode = 'high';
    save(); applySettings();
    await new Promise(r => setTimeout(r, 200));
    return {
      cls: document.body.classList.contains('perf-light'),
      ledAnim: (() => { const r = document.querySelector('.led-ring'); return r ? getComputedStyle(r).animationName : 'none'; })()
    };
  });
  console.log(`PERF: high class=${high.cls} ledAnim=${high.ledAnim}`);
  ok('«كامل» بترجّع الحركات', high.cls === false && high.ledAnim !== 'none', `${high.ledAnim}`);

  /* ================= ٦) الكشف التلقائي على جهاز ضعيف ================= */
  const slowCtx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await slowCtx.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 1 });
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
  });
  const sp = await slowCtx.newPage();
  await sp.goto(APP);
  await sp.waitForTimeout(800);
  const auto = await sp.evaluate(() => ({
    mode: settings.perfMode,
    light: document.body.classList.contains('perf-light')
  }));
  console.log(`PERF: auto mode=${auto.mode} light=${auto.light}`);
  ok('الجهاز الضعيف بيتحول تلقائيًا لوضع الأداء', auto.mode === 'auto' && auto.light === true);
  await slowCtx.close();

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
