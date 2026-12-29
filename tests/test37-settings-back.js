/* فحوصات: تنظيم الإعدادات (أقسام تتفتح) + زر الرجوع في التلفون */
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
await p.goto(APP);await p.waitForTimeout(900);

/* ===== 1) أقسام الإعدادات ===== */
await p.evaluate(()=>document.querySelector('.nav-btn[data-view="Settings"]').click());
await p.waitForTimeout(500);

const shape=await p.evaluate(()=>{
  const cards=[...document.querySelectorAll('#settingsAcc .acc-card')];
  return {
    n:cards.length,
    keys:cards.map(c=>c.dataset.acc),
    titles:cards.map(c=>c.querySelector('.t').textContent.trim()),
    open:cards.filter(c=>c.classList.contains('open')).map(c=>c.dataset.acc),
    sums:cards.map(c=>{const s=c.querySelector('[data-sum]');return s?s.textContent.trim():'';}),
    headIcons:cards.every(c=>!!c.querySelector('.acc-head .ico svg')),
    aria:cards.map(c=>c.querySelector('.acc-head').getAttribute('aria-expanded'))
  };
});
ok('الإعدادات مقسّمة 6 أقسام', shape.n===6, shape.keys.join(','));
ok('عنوان كل قسم عربي ومفهوم', shape.titles.every(t=>t && !/[A-Za-z]{3,}/.test(t)), shape.titles.join(' | '));
ok('قسم واحد بس مفتوح في البداية', shape.open.length===1 && shape.open[0]==='theme', JSON.stringify(shape.open));
ok('كل قسم عليه أيقونة SVG', shape.headIcons===true);
ok('aria-expanded متظبّط', shape.aria.filter(a=>a==='true').length===1, shape.aria.join(','));
ok('العناوين الفرعية بتعرض الحالة الحالية', shape.sums.every(s=>s.length>0 && s!=='—'), shape.sums.join(' / ').slice(0,120));

const toggled=await p.evaluate(async()=>{
  const cards=[...document.querySelectorAll('#settingsAcc .acc-card')];
  const heads=cards.map(c=>c.querySelector('.acc-head'));
  heads[3].click();
  await new Promise(r=>setTimeout(r,260));
  const afterOpen=cards.filter(c=>c.classList.contains('open')).map(c=>c.dataset.acc);
  const bodyVisible=getComputedStyle(cards[3].querySelector('.acc-body')).display;
  const firstHidden=getComputedStyle(cards[0].querySelector('.acc-body')).display;
  const stored=JSON.parse(localStorage.getItem('adhkari_ui_v1')||'{}');
  heads[3].click();
  await new Promise(r=>setTimeout(r,260));
  const afterClose=cards.filter(c=>c.classList.contains('open')).length;
  return {afterOpen, bodyVisible, firstHidden, stored, afterClose};
});
ok('الضغط على قسم بيفتحه ويقفل اللي قبله', toggled.afterOpen.length===1 && toggled.afterOpen[0]==='behave'
   && toggled.bodyVisible==='block' && toggled.firstHidden==='none', JSON.stringify(toggled).slice(0,120));
ok('القسم المفتوح بيتحفظ', toggled.stored.openAcc==='behave', JSON.stringify(toggled.stored));
ok('الضغط تاني بيقفل القسم', toggled.afterClose===0, String(toggled.afterClose));

/* عناصر الإعدادات الأصلية كلها لسه موجودة جوه الأقسام */
const ids=await p.evaluate(()=>{
  const need=['themeGrid','mainBgSwatches','mainBgColor','mainBgNone','mainBgFile','mainBgPreview',
    'cardBgSwatches','cardBgColor','cardBgAuto','cardBgNone','cardBgFile','cardBgPreview',
    'fontRange','fontGrid','textColorPick','textColorAuto','strokeRow','strokeColorBtn','strokeColorPick','strokePreview',
    'optAuto','optSound','optLed','ledOptions','ledPalette','ledSpeeds','optFloat','optVibrate',
    'doneTitleInput','doneSubInput','factoryBtn'];
  const missing=need.filter(id=>!document.getElementById(id));
  const inside=need.filter(id=>{const el=document.getElementById(id);return el && el.closest('#settingsAcc');});
  return {missing, insideCount:inside.length, total:need.length};
});
ok('كل عناصر الإعدادات موجودة جوه الأقسام', ids.missing.length===0 && ids.insideCount===ids.total, JSON.stringify(ids));

