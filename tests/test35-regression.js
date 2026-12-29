/* فحوصات الرجوع (regression) لتطبيق أذكاري — لازم تعدّي كلها قبل بناء الـ APK */
const {chromium}=require('playwright');
const URL = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass=0,fail=0;
const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n+(x?'  → '+x:''));};

(async()=>{
const b=await chromium.launch();

/* 1) تحميل التطبيق بدون أخطاء */
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
const errs=[];
p.on('pageerror',e=>errs.push(e.message));
p.on('console',m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
p.on('dialog',d=>d.accept());
await p.goto(URL);await p.waitForTimeout(900);
ok('التطبيق بيفتح بدون أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));

/* 2) العناصر الأساسية موجودة */
const base=await p.evaluate(()=>({
  card:!!document.getElementById('dhikrCard'),
  ring:!!document.querySelector('.ring'),
  nav:document.querySelectorAll('.nav-btn').length,
  chips:document.querySelectorAll('.group-chip').length,
  total:adhkar.length, groups:groups.length, themes:THEMES?THEMES.length:null
}));
ok('البطاقة والحلقة والناف بار موجودين', base.card&&base.ring&&base.nav>=3, JSON.stringify(base));
ok('97 ذكر و8 مجموعات افتراضية و8 ثيمات', base.total===97&&base.groups===8&&base.themes===8, `${base.total}/${base.groups}/${base.themes}`);

/* 3) كل الشاشات بتفتح */
const screens=await p.evaluate(async()=>{
  const out={};
  for(const v of ['List','Settings','Reader']){
    document.querySelector('.nav-btn[data-view="'+v+'"]').click();
    await new Promise(r=>setTimeout(r,120));
    out[v]=document.getElementById('view'+v).classList.contains('hidden')===false;
  }
  return out;
});
ok('التنقل بين الشاشات شغال', screens.List&&screens.Settings&&screens.Reader, JSON.stringify(screens));

/* 4) كل الثيمات (8) بتتطبق */
const themes=await p.evaluate(async()=>{
  const names=THEMES.map(t=>t.id||t.name||t);
  const seen=[];
  for(const t of names){
    const chip=document.querySelector('[data-theme-set="'+t+'"], [data-theme="'+t+'"]');
    settings.theme=t;save();applySettings();
    await new Promise(r=>setTimeout(r,30));
    seen.push(document.body.dataset.theme);
  }
  return {names,seen};
});
ok('الثيمات الثمانية بتتطبق', themes.seen.join(',')===themes.names.join(','), themes.seen.join(','));

/* 5) مفيش تمرير أفقي في 7 مقاسات */
const vps=[[360,640],[390,844],[412,915],[375,667],[768,1024],[1280,800],[844,390]];
const over=[];
for(const [w,h] of vps){
  const c=await b.newContext({viewport:{width:w,height:h}});const q=await c.newPage();
  q.on('pageerror',e=>errs.push(w+'x'+h+': '+e.message));
  await q.goto(URL);await q.waitForTimeout(500);
  const r=await q.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));
  if(r.sw>r.cw+1) over.push(w+'x'+h+':'+r.sw+'>'+r.cw);
  await c.close();
}
ok('مفيش تمرير أفقي في أي مقاس', over.length===0, over.join(' | '));
ok('مفيش أخطاء أثناء التنقل بين المقاسات', errs.length===0, errs.slice(0,2).join(' | '));

/* 6) الزر العائم: لازم ضغطة مطوّلة قبل السحب */
const fl=await p.evaluate(async()=>{
  document.querySelector('.nav-btn[data-view="Reader"]').click();
  floatState.visible=true;floatState.x=200;floatState.y=420;saveFloat();
  document.getElementById('floatTasbih').classList.remove('hidden');placeFloat(200,420);
  await new Promise(r=>setTimeout(r,60));
  const el=document.getElementById('floatTasbih');
  const r=el.getBoundingClientRect();
  const before={x:floatState.x,y:floatState.y};
  const send=(type,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:x,clientY:y,pointerId:1,isPrimary:true,button:0}));
  // سحب فوري بدون ضغطة مطوّلة
  send('pointerdown',r.left+20,r.top+20); send('pointermove',r.left+120,r.top+150); send('pointerup',r.left+120,r.top+150);
  await new Promise(r2=>setTimeout(r2,50));
  const quick={x:floatState.x,y:floatState.y};
  return {before,quick,moved:Math.abs(quick.x-before.x)>20||Math.abs(quick.y-before.y)>20};
});
ok('السحب الفوري ما بيحركش الزر العائم', fl.moved===false, JSON.stringify(fl));

