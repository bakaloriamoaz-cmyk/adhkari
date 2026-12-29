const {chromium}=require('playwright');
const URL = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass=0,fail=0;const ok=(n,c,extra='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n+(extra?'  → '+extra:''));};
(async()=>{
const b=await chromium.launch();
const page=async(vp)=>{const c=await b.newContext({viewport:vp});const p=await c.newPage();
  p.on('pageerror',e=>ok('لا أخطاء JS: '+e.message,false));await p.goto(URL);await p.waitForTimeout(800);return p;};

/* 1+2: مقاسات الموبايل مقابل التابلت */
const ph=await page({width:390,height:844});
const m1=await ph.evaluate(()=>{const g=s=>{const e=document.querySelector(s);const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),fs:parseFloat(getComputedStyle(e).fontSize)};};
  return {ring:g('.ring'),num:g('.ring-num b'),top:g('.topbar'),word:g('.logo-word')};});
const tb=await page({width:768,height:1024});
const m2=await tb.evaluate(()=>{const g=s=>{const e=document.querySelector(s);const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),fs:parseFloat(getComputedStyle(e).fontSize)};};
  return {ring:g('.ring'),num:g('.ring-num b'),top:g('.topbar'),word:g('.logo-word')};});
ok('العدّاد أصغر على الموبايل', m1.ring.w<95 && m1.ring.w<m2.ring.w, `phone ${m1.ring.w} / tablet ${m2.ring.w}`);
ok('رقم العدّاد أصغر على الموبايل', m1.num.fs<m2.num.fs, `${m1.num.fs} / ${m2.num.fs}`);
ok('الهيدر أصغر على الموبايل', m1.top.h<m2.top.h && m1.word.fs<m2.word.fs, `h ${m1.top.h}/${m2.top.h} · fs ${m1.word.fs}/${m2.word.fs}`);
ok('التابلت زي ما هو (عدّاد 120)', m2.ring.w>=118, String(m2.ring.w));

/* 3: وسم «أذكار الصباح/المساء» — مقاس ثابت ما بينكمشش، وجوه حدود البطاقة */
const tagT=await ph.evaluate(async()=>{
  const fsBase=getComputedStyle(document.querySelector('.card-tag')).fontSize;
  groups.push({name:'أذكار الصباح والمساء وأذكار النوم والسفر والاستخارة والاستغفار'});
  adhkar.push({id:'longx',text:'سبحان الله وبحمده سبحان الله العظيم '.repeat(30),count:3,cat:'أذكار الصباح والمساء وأذكار النوم والسفر والاستخارة والاستغفار'});
  save(); currentGroup='أذكار الصباح والمساء وأذكار النوم والسفر والاستخارة والاستغفار'; computeView(); current=0; done=0; render();
  await new Promise(r=>setTimeout(r,400));
  renderStats();
  const tag=document.querySelector('.card-tag'), card=document.querySelector('#dhikrCard');
  const tr=tag.getBoundingClientRect(), cr=card.getBoundingClientRect();
  const cs=getComputedStyle(tag);
  return {fsBase, fsNow:cs.fontSize, pad:cs.padding, tagW:Math.round(tr.width), cardW:Math.round(cr.width),
    inside: tr.left>=cr.left-1 && tr.right<=cr.right+1, tagH:Math.round(tr.height),
    sh:tag.scrollHeight, ch:tag.clientHeight, title:tag.title, text:tag.textContent};
});
ok('حجم خط الوسم ثابت ومابينكمشش', tagT.fsNow===tagT.fsBase, `${tagT.fsBase} → ${tagT.fsNow}`);
ok('مسافة الوسم ثابتة', tagT.pad==='5px 14px', tagT.pad);
ok('الوسم جوّه حدود البطاقة دايمًا', tagT.inside, `tag ${tagT.tagW} / card ${tagT.cardW}`);
ok('الوسم ما بيطلعش بره الحدود الرأسية', tagT.sh<=tagT.ch+1, `${tagT.sh}/${tagT.ch}`);
ok('العنوان الكامل محفوظ', tagT.title===tagT.text, tagT.title.slice(0,18)+'…');

