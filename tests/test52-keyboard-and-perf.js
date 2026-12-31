/* فحوصات: اختصارات الكيبورد + وضع الأداء (perf-light) */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 900, height: 900 }, reducedMotion: 'no-preference' });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept());
  await p.goto(APP);
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  const st = () => p.evaluate(() => window.__st.get());

  /* ================= ١) مسافة / Enter = تسبيح ================= */
  const s0 = await p.evaluate(() => ({d: window.__st.arm(6), t: window.__st.get().target}));
  await p.keyboard.press(' ');
  await p.waitForTimeout(200);
  const s1 = await st();
  console.log(`KEY: space ${s0.d} → ${s1.done} (هدف ${s0.t})`);
  ok('مسافة بتزوّد العدّاد', s1.done === s0.d + 1 && !s1.finished, `${s0.d} → ${s1.done}`);

  await p.evaluate(() => window.__st.arm(6));
  const beforeEnter = (await st()).done;
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  const afterEnter = (await st()).done;
  console.log(`KEY: enter ${beforeEnter} → ${afterEnter}`);
  ok('Enter بيعمل تسبيح كمان', afterEnter === beforeEnter + 1, `${beforeEnter} → ${afterEnter}`);

  /* ================= ٢) الأسهم = التالي/السابق ================= */
  if ((await st()).total > 1) {
    await p.evaluate(() => window.__st.go(0));
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(250);
    const right = (await st()).current;
    await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(250);
    const left = (await st()).current;
    await p.keyboard.press('ArrowDown');
    await p.waitForTimeout(250);
    const down = (await st()).current;
    await p.evaluate(() => window.__st.go(0));
    await p.keyboard.press('ArrowUp');
    await p.waitForTimeout(250);
    const up = (await st()).current;
    console.log(`KEY: 0 --→ ${right} --← ${left} --↓ ${down} --↑(من ٠) ${up}`);
    ok('السهم يمين بينقل للذكر التالي', right === 1, `0 → ${right}`);
    ok('السهم شمال بيرجع للذكر السابق', left === 0, `${right} → ${left}`);
    ok('السهم تحت بينقل للذكر التالي كمان', down === 1, `${left} → ${down}`);
    ok('السهم فوق بيرجع (من الأول ما بينزلش تحت الصفر)', up === 0, `0 → ${up}`);
  }

  /* ================= ٣) + و - لحجم الخط ================= */
  const f0 = (await st()).fontScale;
  await p.keyboard.press('+');
  await p.waitForTimeout(160);
  const f1 = (await st()).fontScale;
  await p.keyboard.press('-');
  await p.waitForTimeout(160);
  const f2 = (await st()).fontScale;
  console.log(`KEY: fontScale ${f0} → ${f1} → ${f2}`);
  ok('زرار + بيكبّر الخط', f1 > f0, `${f0} → ${f1}`);
  ok('زرار - بيصغّر الخط', f2 < f1, `${f1} → ${f2}`);

  /* ================= ٤) الحقول ما بتتأثرش بالاختصارات ================= */
  const typed = await p.evaluate(async () => {
    const d0 = window.__st.arm(6);
    const inp = document.createElement('input');
    inp.id = 'stTmpInput';
    document.body.appendChild(inp);
    inp.focus();
    inp.dispatchEvent(new KeyboardEvent('keydown', {key: ' ', bubbles: true}));
    inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    await new Promise(r => setTimeout(r, 150));
    const d1 = window.__st.get().done;
    inp.remove();
    return {d0, d1};
  });
  ok('الكتابة في حقل إدخال ما بتزوّدش العدّاد', typed.d1 === typed.d0, `${typed.d0} → ${typed.d1}`);

  /* ================= ٥) وضع الأداء ================= */
  const light = await p.evaluate(async () => {
    settings.theme = 'palestine'; settings.led = true;
    window.__st.setPerf('light');
    await new Promise(r => setTimeout(r, 250));
    const led = document.querySelector('.led-ring i');
    return {
      cls: document.body.classList.contains('perf-light'),
      ledAnim: led ? getComputedStyle(led).animationName : 'none',
      shadow: getComputedStyle(document.getElementById('dhikrCard')).boxShadow,
      blur: getComputedStyle(document.querySelector('.topbar') || document.body).backdropFilter
    };
  });
  console.log(`PERF: light class=${light.cls} ledAnim=${light.ledAnim} shadow=${light.shadow.slice(0, 20)} blur=${light.blur}`);
  ok('«أخف» بتضيف كلاس perf-light', light.cls === true);
  ok('«أخف» بتوقف حركة الليد', light.ledAnim === 'none', light.ledAnim);
  ok('«أخف» بتشيل ظلال البطاقة', light.shadow === 'none', light.shadow.slice(0, 30));

  const high = await p.evaluate(async () => {
    window.__st.setPerf('high');
    await new Promise(r => setTimeout(r, 250));
    const led = document.querySelector('.led-ring i');
    return {
      cls: document.body.classList.contains('perf-light'),
      ledAnim: led ? getComputedStyle(led).animationName : 'none',
      shadow: getComputedStyle(document.getElementById('dhikrCard')).boxShadow
    };
  });
  console.log(`PERF: high class=${high.cls} ledAnim=${high.ledAnim} shadow=${high.shadow.slice(0, 20)}`);
  ok('«كامل» بترجّع الحركات', high.cls === false && high.ledAnim !== 'none', `cls=${high.cls} anim=${high.ledAnim}`);
  ok('«كامل» بترجّع ظل البطاقة', high.shadow !== 'none', high.shadow.slice(0, 30));

  /* ================= ٦) الكشف التلقائي على جهاز ضعيف ================= */
  const slowCtx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await slowCtx.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', {get: () => 1});
    Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => 2});
  });
  const sp = await slowCtx.newPage();
  await sp.goto(APP);
  await sp.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  const auto = await sp.evaluate(() => ({mode: window.__st.get().perfMode, light: window.__st.get().light}));
  console.log(`PERF: auto mode=${auto.mode} light=${auto.light}`);
  ok('الجهاز الضعيف بيتحول تلقائيًا لوضع الأداء', auto.mode === 'auto' && auto.light === true, `${auto.mode}/${auto.light}`);

  /* على نفس السياق: «كامل» بالاختيار اليدوي لازم يحترم اختيار المستخدم */
  const forced = await sp.evaluate(async () => {
    window.__st.setPerf('high');
    await new Promise(r => setTimeout(r, 150));
    return window.__st.get().light;
  });
  ok('اختيار «كامل» بيلغي التلقائي', forced === false, `light=${forced}`);
  await slowCtx.close();

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
