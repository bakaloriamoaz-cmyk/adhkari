/* فحوصات: شاشة الإتمام (إخفاء تلقائي + تصميم جديد) + زر إعادة الكل + سرعة الانتقال + ثيم فلسطين + التلميحات */
const {chromium}=require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass=0,fail=0;
const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n+(x?'  → '+x:''));};

(async()=>{
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
const errs=[], dialogs=[];
p.on('pageerror',e=>errs.push(e.message));
p.on('dialog',d=>{ dialogs.push(d.message()); d.accept(); });
await p.goto(APP);await p.waitForTimeout(900);

/* ===== 1) شاشة الإتمام: الشكل ===== */
const shape=await p.evaluate(async()=>{
  finished=true; doneHidden=false; render();
  await new Promise(r=>setTimeout(r,700));
  const ds=document.getElementById('doneScreen');
  const card=ds.querySelector('.done-card');
  return {
    visible:!ds.classList.contains('hidden'),
    readerHidden:document.getElementById('readerMain').classList.contains('hidden'),
    hasEmoji:/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(ds.textContent),
    badge:!!ds.querySelector('.done-badge svg .done-tick'),
    meta:[...ds.querySelectorAll('.done-meta span')].map(s=>s.textContent.trim()),
    timer:!!ds.querySelector('.done-timer i'),
    btn:ds.querySelector('#againBtn').textContent.trim(),
    cardTop:Math.round(card.getBoundingClientRect().top),
    cardBottom:Math.round(card.getBoundingClientRect().bottom)
  };
});
ok('شاشة الإتمام بتظهر وبتحل محل بطاقة الذكر', shape.visible && shape.readerHidden===true, JSON.stringify({v:shape.visible,r:shape.readerHidden}));
ok('مفيش إيموجي في شاشة الإتمام', shape.hasEmoji===false);
ok('فيها علامة صح مرسومة SVG', shape.badge===true);
ok('فيها شرائح معلومات (عدد الأذكار والتسبيحات)', shape.meta.length>=2 && /ذكر/.test(shape.meta.join(' ')), shape.meta.join(' | '));
ok('فيها شريط وقت الاختفاء + زر إعادة', shape.timer===true && /إعادة/.test(shape.btn));
ok('الكارت متوسّط في الشاشة', Math.abs((shape.cardTop+shape.cardBottom)/2 - 844/2) < 120, `${shape.cardTop}→${shape.cardBottom}`);

/* ===== 2) بتختفي لوحدها ===== */
const gone=await p.evaluate(async()=>{
  const t0=Date.now();
  while(Date.now()-t0 < 9000){
    if(document.getElementById('doneScreen').classList.contains('hidden')) return {ms:Date.now()-t0, hint:document.getElementById('tapHint').textContent, reader:!document.getElementById('readerMain').classList.contains('hidden')};
    await new Promise(r=>setTimeout(r,120));
  }
  return {ms:-1};
});
ok('شاشة الإتمام بتختفي لوحدها (من غير ما تدوس حاجة)', gone.ms>0 && gone.ms<8000, gone.ms+'ms');
ok('بعد الاختفاء بترجع لشاشة الذكر', gone.reader===true);
ok('بعد الاختفاء يظهر تلميح إعادة الورد', /إعادة الورد/.test(gone.hint||''), gone.hint);

/* الدوس على البطاقة بعد الاختفاء = إعادة الورد */
const tapRestart=await p.evaluate(async()=>{
  const before=adhkar.reduce((a,d)=>a+(counts[d.id]|0),0);
  document.getElementById('dhikrCard').click();
  await new Promise(r=>setTimeout(r,300));
  const after=adhkar.reduce((a,d)=>a+(counts[d.id]|0),0);
  return {before, after, cur:current, finished, hidden:doneHidden};
});
ok('الدوس على البطاقة بعد الاختفاء بيعيد الورد', tapRestart.after===0 && tapRestart.cur===0 && tapRestart.finished===false, JSON.stringify(tapRestart));

/* ===== 3) زر إعادة كل الأذكار: من غير تأكيد + شكل نظيف ===== */
dialogs.length=0;
const resetBtn=await p.evaluate(async()=>{
  /* نلوّث العدادات الأول */
  currentGroup=null; computeView(); current=0; done=0; finished=false; doneHidden=false;
  viewList.forEach((d,i)=>{ counts[d.id]=3; }); render();
  const svg=document.querySelector('#resetBtn svg');
  document.getElementById('resetBtn').click();
  await new Promise(r=>setTimeout(r,320));
  const sum=viewList.reduce((a,d)=>a+(counts[d.id]|0),0);
  const snack=document.getElementById('snack');
  return {sum, paths:svg.querySelectorAll('path').length, hasStrayLine:!!svg.querySelector('[opacity=".45"]'),
          snackText:snack?snack.textContent:'', snackShown:snack?snack.classList.contains('show'):false};
});
ok('زر إعادة الكل بيصفّر كل حاجة من غير رسالة تأكيد', resetBtn.sum===0 && dialogs.length===0, `sum=${resetBtn.sum} dialogs=${dialogs.length}`);
ok('أيقونة الزر نضيفة (مفيش خط زايد تحت الدايره)', resetBtn.paths===2 && resetBtn.hasStrayLine===false, `paths=${resetBtn.paths}`);
ok('بيطلع رسالة تأكيد صغيرة بعد الإعادة', resetBtn.snackShown===true && /إعادة/.test(resetBtn.snackText), resetBtn.snackText);

/* ===== 4) سرعة الانتقال للذكر التالي ===== */
const speed=await p.evaluate(async()=>{
  currentGroup=null; computeView(); current=0; done=0; finished=false; doneHidden=false;
  render();
  await new Promise(r=>setTimeout(r,260));
  const d=viewList[0], target=Math.max(1,d.count|0);
  counts[d.id]=target-1; done=target-1; render();
  await new Promise(r=>setTimeout(r,260));
  const t0=performance.now();
  document.getElementById('dhikrCard').click();
  while(current===0 && performance.now()-t0 < 3000){ await new Promise(r=>setTimeout(r,16)); }
  return {ms:Math.round(performance.now()-t0), cur:current};
});
ok('الانتقال للذكر التالي بقى أسرع', speed.cur===1 && speed.ms>200 && speed.ms<950, speed.ms+'ms');

/* ===== 5) رسالة «جارٍ الانتقال» ما تفضلش عالقة ===== */
const stale=await p.evaluate(async()=>{
  /* نرجع للذكر اللي خلص */
  document.getElementById('prevBtn').click();
  await new Promise(r=>setTimeout(r,320));
  const hint=document.getElementById('tapHint').textContent;
  const cardHint=getComputedStyle(document.getElementById('tapHint')).display;
  return {hint, cardHint, cur:current};
});
ok('رجوع للذكر المكتمل ما بيعرضش «جارٍ الانتقال»', !/جارٍ الانتقال/.test(stale.hint), stale.hint);
ok('بدلها رسالة واضحة عن الذكر المكتمل', /اكتمل الذكر/.test(stale.hint), stale.hint);

/* ===== 6) التلميحات من غير ✦ ===== */
const hintClean=await p.evaluate(()=>{
  const el=document.getElementById('tapHint');
  const html=document.getElementById('dhikrCard').innerHTML;
  return {hasSpark:html.includes('✦'), txt:el.textContent};
});
ok('علامة ✦ اتشالت من تلميح التسبيح', hintClean.hasSpark===false, hintClean.txt);

/* ===== 7) ثيم فلسطين (صور حقيقية) ===== */
const ps=await p.evaluate(async()=>{
  settings.theme='palestine';
  settings.mainBg={type:'gradient', value:BG_PRESETS.find(x=>x.name==='فلسطين').css};
  save(); applySettings();
  await new Promise(r=>setTimeout(r,500));
  const stripe=getComputedStyle(document.body,'::after');
  const card=getComputedStyle(document.getElementById('dhikrCard'));
  const bg=getComputedStyle(document.getElementById('bgLayer'));
  return {
    theme:document.body.dataset.theme,
    bgImage:bg.backgroundImage,
    cardImage:card.backgroundImage,
    stripeH:stripe.height, stripeBg:/gradient/.test(stripe.backgroundImage||''),
    noLineArt:!document.querySelector('.ps-art, .ps-flag')
  };
});
ok('ثيم فلسطين بيتفعّل', ps.theme==='palestine');
ok('خلفية الواجهة صورة حقيقية (jpg)', /ps-bg\.jpg/.test(ps.bgImage), ps.bgImage.slice(0,50));
ok('البطاقة خامتها صورة حقيقية (jpg)', /ps-card\.jpg/.test(ps.cardImage), ps.cardImage.slice(0,50));
ok('مفيش رسومات أكواد جوه البطاقة', ps.noLineArt===true);
/* شريط الألوان اللي كان فوق الشاشة اتشال بطلب المستخدم (1.10.0) */
ok('مفيش شريط ألوان فوق الشاشة', ps.stripeBg===false || ps.stripeH==='auto', `${ps.stripeH}|${ps.stripeBg}`);

ok('مفيش أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
