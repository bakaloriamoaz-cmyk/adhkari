/* اختبار 41: آخر آيتين من البقرة أول أذكار النوم + البسملة قبل كل سورة */
const { chromium } = require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass = 0, fail = 0;
const ok = (n, c, extra = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (extra ? '  → ' + extra : '')); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 412, height: 860 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.goto(APP);
  await p.waitForTimeout(900);

  /* ===== 1) مستخدم جديد ===== */
  const fresh = await p.evaluate(() => {
    const sleep = adhkar.filter(d => d.cat === 'أذكار النوم');
    const surahItems = adhkar.filter(d => /سُورَةُ/.test(d.text));
    const missing = surahItems.filter(d => !/سُورَةُ [^:\n]{2,45}:?\s*بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ/.test(d.text)).length;
    const basmalaInKursi = adhkar.some(d => /آيَةُ الْكُرْسِيِّ/.test(d.text) && /بِسْمِ اللَّهِ/.test(d.text));
    const baq = adhkar.find(d => /آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ/.test(d.text) && d.cat === 'أذكار النوم');
    return {
      first: sleep[0] ? sleep[0].text.slice(0, 40) : '',
      firstIsBaqarah: !!(sleep[0] && /آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ/.test(sleep[0].text)),
      hasAman: !!(sleep[0] && /آمَنَ الرَّسُولُ/.test(sleep[0].text) && /لَا يُكَلِّفُ اللَّهُ نَفْساً/.test(sleep[0].text)),
      noBasmalaInBaqarah: baq ? !/بِسْمِ اللَّهِ/.test(baq.text) : false,
      surahCount: surahItems.length, missing, basmalaInKursi: !!basmalaInKursi,
      total: adhkar.length, sleepCount: sleep.length
    };
  });
  ok('أول ذكر في أذكار النوم = آخر آيتين من البقرة', fresh.firstIsBaqarah === true, fresh.first);
  ok('فيه الآيتين كاملين (آمن الرسول + لا يكلف الله)', fresh.hasAman === true);
  ok('مفيش بسملة قبل آخر آيتين من البقرة', fresh.noBasmalaInBaqarah === true);
  ok('البسملة موجودة قبل كل سورة', fresh.missing === 0, fresh.surahCount + ' موضع / ناقص ' + fresh.missing);
  ok('مفيش بسملة قبل آية الكرسي', fresh.basmalaInKursi === false);
  ok('عدد أذكار النوم بقى 25', fresh.sleepCount === 25, String(fresh.sleepCount));

  /* ===== 2) مستخدم قديم (عنده بيانات محفوظة بدون التحديث) ===== */
  const ctx2 = await b.newContext({ viewport: { width: 412, height: 860 } });
  const p2 = await ctx2.newPage();
  const errs2 = [];
  p2.on('pageerror', e => errs2.push('pageerror: ' + e.message));
  await p2.goto(APP);
  await p2.waitForTimeout(800);
  // نبني حالة «قديمة»: نشيل ذكر البقرة ونشيل البسملة ونمسح وسم السيد
  const legacy = await p2.evaluate(() => {
    adhkar = adhkar.filter(d => !/آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ/.test(d.text) || d.cat !== 'أذكار النوم');
    adhkar.forEach(d => { if (typeof d.text === 'string') d.text = d.text.replace(/بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ /g, ''); });
    save();
    localStorage.removeItem('adhkari_seed_v6');
    return { sleepFirst: adhkar.filter(d => d.cat === 'أذكار النوم')[0].text.slice(0, 25), total: adhkar.length };
  });
  await p2.reload();
  await p2.waitForTimeout(900);
  const after = await p2.evaluate(() => {
    const sleep = adhkar.filter(d => d.cat === 'أذكار النوم');
    const surahItems = adhkar.filter(d => /سُورَةُ/.test(d.text));
    return {
      firstIsBaqarah: !!(sleep[0] && /آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ/.test(sleep[0].text)),
      missing: surahItems.filter(d => !/سُورَةُ [^:\n]{2,45}:?\s*بِسْمِ اللَّهِ/.test(d.text)).length,
      dupes: sleep.filter(d => /آخِرُ آيَتَيْنِ مِنْ سُورَةِ الْبَقَرَةِ/.test(d.text)).length
    };
  });
  ok('المستخدم القديم: الذكر اتضاف أول القائمة', after.firstIsBaqarah === true, legacy.sleepFirst);
  ok('المستخدم القديم: البسملة اتضافت لكل السور', after.missing === 0);
  ok('المستخدم القديم: مفيش تكرار للذكر', after.dupes === 1, String(after.dupes));

  ok('مفيش أخطاء JS', errs.length === 0 && errs2.length === 0, errs.concat(errs2).slice(0, 2).join(' | '));
  console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