const fl2=await p.evaluate(async()=>{
  const el=document.getElementById('floatTasbih');
  const r=el.getBoundingClientRect();
  const before={x:floatState.x,y:floatState.y};
  const send=(type,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:x,clientY:y,pointerId:2,isPrimary:true,button:0}));
  send('pointerdown',r.left+20,r.top+20);
  await new Promise(r2=>setTimeout(r2,600));      // ضغطة مطوّلة
  send('pointermove',r.left+140,r.top+120);
  send('pointerup',r.left+140,r.top+120);
  await new Promise(r2=>setTimeout(r2,80));
  const after={x:floatState.x,y:floatState.y};
  return {before,after,moved:Math.abs(after.x-before.x)>20||Math.abs(after.y-before.y)>20};
});
ok('بعد الضغطة المطوّلة السحب شغال', fl2.moved===true, JSON.stringify(fl2));

/* 7) لمبة LED: تفتح وتقفل */
const led=await p.evaluate(async()=>{
  document.documentElement.dataset.theme='neon';settings.led=false;settings.theme='neon';save();applySettings();
  await new Promise(r=>setTimeout(r,60));
  const off=getComputedStyle(document.querySelector('.led-ring')).display;
  const sw=document.getElementById('optLed');
  sw.checked=true; sw.dispatchEvent(new Event('change',{bubbles:true}));
  await new Promise(r=>setTimeout(r,80));
  const on=getComputedStyle(document.querySelector('.led-ring')).display;
  const card=document.getElementById('dhikrCard').classList.contains('led');
  sw.checked=false; sw.dispatchEvent(new Event('change',{bubbles:true}));
  await new Promise(r=>setTimeout(r,60));
  const back=getComputedStyle(document.querySelector('.led-ring')).display;
  return {off,on,back,card};
});
ok('مفتاح LED بيشتغل في النيون', led.off==='none'&&led.on==='block'&&led.back==='none'&&led.card===true, JSON.stringify(led));

/* 8) الانتقال التلقائي ما بينطش ذكر */
const auto=await p.evaluate(async()=>{
  settings.autoNext=true;settings.led=false;save();applySettings();
  currentGroup=null;computeView();current=3;done=0;finished=false;render();
  await new Promise(r=>setTimeout(r,120));
  const card=document.getElementById('dhikrCard');
  const target=Math.max(1,viewList[3].count|0);
  for(let i=0;i<target;i++){ card.click(); await new Promise(r=>setTimeout(r,40)); }
  await new Promise(r=>setTimeout(r,1600));
  return {cur:current,expected:4};
});
ok('الانتقال التلقائي ما بينطش (3→4)', auto.cur===auto.expected, JSON.stringify(auto));

/* 9) الباك أب: فتح + تحميل */
const bk=await p.evaluate(async()=>{
  document.querySelector('.nav-btn[data-view="List"]').click();
  const btn=document.getElementById('exportBtn');
  btn.click();
  await new Promise(r=>setTimeout(r,200));
  const modal=document.getElementById('bkModal');
  const txt=document.getElementById('bkText');
  let valid=false;try{const j=JSON.parse(txt.value);valid=Array.isArray(j.adhkar)&&j.adhkar.length>0;}catch(e){}
  return {open:!modal.classList.contains('hidden'),len:txt.value.length,valid};
});
ok('نسخة الاحتياط بتفتح وبتبقى JSON سليم', bk.open&&bk.valid, JSON.stringify(bk));

/* 10) الاسترجاع الافتراضي */
const rs=await p.evaluate(async()=>{
  document.getElementById('bkClose').click();
  adhkar.unshift({id:'custom1',text:'ذكر مخصص',count:9,cat:null});save();
  const before=adhkar.length;
  document.getElementById('restoreDefaultsBtn').click();
  await new Promise(r=>setTimeout(r,150));
  await new Promise(r=>setTimeout(r,250));
  const kept=adhkar.some(d=>d.id==='custom1');
  return {before,after:adhkar.length,kept};
});
ok('استرجاع الافتراضي بيرجّع 77 ويحفظ المخصص', rs.after>=77&&rs.kept, JSON.stringify(rs));

/* 11) الحفظ بعد إعادة التحميل */
const persist=await p.evaluate(()=>{ settings.theme='gold';save(); currentGroup='أذكار الصباح';saveProgress();return true; });
await p.reload();await p.waitForTimeout(800);
const stored=await p.evaluate(()=>({theme:settings.theme,group:currentGroup}));
ok('الإعدادات بتتحفظ بعد إعادة التحميل', stored.theme==='gold'&&stored.group==='أذكار الصباح', JSON.stringify(stored));

/* 12) تقليل الحركة */
const rm=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
const q=await rm.newPage();await q.goto(URL);await q.waitForTimeout(700);
const anims=await q.evaluate(()=>document.getAnimations().map(a=>a.animationName||a.constructor.name));
ok('تقليل الحركة بيوقف الأنيميشن', anims.length===0, JSON.stringify(anims.slice(0,3)));
await rm.close();

console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