/* 3ب: ذكر طويل جدًا والبطاقة في أقصى ارتفاع → الوسم لسه بمقاسه */
const tagT2=await ph.evaluate(()=>{
  const tag=document.querySelector('.card-tag'), cs=getComputedStyle(tag);
  const r=tag.getBoundingClientRect();
  return {fs:cs.fontSize, h:Math.round(r.height), sh:tag.scrollHeight, ch:tag.clientHeight};
});
ok('ارتفاع الوسم سليم مع ذكر طويل', tagT2.sh<=tagT2.ch+1 && tagT2.h>=26, JSON.stringify(tagT2));

/* 4: الشريحة المختارة — لون + شريط صغير تحتها، من غير إطار/مستطيل فوق الكلام */
const chipCtx=await b.newContext({viewport:{width:390,height:844}});   /* سياق نظيف */
const cp=await chipCtx.newPage();
await cp.goto(URL);await cp.waitForTimeout(900);
/* شرائح الوسوم في شاشة القراءة اتشالت — بنقيس شرائح شاشة «قائمتي» */
await cp.evaluate(()=>{ document.querySelector('.nav-btn[data-view="List"]').click(); });
await cp.waitForTimeout(450);

async function chipState(theme){
  return cp.evaluate(async t=>{
    settings.theme=t;save();applySettings();
    await new Promise(r=>setTimeout(r,450));
    const bar=document.getElementById('listGroupsBar');
    const act=bar.querySelector('.group-chip.active');
    const other=[...bar.querySelectorAll('.group-chip')].find(c=>!c.classList.contains('active'));
    const a=getComputedStyle(act), o=getComputedStyle(other), af=getComputedStyle(act,'::after');
    return {aBg:a.backgroundColor,oBg:o.backgroundColor,aFg:a.color,oFg:o.color,
      aBd:a.borderTopColor,oBd:o.borderTopColor,aImg:a.backgroundImage.slice(0,12),
      indW:af.width, indH:af.height, indContent:af.content, count:bar.querySelectorAll('.group-chip').length};
  }, theme);
}
const chipNeon=await chipState('neon');
ok('النيون: لون الشريحة المختارة مختلف', chipNeon.aBg!==chipNeon.oBg && chipNeon.aFg!==chipNeon.oFg, chipNeon.aBg+' / '+chipNeon.aFg);
ok('النيون: مفيش إطار زيادة على الشريحة المختارة', chipNeon.aBd===chipNeon.oBd, 'active='+chipNeon.aBd+' other='+chipNeon.oBd+' n='+chipNeon.count);
ok('النيون: مفيش مستطيل متدرّج', chipNeon.aImg==='none', chipNeon.aImg);
ok('النيون: فيه شريط مؤشر صغير تحت المختار', chipNeon.indContent!=='none' && parseFloat(chipNeon.indW)>4, chipNeon.indW+'×'+chipNeon.indH);

for(const th of ['night','palestine','emerald','gold','rose','sand','sky']){
  const r=await chipState(th);
  ok('ثيم '+th+': المختار مميز', r.aBg!==r.oBg || r.aFg!==r.oFg, r.aBg+' / '+r.aFg);
}

