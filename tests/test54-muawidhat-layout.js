/* فحص عرض «المعوذات» المنظّم: كل سورة بلوك لوحدها بعنوانها وكل آية في سطر،
   كله جوّه نفس البطاقة (مش سطر واحد طويل)، والعدد لسه شغال. */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

const layout = (p) => p.evaluate(() => {
  const card = document.getElementById('dhikrCard');
  const el = document.getElementById('dhikrText');
  const parts = [...el.querySelectorAll('.dhikr-part')];
  const withBody = parts.filter(x => x.querySelector('.dhikr-part-body'));
  const firstTitle = el.querySelector('.dhikr-part-title');
  const firstBodyLine = el.querySelector('.dhikr-part-body .ayah-line');
  const second = parts[1];
  return {
    structured: el.classList.contains('structured'),
    cardHasText: card ? card.contains(el) : false,
    parts: parts.length,
    bodies: withBody.length,
    titles: parts.map(x => (x.querySelector('.dhikr-part-title') || {}).textContent || ''),
    lines: withBody.map(x => x.querySelectorAll('.ayah-line').length),
    ayahTotal: el.querySelectorAll('.ayah-line').length,
    titleWeight: firstTitle ? getComputedStyle(firstTitle).fontWeight : '',
    titleColor: firstTitle ? getComputedStyle(firstTitle).color : '',
    bodyColor: firstBodyLine ? getComputedStyle(firstBodyLine).color : '',
    separator: second ? getComputedStyle(second).borderTopStyle : 'none',
    textLen: (el.textContent || '').length,
    rawHasMarkers: (el.dataset.raw || '').indexOf('۞') !== -1
  };
});

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept());
  await p.goto(APP);
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  await p.waitForTimeout(400);
  /* نبدأ من تخزين نضيف عشان نتأكد من البيانات الافتراضية الجديدة */
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.reload();
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});

  /* ================= ١) نروح لذكر المعوذات ================= */
  const idx = await p.evaluate(() => window.__st.find('سُورَةُ الْفَلَقِ'));
  await p.waitForTimeout(300);
  console.log('FIND: index=' + idx);
  ok('ذكر المعوذات موجود في القائمة', idx >= 0, String(idx));

  const L = await layout(p);
  console.log('LAYOUT: ' + JSON.stringify({parts: L.parts, lines: L.lines, ayah: L.ayahTotal, sep: L.separator}));
  ok('النص منظّم (كلاس structured)', L.structured === true);
  ok('العرض جوّه نفس البطاقة', L.cardHasText === true);
  ok('٣ سور كل واحدة بلوك لوحدها', L.bodies === 3, `بلوكات بنص=${L.bodies} إجمالي=${L.parts}`);
  ok('عنوان «المعوذات» فوق السور', L.titles.some(x => x.indexOf('الْمُعَوِّذَاتُ') !== -1), L.titles.join(' | '));
  ok('عنوان كل سورة مكتوب', L.titles.filter(x => x.indexOf('سُورَةُ') === 0).length === 3, L.titles.join(' | '));
  ok('كل سورة فيها ٤ آيات على الأقل (آية في كل سطر)', L.lines.every(n => n >= 4), L.lines.join(','));
  ok('إجمالي سطور الآيات ٢٠ (مش سطر واحد مكوّم)', L.ayahTotal >= 18, String(L.ayahTotal));
  ok('عنوان السورة مميّز بصريًا (وزن الخط)', +L.titleWeight >= 800, L.titleWeight);
  ok('عنوان السورة بلون مختلف عن النص', L.titleColor !== L.bodyColor, `${L.titleColor} ≠ ${L.bodyColor}`);
  ok('فاصل بين السور', L.separator !== 'none', L.separator);

  /* ================= ٢) العدّاد لسه شغال ================= */
  const before = await p.evaluate(() => { window.__st.arm(6); return window.__st.get().done; });
  await p.keyboard.press(' ');
  await p.waitForTimeout(200);
  const after = (await p.evaluate(() => window.__st.get())).done;
  ok('الدوس على البطاقة/مسافة لسه بيزوّد العدّاد', after === before + 1, `${before} → ${after}`);

  /* ================= ٣) القائمة المختصرة من غير علامات الأجزاء ================= */
  const listTxt = await p.evaluate(() => {
    const items = [...document.querySelectorAll('#listWrap .dhikr-item .txt')].map(x => x.textContent);
    return {withMarker: items.filter(t => t.indexOf('۞') !== -1).length, sample: (items[0] || '').slice(0, 40)};
  });
  ok('قائمة الأذكار من غير علامات «۞»', listTxt.withMarker === 0, `عدد=${listTxt.withMarker}`);

  /* ================= ٤) بعد إعادة التشغيل لسه منظّم ================= */
  await p.reload();
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  await p.evaluate(() => window.__st.find('سُورَةُ الْفَلَقِ'));
  await p.waitForTimeout(300);
  const L2 = await layout(p);
  ok('العرض المنظّم فضل بعد إعادة التشغيل', L2.structured === true && L2.bodies === 3, `parts=${L2.parts} bodies=${L2.bodies}`);

  /* ================= ٥) الترقية: النص القديم المكوّم بيتحوّل للمنظّم ================= */
  const OLD = 'الْمُعَوِّذَاتُ: سُورَةُ الْإِخْلَاصِ: قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ — سُورَةُ الْفَلَقِ: قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ — سُورَةُ النَّاسِ: قُلُوذُ بِرَبِّ النَّاسِ';
  const seeded = await p.evaluate((oldText) => {
    adhkar.push({id: 'mv_old_test', text: oldText, count: 1, cat: 'أذكار عامة'});
    save();
    localStorage.removeItem('adhkari_seed_v7');
    return true;
  }, OLD);
  ok('قدرنا نجهّز ذكر بالنص القديم', seeded === true);
  await p.reload();
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  const migrated = await p.evaluate(() => {
    const d = adhkar.find(x => x.id === 'mv_old_test');
    return d ? {markers: (d.text.match(/۞/g) || []).length, lines: d.text.split('\n').length} : null;
  });
  console.log('MIGRATE: ' + JSON.stringify(migrated));
  ok('النص القديم اتحدّث للنسخة المنظّمة أوتوماتيك', !!migrated && migrated.markers === 4 && migrated.lines >= 20,
    migrated ? `علامات=${migrated.markers} سطور=${migrated.lines}` : 'مش موجود');

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