/* التمرير: آخر قسم لازم يوصل قبل شريط التنقل */
const scroll=await p.evaluate(async()=>{
  /* نفتح أكبر قسم الأول عشان المحتوى يطول فعلاً */
  const cards=[...document.querySelectorAll('#settingsAcc .acc-card')];
  cards[2].querySelector('.acc-head').click();
  await new Promise(r=>setTimeout(r,300));
  const v=document.getElementById('viewSettings');
  v.scrollTop=99999;
  const last=document.querySelectorAll('#settingsAcc .acc-card');
  const r=last[last.length-1].getBoundingClientRect();
  const nav=document.querySelector('.bottomnav').getBoundingClientRect();
  return {scrollable:v.scrollHeight>v.clientHeight, cardBottom:Math.round(r.bottom), navTop:Math.round(nav.top), st:v.scrollTop};
});
ok('شاشة الإعدادات بتتمرّر لآخر قسم', scroll.scrollable===true, JSON.stringify(scroll));
ok('آخر قسم مش متغطّي بشريط التنقل', scroll.cardBottom<=scroll.navTop+1, `${scroll.cardBottom} / ${scroll.navTop}`);

/* ===== 2) زر الرجوع في التلفون ===== */
const backSettings=await p.evaluate(async()=>{
  goView('Settings');
  const r=window.handleNativeBack();
  await new Promise(r=>setTimeout(r,80));
  return {ret:r, view:currentViewName()};
});
ok('رجوع من الإعدادات → شاشة الذكر', backSettings.ret==='handled' && backSettings.view==='Reader', JSON.stringify(backSettings));

const backList=await p.evaluate(async()=>{
  goView('List');
  const r=window.handleNativeBack();
  await new Promise(r=>setTimeout(r,80));
  return {ret:r, view:currentViewName()};
});
ok('رجوع من قائمتي → شاشة الذكر', backList.ret==='handled' && backList.view==='Reader', JSON.stringify(backList));

const backFs=await p.evaluate(async()=>{
  goView('Reader'); setFullscreen(true);
  await new Promise(r=>setTimeout(r,120));
  const was=document.body.classList.contains('fs-mode');
  const r=window.handleNativeBack();
  await new Promise(r=>setTimeout(r,120));
  return {was, ret:r, now:document.body.classList.contains('fs-mode'), view:currentViewName()};
});
ok('رجوع في ملء الشاشة → يخرج منه ويفضل في الذكر', backFs.was===true && backFs.ret==='handled' && backFs.now===false && backFs.view==='Reader', JSON.stringify(backFs));

const backDrawer=await p.evaluate(async()=>{
  openDrawer();
  await new Promise(r=>setTimeout(r,320));
  const was=document.getElementById('sideDrawer').classList.contains('open');
  const r=window.handleNativeBack();
  await new Promise(r=>setTimeout(r,320));
  return {was, ret:r, now:document.getElementById('sideDrawer').classList.contains('open'), view:currentViewName()};
});
ok('رجوع والقائمة الجانبية مفتوحة → يقفلها', backDrawer.was===true && backDrawer.ret==='handled' && backDrawer.now===false, JSON.stringify(backDrawer));

/* ضغطة أولى في شاشة الذكر: رسالة · تانية: خروج */
const backFirst=await p.evaluate(async()=>{
  goView('Reader');
  const r1=window.handleNativeBack();
  await new Promise(r=>setTimeout(r,60));
  const s=document.getElementById('snack');
  return {r1, shown:!!s && s.classList.contains('show'), text:s?s.textContent.trim():'', pos:s?s.getBoundingClientRect().bottom:0};
});
ok('رجوع في الذكر أول مرة → رسالة تأكيد', backFirst.r1==='handled' && backFirst.shown===true, JSON.stringify(backFirst));
ok('الرسالة عربية وبتقول دوس تاني', /رجوع/.test(backFirst.text) && !/[A-Za-z]{3,}/.test(backFirst.text), backFirst.text);
ok('الرسالة ظاهرة فوق شريط التنقل', backFirst.pos>0 && backFirst.pos<844, String(Math.round(backFirst.pos)));

const backSecond=await p.evaluate(()=>window.handleNativeBack());
ok('رجوع تاني بسرعة → خروج من البرنامج', backSecond==='exit', String(backSecond));

/* بعد 2.6 ثانية التأكيد بيتلغي والعملية تبدأ من الأول */
const backExpire=await p.evaluate(async()=>{
  window.handleNativeBack();          /* سلّح التأكيد */
  await new Promise(r=>setTimeout(r,2800));
  return window.handleNativeBack();   /* بعد ما انتهت المدة */
});
ok('التأكيد بيتلغي بعد شويّة', backExpire==='handled', String(backExpire));

ok('مفيش أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