/* 4ج: كلام كل الشرائح جوه الشريحة ومتوسّط فيها */
const chipsFit=await cp.evaluate(()=>{
  const bad=[], shifts=[];
  for(const c of document.querySelectorAll('#listGroupsBar .group-chip')){
    const cr=c.getBoundingClientRect();
    if(cr.height<5) continue;
    const rg=document.createRange(); rg.selectNodeContents(c);
    const t=rg.getBoundingClientRect();
    const inside = t.top>=cr.top-1 && t.bottom<=cr.bottom+1 && t.left>=cr.left-1 && t.right<=cr.right+1;
    const shift = Math.abs((t.top-cr.top)-(cr.bottom-t.bottom));
    shifts.push(+shift.toFixed(2));
    if(!inside) bad.push(c.textContent+' خارج الحدود');
    if(shift>1.5) bad.push(c.textContent+' مش متوسّط ('+shift.toFixed(1)+'px)');
  }
  return {bad, shifts};
});
ok('كلام الشرائح جوه الحدود ومتوسّط', chipsFit.bad.length===0, chipsFit.bad.slice(0,3).join(' | ')||('فرق التوسيط '+chipsFit.shifts.join('/')));
/* حد تمدّد البطاقة ما يوصلش للوسم */
const cardLimit=await cp.evaluate(async()=>{
  document.querySelector('.nav-btn[data-view="Reader"]').click();
  await new Promise(r=>setTimeout(r,450));
  const card=document.getElementById('dhikrCard');
  const q=s=>card.querySelector(s).getBoundingClientRect().height;
  const before={tag:+q('.card-tag').toFixed(1),ring:+q('.counter-row').toFixed(1),hint:+q('.tap-hint').toFixed(1)};
  viewList[0].text='سبحان الله وبحمده سبحان الله العظيم. '.repeat(60);
  render();
  await new Promise(r=>setTimeout(r,500));
  const txt=document.getElementById('dhikrText');
  return {before, after:{tag:+q('.card-tag').toFixed(1),ring:+q('.counter-row').toFixed(1),hint:+q('.tap-hint').toFixed(1)},
    txtScrolls: txt.scrollHeight>txt.clientHeight+1};
});
ok('حد تمدّد البطاقة ما بيوصّلش للوسم', cardLimit.before.tag===cardLimit.after.tag, JSON.stringify(cardLimit.before)+' → '+JSON.stringify(cardLimit.after));
ok('حد تمدّد البطاقة ما بيوصّلش للعدّاد والتلميح',
   cardLimit.before.ring===cardLimit.after.ring && cardLimit.before.hint===cardLimit.after.hint, JSON.stringify(cardLimit.after));
ok('النص الطويل هو اللي بيتقلّص ويتزحلق', cardLimit.txtScrolls===true);

/* 4هـ: الشرائح ما بتنكمشش لما المجموعات تزيد */
const chipsNoShrink=await cp.evaluate(async()=>{
  const bar=document.getElementById('listGroupsBar');
  const before=[...bar.querySelectorAll('.group-chip')].map(c=>Math.round(c.getBoundingClientRect().width));
  groups.push({name:'مجموعة جديدة ١'},{name:'مجموعة جديدة ٢'},{name:'مجموعة جديدة ٣'});
  save(); renderListGroupsBar();
  await new Promise(r=>setTimeout(r,300));
  const after=[...bar.querySelectorAll('.group-chip')].slice(0,before.length).map(c=>Math.round(c.getBoundingClientRect().width));
  const fits=[...bar.querySelectorAll('.group-chip')].every(c=>{
    const rg=document.createRange(); rg.selectNodeContents(c);
    const t=rg.getBoundingClientRect();
    return t.width<=c.clientWidth+1 && t.height<=c.clientHeight+1;
  });
  return {before,after,fits};
});
ok('الشرائح ما بتنكمشش لما تزيد المجموعات', JSON.stringify(chipsNoShrink.before)===JSON.stringify(chipsNoShrink.after), chipsNoShrink.before+' → '+chipsNoShrink.after);
ok('كلام الشرائح جوه الحدود بعد الإضافة', chipsNoShrink.fits);

/* 4د: كلمة الوسم جوه البطاقة متوسّطة برضه */
const tagCenter=await cp.evaluate(()=>{
  const el=document.querySelector('.card-tag');
  const cr=el.getBoundingClientRect();
  const rg=document.createRange(); rg.selectNodeContents(el);
  const t=rg.getBoundingClientRect();
  return {diffX:+Math.abs((t.left-cr.left)-(cr.right-t.right)).toFixed(2),
          diffY:+Math.abs((t.top-cr.top)-(cr.bottom-t.bottom)).toFixed(2)};
});
ok('الوسم متوسّط أفقي ورأسي', tagCenter.diffX<=1.5 && tagCenter.diffY<=2, JSON.stringify(tagCenter));
await chipCtx.close();

