/* فحص توحيد شكل كل السور: عنوان لكل سورة + البسملة سطر لوحدها + كل آية في سطر،
   جوّه نفس البطاقة — وكمان الترقية من النص القديم المكوّم. */
const {chromium} = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + x : '')); };

const BASMALA = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';

const probe = (p, needle) => p.evaluate((q) => {
  const idx = window.__st.find(q);
  if (idx < 0) return {found: false};
  const el = document.getElementById('dhikrText');
  const parts = [...el.querySelectorAll('.dhikr-part')];
  const bodies = parts.map(x => x.querySelector('.dhikr-part-body')).filter(Boolean);
  const flowOf = (b) => b.querySelector('.ayah-flow');
  const firstBody = bodies[0];
  return {
    found: true,
    structured: el.classList.contains('structured'),
    inCard: document.getElementById('dhikrCard').contains(el),
    titles: parts.map(x => (x.querySelector('.dhikr-part-title') || {}).textContent || ''),
    basmala: firstBody ? !!firstBody.querySelector('.ayah-basmala') : false,
    flowCount: bodies.filter(b => flowOf(b)).length,
    ayahs: bodies.map(b => { const f = flowOf(b); return f ? f.textContent.split('۝').length : 0; }),
    seps: el.querySelectorAll('.ayah-sep').length
  };
}, needle);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('dialog', d => d.accept());
  await p.goto(APP);
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.reload();
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  await p.waitForTimeout(300);

  /* ================= ١) كل سورة بنفس النظام ================= */
  const cases = [
    {needle: 'سُورَةُ الْإِخْلَاصِ', title: 'سُورَةُ الْإِخْلَاصِ', basmala: true, minAyah: 4},
    {needle: 'سُورَةُ الْفَلَقِ', title: 'سُورَةُ الْفَلَقِ', basmala: true, minAyah: 5},
    {needle: 'سُورَةُ النَّاسِ', title: 'سُورَةُ النَّاسِ', basmala: true, minAyah: 6},
    {needle: 'سُورَةُ الزَّلْزَلَةِ', title: 'سُورَةُ الزَّلْزَلَةِ', basmala: true, minAyah: 8},
    {needle: 'سُورَةُ الْكَافِرُونَ', title: 'سُورَةُ الْكَافِرُونَ', basmala: true, minAyah: 6},
    {needle: 'آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ', title: 'آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ', basmala: false, minAyah: 2}
  ];
  for (const c of cases) {
    const r = await probe(p, c.needle);
    if (!r.found) { ok('لقينا ' + c.title, false); continue; }
    const titleOk = r.titles.some(t => t.indexOf(c.title) !== -1);
    const basmalaOk = !c.basmala || r.basmala === true;
    const joined = r.flowCount >= 1 && r.ayahs.some(n => n >= c.minAyah);
    /* العلامة بين كل آية وآية: عدد العلامات = إجمالي الآيات − عدد الفقرات */
    const sepOk = r.seps === r.ayahs.reduce((a, b) => a + b, 0) - r.ayahs.filter(n => n > 0).length;
    ok(`${c.title}: عنوان + بسملة${c.basmala ? '' : ' (بدون)'} + ${c.minAyah}+ آية متصلة بعلامة «۝» بينها`,
      r.structured && r.inCard && titleOk && basmalaOk && joined && sepOk,
      `title=${titleOk} basmala=${r.basmala} ayahs=${r.ayahs.join(',')} seps=${r.seps}`);
  }

  /* ================= ٢) آية الكرسي بنفس الشكل (بدون بسملة) ================= */
  const kursi = await probe(p, 'آيَةُ الْكُرْسِيِّ');
  ok('آية الكرسي: عنوان + نصها (بدون بسملة وبدون علامات فصل)',
    kursi.found && kursi.structured && kursi.titles.some(t => t.indexOf('الْكُرْسِيِّ') !== -1)
      && kursi.basmala === false && kursi.ayahs.join(',') === '1' && kursi.seps === 0,
    `titles=${(kursi.titles || []).join('|')} ayahs=${kursi.ayahs.join(',')} seps=${kursi.seps}`);

  /* ================= ٣) مفيش نص قديم مكوّم فاضل ================= */
  const legacy = await p.evaluate(() => adhkar.filter(d => typeof d.text === 'string' && d.text.indexOf('۝') !== -1).map(d => d.text.slice(0, 30)));
  ok('مفيش أي ذكر فاضل بنص مكوّم بـ«۝»', legacy.length === 0, legacy.join(' | '));

  /* ================= ٤) العدّادات ما اتغيّرتش ================= */
  const counts = await p.evaluate(() => {
    const get = (cat, q) => { const d = adhkar.find(x => x.cat === cat && new RegExp(q).test(x.text)); return d ? d.count : -1; };
    return {
      morning: get('أذكار الصباح', 'الْمُعَوِّذَاتُ'),
      sleep: get('أذكار النوم', 'الْمُعَوِّذَاتُ'),
      prayer: get('الذكر بعد الصلاة', 'الْمُعَوِّذَاتُ'),
      zalzala: get('أذكار النوم', 'الزَّلْزَلَةِ')
    };
  });
  console.log('COUNTS: ' + JSON.stringify(counts));
  ok('عدّاد المعوذات زي ما هو (٣)', counts.morning === 3 && counts.sleep === 3 && counts.prayer === 1, JSON.stringify(counts));
  ok('عدّاد الزلزلة زي ما هو (٢)', counts.zalzala === 2, String(counts.zalzala));

  /* ================= ٥) الترقية: نص قديم بيتحوّل عند الإقلاع ================= */
  const upgraded = await p.evaluate(() => {
    const old = "سُورَةُ الزَّلْزَلَةِ: بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ إِذَا زُلْزِلَتِ الْأَرْضُ زِلْزَالَهَا ۝ وَأَخْرَجَتِ الْأَرْضُ أَثْقَالَهَا";
    adhkar.push({id: 'zold_test', text: old, count: 2, cat: 'أذكار عامة'});
    save();
    localStorage.removeItem('adhkari_seed_v8');
    return true;
  });
  await p.reload();
  await p.waitForFunction(() => !!(window.__st && window.__st.get().total > 0), null, {polling: 100, timeout: 8000});
  const migrated = await p.evaluate(() => {
    const d = adhkar.find(x => x.id === 'zold_test');
    return d ? {text: d.text, markers: (d.text.match(/۞/g) || []).length, lines: d.text.split('\n').length} : null;
  });
  console.log('MIGRATE: ' + JSON.stringify(migrated && {markers: migrated.markers, lines: migrated.lines}));
  ok('النص القديم بيتحوّل تلقائيًا للشكل المنظّم',
    !!migrated && migrated.markers === 1 && migrated.lines === 4 && migrated.text.indexOf(BASMALA) !== -1,
    migrated ? `markers=${migrated.markers} lines=${migrated.lines}` : 'مش موجود');
  const idem = await p.evaluate(() => {
    const d = adhkar.find(x => typeof x.text === 'string' && x.text.indexOf('۞') !== -1);
    return !!d && structureSurahText(d.text) === d.text;
  });
  ok('الدالة ما بتلمسش النص المنظّم (idempotent)', idem === true, 'upgraded=' + upgraded);

  await b.close();
  console.log(`\nنتيجة: ${pass} ناجح · ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL استثناء:', e && e.message); process.exit(1); });
