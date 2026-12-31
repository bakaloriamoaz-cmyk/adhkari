/* فحوصات: هالة الليد المستقلة + وضوح النص في النيون + خلفيات ثيم فلسطين + أيقونة الثيم */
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

await p.evaluate(async()=>{
  settings.theme='neon'; settings.led=true; settings.autoNext=false; save(); applySettings(); applyLed();
  currentGroup=null; computeView();
  current = viewList.findIndex(d=>(d.count|0)>=33); if(current<0) current=0;
  done=0; finished=false; doneHidden=false; render();
  await new Promise(r=>setTimeout(r,300));
});

/* ===== 1) إضاءة الليد: حدود جوه البطاقة نفسها ===== */
const ring=await p.evaluate(()=>{
  const card=document.getElementById('dhikrCard');
  const r=card.querySelector('.led-ring');
  const cr=card.getBoundingClientRect();
  const rr=r?r.getBoundingClientRect():null;
  return {
    exists:!!r,
    parent:r?r.parentElement.id:null,
    noHalo:!document.getElementById('ledHalo'),
    display:r?getComputedStyle(r).display:'none',
    fills:(rr && Math.abs(rr.width-cr.width)<=6 && Math.abs(rr.height-cr.height)<=6),
    inset:r?getComputedStyle(r).inset:''
  };
});
ok('حدود الليد بقت جوه البطاقة (مفيش مستطيل بره)', ring.exists && ring.parent==='dhikrCard' && ring.noHalo===true, `parent=${ring.parent}`);
ok('حدود الليد ظاهرة والليد شغال', ring.display==='block');
ok('حدود الليد على مقاس البطاقة بالظبط', ring.fills===true);

/* 20 دوسة: الحدود ما بتتحركش ولا بتتكبر */
const taps=await p.evaluate(async()=>{
  const card=document.getElementById('dhikrCard');
  const before=card.getBoundingClientRect().height;
  const ringBefore=card.querySelector('.led-ring').getBoundingClientRect().width;
  for(let i=0;i<20;i++){ card.click(); await new Promise(r=>setTimeout(r,45)); }
  await new Promise(r=>setTimeout(r,200));
  const after=card.getBoundingClientRect().height;
  const ringAfter=card.querySelector('.led-ring').getBoundingClientRect().width;
  return {sameHeight:Math.abs(before-after)<1, sameRing:Math.abs(ringBefore-ringAfter)<1, num:document.getElementById('ringNum').textContent};
});
ok('الدوس ٢٠ مرة ما بيغيّرش مقاس البطاقة ولا الحدود', taps.sameHeight===true && taps.sameRing===true, `العدّاد=${taps.num}`);

/* ذكر بطول مختلف: الحدود بتتبع البطاقة */
const other=await p.evaluate(async()=>{
  const h1=document.getElementById('dhikrCard').getBoundingClientRect().height;
  current=1; done=countOf(1); render();
  await new Promise(r=>setTimeout(r,380));
  const card=document.getElementById('dhikrCard'), r=card.querySelector('.led-ring');
  const cr=card.getBoundingClientRect(), rr=r.getBoundingClientRect();
  return {h1, h2:cr.height, match:Math.abs(rr.height-cr.height)<=6 && Math.abs(rr.width-cr.width)<=6};
});
ok('مع ذكر بطول مختلف الحدود بتفضل مظبوطة على البطاقة', other.match===true, `${Math.round(other.h1)}→${Math.round(other.h2)}`);

/* إطفاء الليد يخفي الحدود */
const off=await p.evaluate(async()=>{
  settings.led=false; save(); applySettings(); applyLed();
  await new Promise(r=>setTimeout(r,240));
  return getComputedStyle(document.querySelector('.led-ring')).display;
});
ok('إطفاء الليد بيخفي الحدود', off==='none', off);