/* 5: الأداء مع ذكر عدده 33 (اللي بيبقى فيه لاج) */
const perf=await ph.evaluate(async()=>{
  settings.theme='neon';settings.led=true;save();applySettings();
  adhkar.unshift({id:'p33',text:'سبحان الله وبحمده، سبحان الله العظيم.',count:33,cat:null});
  save();currentGroup='';computeView();current=0;done=0;finished=false;render();
  await new Promise(r=>setTimeout(r,150));
  const frames=[];let last=performance.now(),stop=false;
  const loop=t=>{frames.push(t-last);last=t;if(!stop)requestAnimationFrame(loop);};requestAnimationFrame(loop);
  const card=document.getElementById('dhikrCard');
  const t0=performance.now();
  for(let i=0;i<33;i++){ card.click(); await new Promise(r=>setTimeout(r,16)); }
  stop=true;const total=performance.now()-t0;
  frames.sort((a,b)=>a-b);
  return {p95:frames[Math.floor(frames.length*.95)]||0,max:frames[frames.length-1]||0,total:Math.round(total),done};
});
ok('مفيش لاج مع ذكر عدده 33 (frame p95<25ms)', perf.p95<25 && perf.max<70, `p95 ${perf.p95.toFixed(1)}ms · max ${perf.max.toFixed(1)}ms · 33 دوسة ${perf.total}ms`);
ok('العدّاد وصل 33', perf.done===33, String(perf.done));

/* 5ب: الدوسة أثناء انتظار الانتقال التلقائي تنقلك فورًا */
const adv=await ph.evaluate(async()=>{
  settings.autoNext=true;save();
  adhkar.unshift({id:'p2',text:'ذكر عدده 2',count:2,cat:null});
  save();currentGroup='';computeView();current=0;done=0;finished=false;render();
  await new Promise(r=>setTimeout(r,150));
  const card=document.getElementById('dhikrCard');
  card.click();card.click();                      // اكتمل → autoTimer شغال
  await new Promise(r=>setTimeout(r,120));
  const during={auto:!!autoTimer, cur:current};
  card.click();                                   // دوسة وقت الانتظار
  await new Promise(r=>setTimeout(r,80));
  return {during, after:{cur:current, auto:!!autoTimer}, total:viewList.length};
});
ok('الدوسة وقت الانتظار بتنقلك فورًا', adv.during.auto===true && adv.after.cur===adv.during.cur+1 && adv.after.auto===false, JSON.stringify(adv));

/* 6: الزر العائم يعرض عدّاد الذكر الشغال */
const fl=await ph.evaluate(async()=>{
  currentGroup=null;computeView();
  // ذكر عدده 7 عشان الفرق يبان
  adhkar.unshift({id:'p7',text:'ذكر عدده 7',count:7,cat:null});
  save();computeView();current=1;done=2;finished=false;render();
  await new Promise(r=>setTimeout(r,150));
  floatState.visible=true;floatState.x=250;floatState.y=430;saveFloat();showFloat();updateFloat();
  await new Promise(r=>setTimeout(r,50));
  return {shown:document.getElementById('floatNum').textContent,
    ring:document.getElementById('ringNum').textContent,
    viewCount:viewList[current].count, adhkarCount:adhkar[current].count, done, cur:current};
});
ok('الزر العائم = رقم الحلقة', fl.shown===fl.ring && fl.shown===String(fl.viewCount-fl.done), JSON.stringify(fl));
const fl2=await ph.evaluate(async()=>{
  document.getElementById('dhikrCard').click();
  await new Promise(r=>setTimeout(r,80));
  return {shown:document.getElementById('floatNum').textContent, ring:document.getElementById('ringNum').textContent, done};
});
ok('الزر العائم يتابع بعد الدوسة', fl2.shown===fl2.ring, JSON.stringify(fl2));

/* لقطات */
await ph.evaluate(()=>{settings.theme='neon';settings.led=true;save();applySettings();currentGroup=null;computeView();current=0;done=0;render();});
await ph.waitForTimeout(400);
await ph.screenshot({path:'/tmp/v11_final_phone.png'});
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
