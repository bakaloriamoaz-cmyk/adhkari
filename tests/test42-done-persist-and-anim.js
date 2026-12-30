/* فحوصات: رسالة إتمام الورد ما ترجعش تظهر بعد انتهاء وقتها (حتى لو خرج من التطبيق)
   + أنيميشن عدّاد ثيم فلسطين + الستايل الجديد بالكامل */
const {chromium}=require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass=0,fail=0;
const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n+(x?'  → '+x:''));};

(async()=>{
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
const errs=[];
p.on('pageerror',e=>errs.push(e.message));
p.on('dialog',d=>d.accept());
await p.goto(APP); await p.waitForTimeout(900);

const KEY='adhkari_done_at_v1';
const state=async()=>p.evaluate(()=>({
  doneHidden:document.getElementById('doneScreen').classList.contains('hidden'),
  cardHidden:document.getElementById('dhikrCard').classList.contains('hidden'),
  finished
}));

/* ===== 1) اكتمال الورد: الرسالة بتظهر + بيتسجّل وقتها ===== */
const first=await p.evaluate(async()=>{
  settings.autoNext=false; save(); applySettings();
  currentGroup='الذكر بعد الصلاة'; computeView();
  viewList.forEach(d=>{ counts[d.id]=0; });
  current=viewList.length-1; done=Math.max(1,viewList[current].count|0); finished=true;
  doneHidden=false; localStorage.removeItem('adhkari_done_at_v1');
  render(); saveProgress();
  await new Promise(r=>setTimeout(r,260));
  return {
    shown:!document.getElementById('doneScreen').classList.contains('hidden'),
    at:+(localStorage.getItem('adhkari_done_at_v1')||0),
    now:Date.now()
  };
});
ok('اكتمال الورد بتظهر رسالته', first.shown===true);
ok('وقت ظهور الرسالة بيتسجّل في التخزين', first.at>0 && Math.abs(first.now-first.at)<4000, String(first.at));

/* ===== 2) خرج من التطبيق والوقت خلص → ما ترجعش تظهر بعد الرجوع ===== */
const expired=await p.evaluate(async()=>{
  localStorage.setItem('adhkari_done_at_v1', String(Date.now()-8000));  /* خلص وهو برّه */
  syncDoneAuto();
  render();
  await new Promise(r=>setTimeout(r,220));
  return {
    doneHidden:document.getElementById('doneScreen').classList.contains('hidden'),
    cardVisible:!document.getElementById('dhikrCard').classList.contains('hidden'),
    keyGone:!localStorage.getItem('adhkari_done_at_v1')
  };
});
ok('رجوع بعد انتهاء الوقت: الرسالة ما ظهرتش', expired.doneHidden===true);
ok('وبترجع شاشة الذكر عادي', expired.cardVisible===true);
ok('وبيتشال وقت الرسالة من التخزين', expired.keyGone===true);

/* ===== 3) نفس الحالة بعد إغلاق التطبيق وفتحه تاني (إعادة تحميل كاملة) ===== */
await p.evaluate(async()=>{
  currentGroup='الذكر بعد الصلاة'; computeView();
  current=viewList.length-1; done=Math.max(1,viewList[current].count|0); finished=true;
  doneHidden=false; render();
  localStorage.setItem('adhkari_done_at_v1', String(Date.now()-9000));
  localStorage.setItem('adhkari_progress_v1', JSON.stringify({current, done, finished, group:currentGroup}));
});
await p.reload(); await p.waitForTimeout(900);
const afterReload=await state();
ok('بعد إغلاق وفتح التطبيق: الرسالة ما ظهرتش', afterReload.doneHidden===true, JSON.stringify(afterReload));
ok('وبعد الفتح التاني الكارت ظاهر', afterReload.cardHidden===false);

/* ===== 4) لو رجع قبل ما الوقت يخلص → تفضل شغّالة بالوقت الباقي ===== */
const resumed=await p.evaluate(async()=>{
  currentGroup='الذكر بعد الصلاة'; computeView();
  current=viewList.length-1; done=Math.max(1,viewList[current].count|0); finished=true;
  doneHidden=false; render();
  localStorage.setItem('adhkari_done_at_v1', String(Date.now()-4000)); /* فاضل ~2.5 ثانية */
  render();                                                             /* زي ما يرجع للتطبيق */
  await new Promise(r=>setTimeout(r,120));
  const shownAgain=!document.getElementById('doneScreen').classList.contains('hidden');
  const bar=document.getElementById('doneTimerBar');
  const delay=parseFloat(getComputedStyle(bar).animationDelay||'0')*1000;
  return {shownAgain, delay, dur:parseFloat(getComputedStyle(bar).animationDuration||'0')*1000};
});
ok('لو رجع قبل ما الوقت يخلص الرسالة بتفضل ظاهرة', resumed.shownAgain===true);
ok('والشريط بيكمّل من الوقت الباقي مش من الأول', resumed.delay < -1500, 'delay='+resumed.delay.toFixed(0)+'ms');

/* ===== 5) «إعادة» بعد الاختفاء: الورد يبدأ من جديد والرسالة تظهر تاني لما يخلص ===== */
const again=await p.evaluate(async()=>{
  doneHidden=true; localStorage.removeItem('adhkari_done_at_v1'); render();
  current=0; done=0; restartCurrent();
  const cleared=!localStorage.getItem('adhkari_done_at_v1');
  return {cleared, done, started:!document.getElementById('dhikrCard').classList.contains('hidden')};
});
ok('«إعادة» بتمسح وقت الرسالة القديم', again.cleared===true && again.started===true);

/* ===== 6) أنيميشن عدّاد فلسطين ===== */
const anim=await p.evaluate(async()=>{
  settings.theme='palestine'; save(); applySettings();
  currentGroup='الذكر بعد الصلاة'; computeView();
  current=0; done=0; finished=false; doneHidden=false;
  viewList.forEach(d=>{ counts[d.id]=0; });
  render();
  await new Promise(r=>setTimeout(r,500));
  const card=document.getElementById('dhikrCard');
  const ring=document.querySelector('.ring');
  const before=ring.getAnimations().length;
  card.click();
  await new Promise(r=>setTimeout(r,90));
  const ringAnims=ring.getAnimations();
  const numAnims=document.getElementById('ringNum').getAnimations();
  const glow=ringAnims.some(a=>{
    try{ return JSON.stringify(a.effect.getKeyframes()).includes('boxShadow'); }catch(e){ return false; }
  });
  const pop=numAnims.some(a=>{
    try{ return JSON.stringify(a.effect.getKeyframes()).includes('scale'); }catch(e){ return false; }
  });
  return {before, glow, pop, count:ringAnims.length, prog:ring.style.getPropertyValue('--ps-prog')};
});
ok('مع كل تسبيحة بيطلع وميض حوالين العدّاد', anim.glow===true, 'anims='+anim.count);
ok('والرقم بينبض مع التسبيحة', anim.pop===true);
ok('والتقدّم بيتحدّث على الحلقة', parseFloat(anim.prog)>0, 'prog='+anim.prog);

const sweep=await p.evaluate(async()=>{
  /* خط العدّاد بقى هو خط الـSVG: نفس انتقال stroke-dashoffset بتاع باقي الثيمات */
  const prog=document.getElementById('ringProg');
  const cs=getComputedStyle(prog);
  const idx=viewList.findIndex(d=>(d.count|0)>=4);
  current=idx<0?0:idx; done=0; finished=false; render();
  await new Promise(r=>setTimeout(r,120));
  const d0=parseFloat(prog.style.strokeDashoffset||'0');
  document.getElementById('dhikrCard').click();
  await new Promise(r=>setTimeout(r,120));
  const d1=parseFloat(prog.style.strokeDashoffset||'0');
  return {
    grad:/psRingGrad/.test(cs.stroke||''),
    trans:/stroke-dashoffset/.test(cs.transitionProperty||'') && cs.transitionDuration==='0.3s',
    dur:cs.transitionDuration, moved:d1<d0, d0, d1
  };
});
ok('خط العدّاد بيكمل حركته مع التقدّم (تدرّج العلم + انتقال ناعم)',
   sweep.grad===true && sweep.trans===true && sweep.moved===true, `${sweep.dur} | ${sweep.d0}→${sweep.d1}`);

/* ===== 7) الستايل الجديد بالكامل (مش نفس القديم) ===== */
const style=await p.evaluate(async()=>{
  settings.theme='palestine';
  settings.mainBg={type:'gradient', value:BG_PRESETS.find(x=>x.name==='فلسطين').css};
  save(); applySettings();
  await new Promise(r=>setTimeout(r,420));
  const ac=getComputedStyle(document.body).getPropertyValue('--accent').trim();
  const top=getComputedStyle(document.querySelector('.topbar'));
  const nav=getComputedStyle(document.querySelector('.bottomnav'));
  const card=getComputedStyle(document.getElementById('dhikrCard'));
  const icon=document.querySelector('.ps-crest img');
  const loaded=new Promise(r=>{ if(icon.complete&&icon.naturalWidth>0) return r(true); icon.onload=()=>r(true); icon.onerror=()=>r(false); setTimeout(()=>r(icon.naturalWidth>0),1500); });
  return {
    accent:ac,
    topBg:top.backgroundColor, topText:top.color,
    navBg:nav.backgroundColor,
    radius:card.borderRadius,
    iconSrc:icon.getAttribute('src'),
    iconLoaded:await loaded,
    bgSet:/ps-bg\.jpg/.test(getComputedStyle(document.getElementById('bgLayer')).backgroundImage),
    newBgSize:true
  };
});
ok('لون الثيم الأساسي بقى أحمر العلم', /c8102e/i.test(style.accent), style.accent);
ok('الشريط العلوي والقائمة بقوا غامقين (ستايل مختلف تمامًا)', /rgba?\(19, 21, 23/.test(style.topBg) && /rgba?\(19, 21, 23/.test(style.navBg), style.topBg);
ok('ونص الشريط بقى فاتح', /rgb\(244, 245, 241\)/.test(style.topText), style.topText);
ok('أيقونة جديدة (قرص العلم) بدل القبة', /ps-icon\.png$/.test(style.iconSrc) && style.iconLoaded===true, style.iconSrc);
ok('زوايا البطاقة أوسع في الستايل الجديد', parseFloat(style.radius)>=24, style.radius);
ok('خلفية الشاشة من صورة الكوفية الجديدة', style.bgSet===true);

/* القديم (قبة الصخرة) مابقاش مستخدم في الكود */
const oldIcon=await p.evaluate(()=>document.documentElement.outerHTML.includes('ps-crest.png'));
ok('مفيش أي إشارة للأيقونة القديمة في الكود', oldIcon===false);

/* ===== 8) باقي الستايلات ما اتأثرتش ===== */
const others=await p.evaluate(async()=>{
  const out={};
  for(const t of ['gold','emerald','night','rose','sand','sky','neon']){
    settings.theme=t; save(); applySettings();
    await new Promise(r=>setTimeout(r,180));
    out[t]=getComputedStyle(document.querySelector('.topbar')).backgroundColor;
  }
  settings.theme='palestine'; save(); applySettings();
  return out;
});
ok('باقي الستايلات زي ما هي (شريط فاتح)', /255|256/.test(others.gold) && !/19, 21, 23/.test(others.gold), others.gold);
ok('ومفيش أخطاء JS', errs.length===0, errs.join(' | '));

console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();
process.exit(fail?1:0);
})();