/* ===== 2) وضوح النص في النيون ===== */
const neon=await p.evaluate(async()=>{
  settings.theme='neon'; save(); applySettings();
  await new Promise(r=>setTimeout(r,420));
  const t=getComputedStyle(document.getElementById('dhikrText'));
  const card=getComputedStyle(document.getElementById('dhikrCard'));
  const cyan=/rgba?\(0,\s*229,\s*255/.test(t.textShadow);
  return {shadow:t.textShadow, cyanGlow:cyan, cardBg:card.backgroundColor, ink:t.color};
});
ok('النص في النيون من غير توهّج سماوي مضبّب', neon.cyanGlow===false, neon.shadow.slice(0,60));
ok('كارت النيون بقت خلفيته معتمة أكتر', /rgba?\(8,\s*10,\s*20/.test(neon.cardBg), neon.cardBg);

/* ===== 3) ثيم فلسطين: صور حقيقية ===== */
const ps=await p.evaluate(async()=>{
  settings.theme='palestine';
  settings.mainBg={type:'gradient', value:BG_PRESETS.find(x=>x.name==='فلسطين').css};
  save(); applySettings();
  await new Promise(r=>setTimeout(r,420));
  const bg=getComputedStyle(document.getElementById('bgLayer'));
  const card=getComputedStyle(document.getElementById('dhikrCard'));
  return {
    bgImg:bg.backgroundImage, cardImg:card.backgroundImage,
    bgCover:/cover/.test(bg.backgroundSize),
    scrim:/linear-gradient/.test(bg.backgroundImage)
  };
});
ok('خلفية الواجهة صورة jpg حقيقية', /ps-bg\.jpg/.test(ps.bgImg));
ok('الصورة مغطّية الشاشة (cover) وفيها تعتيم للنص', ps.bgCover===true && ps.scrim===true);
ok('خلفية البطاقة صورة jpg حقيقية', /ps-card\.jpg/.test(ps.cardImg), ps.cardImg.slice(0,45));

const contrast=await p.evaluate(()=>{
  const t=getComputedStyle(document.getElementById('dhikrText'));
  return {color:t.color};
});
ok('لون النص في فلسطين غامق وواضح', /rgb\(1[0-9],\s*3[0-9]/.test(contrast.color)||/rgb\(18,/.test(contrast.color), contrast.color);

/* ===== 4) أيقونة ستايل فلسطين اتغيّرت ===== */
const icon=await p.evaluate(async()=>{
  goView('Settings'); renderThemes();
  await new Promise(r=>setTimeout(r,320));
  const cards=[...document.querySelectorAll('#themeGrid .theme-card')];
  const psCard=cards.find(c=>c.textContent.includes('فلسطين'));
  const dot=psCard.querySelector('.dot');
  return {
    isPhoto:/ps-thumb\.jpg/.test((getComputedStyle(dot).backgroundImage||'')) || /ps-photo/.test(dot.className),
    isStripes:/0%\s*25%|25%\s*50%/.test(dot.getAttribute('style')||''),
    bg:getComputedStyle(dot).backgroundImage.slice(0,40)
  };
});
ok('أيقونة فلسطين بقت صورة حقيقية مش شرايط ألوان', icon.isPhoto===true && icon.isStripes===false, icon.bg);


/* ===== 5) صور المستخدم الأصلية ضمن الخلفيات المقترحة ===== */
const extra=await p.evaluate(()=>{
  const bgNames=BG_PRESETS.map(x=>x.name), cardNames=CARD_PRESETS.map(x=>x.name);
  const flagBg=BG_PRESETS.find(x=>x.name==='علم فلسطين (صورتك)');
  const fistBg=BG_PRESETS.find(x=>x.name==='قبضة الحرية (صورتك)');
  const flagCard=CARD_PRESETS.find(x=>x.name==='علم فلسطين (صورتك)');
  const fistCard=CARD_PRESETS.find(x=>x.name==='قبضة الحرية (صورتك)');
  return {
    bgFlag: !!flagBg && /bg-flag-1600\.jpg/.test(flagBg.css) && /cover/.test(flagBg.css),
    bgFist: !!fistBg && /bg-fist-1600\.jpg/.test(fistBg.css) && /cover/.test(fistBg.css),
    cardFlag: !!flagCard && /bg-flag-1600\.jpg/.test(flagCard.css),
    cardFist: !!fistCard && /bg-fist-1600\.jpg/.test(fistCard.css),
    noOld: !BG_PRESETS.some(x=>/flag-bg|fist-bg/.test(x.css)) && !CARD_PRESETS.some(x=>/fist-card|fist-bg/.test(x.css)),
    count:bgNames.length, cardCount:cardNames.length
  };
});
ok('خلفية الواجهة «علم فلسطين (صورتك)» بتستخدم الصورة الأصلية زي ما هي', extra.bgFlag===true);
ok('خلفية الواجهة «قبضة الحرية (صورتك)» بتستخدم الصورة الأصلية زي ما هي', extra.bgFist===true);
ok('خلفية البطاقة «علم فلسطين (صورتك)» بتستخدم الصورة الأصلية', extra.cardFlag===true);
ok('خلفية البطاقة «قبضة الحرية (صورتك)» بتستخدم الصورة الأصلية', extra.cardFist===true);
ok('الصور المعدّلة القديمة اتشالت من القوائم', extra.noOld===true);
ok('قوائم الخلفيات: 12 للشاشة و10 للبطاقة', extra.count===12 && extra.cardCount===10, extra.count+' / '+extra.cardCount);

/* ===== 6) العدّاد على شكل العلم + قبة الصخرة + بهتان أقل ===== */
const ringInfo=await p.evaluate(async()=>{
  settings.theme='palestine'; settings.cardBg={type:'auto',value:''}; settings.autoNext=false;
  save(); applySettings(); computeView(); render();
  await new Promise(r=>setTimeout(r,420));
  const ring=document.querySelector('.ring');
  const before=getComputedStyle(ring,'::before');
  const after=getComputedStyle(ring,'::after');
  const num=getComputedStyle(document.getElementById('ringNum'));
  const img=new Image(); img.src='img/ring-flag.png'; await new Promise(r=>{img.onload=r;img.onerror=r;});
  return {
    beforeImg:/ring-flag\.png/.test(before.backgroundImage||''),
    afterImg:/ring-flag\.png/.test(after.backgroundImage||''),
    mask:(after.maskImage||after.webkitMaskImage||''),
    loaded:img.naturalWidth>0,
    progStroke:/psRingGrad/.test(getComputedStyle(document.getElementById('ringProg')).stroke||''),
    stroke:getComputedStyle(document.getElementById('ringProg')).stroke,
    numGrad:/linear-gradient/.test(num.backgroundImage||''),
    numGreen:/15,\s*122,\s*70|18,\s*167,\s*94/.test(num.backgroundImage||'')
  };
});
ok('حلقة العدّاد مرسومة بشكل العلم (صورة دائرية)', ringInfo.beforeImg===true && ringInfo.loaded===true);
ok('خط العدّاد بقى هو خط الـSVG بتدرّج العلم', ringInfo.progStroke===true, ringInfo.stroke);
const ringLineMoves=await p.evaluate(async()=>{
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
    trans:/stroke-dashoffset/.test(cs.transitionProperty) && cs.transitionDuration==='0.3s',
    moved:d1<d0, d0, d1
  };
});
ok('خط العدّاد بيتحرك مع التسبيح بنفس انتقال باقي الثيمات', ringLineMoves.trans===true && ringLineMoves.moved===true,
   `${ringLineMoves.d0} → ${ringLineMoves.d1}`);
ok('رقم العدّاد بتدرّج أخضر', ringInfo.numGrad===true && ringInfo.numGreen===true);

const ringMoves=await p.evaluate(async()=>{
  const sleep=adhkar.filter(d=>d.cat==='أذكار الصوم' || d.cat==='أذكار النوم');
  const idx=viewList.findIndex(d=>(d.count|0)>=3);
  if(idx<0) return {ok:false};
  current=idx; done=0; render();
  await new Promise(r=>setTimeout(r,300));
  const ring=document.querySelector('.ring');
  const p0=ring.style.getPropertyValue('--ps-prog');
  done=1; render();
  await new Promise(r=>setTimeout(r,300));
  const p1=ring.style.getPropertyValue('--ps-prog');
  return {ok:(parseFloat(p1)>parseFloat(p0||0))};
});
ok('قيمة التقدّم بتزيد فعليًا مع كل تسبيحة', ringMoves.ok===true, JSON.stringify(ringMoves));

const crest=await p.evaluate(async()=>{
  const el=document.querySelector('.ps-crest');
  const img=el && el.querySelector('img');
  const ps=getComputedStyle(el).display;
  settings.theme='night'; save(); applySettings();
  await new Promise(r=>setTimeout(r,300));
  const night=getComputedStyle(el).display;
  settings.theme='palestine'; save(); applySettings();
  await new Promise(r=>setTimeout(r,300));
  return {display:ps, night, src:img?img.getAttribute('src'):'', loaded:img?(img.naturalWidth>0):false};
});
ok('أيقونة العلم ظاهرة في ثيم فلسطين بس', crest.display==='block' && crest.night==='none', crest.display+'/'+crest.night);
ok('صورة الأيقونة محمّلة فعليًا', /ps-icon\.png$/.test(crest.src) && crest.loaded===true, crest.src);

/* ===== 6.1) قرص العلم جوه النوتش + اسم التطبيق بألوان العلم + مفيش شريط فوق ===== */
const headerUi=await p.evaluate(async()=>{
  const crestEl=document.querySelector('.ps-crest');
  const inHeader=!!(crestEl && crestEl.closest('.topbar'));
  const logo=document.querySelector('.logo-word');
  const lg=getComputedStyle(logo);
  const rules=[];
  for(const ss of document.styleSheets){
    try{ for(const r of ss.cssRules) rules.push(r.selectorText||''); }catch(e){}
  }
  const topStripe=rules.some(sel=>sel==='body[data-theme="palestine"]::after');
  settings.theme='night'; save(); applySettings();
  await new Promise(r=>setTimeout(r,220));
  const nightBg=getComputedStyle(logo).backgroundImage;
  settings.theme='palestine'; save(); applySettings();
  await new Promise(r=>setTimeout(r,220));
  return {
    inHeader, topStripe, nightBg,
    clip:(lg.webkitBackgroundClip||lg.backgroundClip||''),
    bg:lg.backgroundImage
  };
});
ok('قرص العلم اتنقل جوه الهيدر (النوتش)', headerUi.inHeader===true);
ok('اسم التطبيق بألوان العلم في ثيم فلسطين',
   /text/.test(headerUi.clip) && /linear-gradient/.test(headerUi.bg) && /200,\s*16,\s*46|15,\s*122,\s*61/.test(headerUi.bg),
   headerUi.bg.slice(0,70));
ok('اسم التطبيق في باقي الثيمات من غير ألوان العلم', !/200,\s*16,\s*46/.test(headerUi.nightBg), headerUi.nightBg);
ok('شريط الألوان اللي فوق خالص اتشال', headerUi.topStripe===false);

const veil=await p.evaluate(async()=>{
  const light=getComputedStyle(document.documentElement).getPropertyValue('--card-veil').trim();
  settings.theme='neon'; save(); applySettings();
  await new Promise(r=>setTimeout(r,300));
  const dark=getComputedStyle(document.body).getPropertyValue('--card-veil').trim();
  const card=CARD_PRESETS.find(x=>x.name==='علم فلسطين (صورتك)').css;
  settings.theme='palestine'; save(); applySettings();
  return {light, dark, usesVar:/var\(--card-veil\)/.test(card)};
});
ok('بهتان البطاقة أخف في الستايلات الفاتحة', /\.60|\.6\)/.test(veil.light), veil.light);
ok('وفي النيون بيتحوّل غامق عشان النص يبان', /rgba?\(8,\s*10,\s*20,\s*\.8[0-9]/.test(veil.dark) && veil.usesVar===true, veil.dark);
ok('وبهتان النيون بقى أخف شوية (٠.٨٤ بدل ٠.٩١)', /\.84/.test(veil.dark), veil.dark);

ok('مفيش أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
