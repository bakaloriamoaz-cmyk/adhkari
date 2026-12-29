/* فحوصات: القائمة الجانبية + ملء الشاشة + أزرار الإعادة */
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

/* ===== 1) القائمة الجانبية ===== */
const closed=await p.evaluate(()=>{
  const d=document.getElementById('sideDrawer');
  return {open:d.classList.contains('open'), offScreen:d.getBoundingClientRect().left>=window.innerWidth-2};
});
ok('الدرج مقفول في البداية', !closed.open && closed.offScreen, JSON.stringify(closed));

await p.evaluate(()=>document.getElementById('menuBtn').click());
await p.waitForTimeout(400);
const opened=await p.evaluate(()=>{
  const d=document.getElementById('sideDrawer'), o=document.getElementById('drawerOverlay');
  const r=d.getBoundingClientRect();
  const items=[...d.querySelectorAll('.drawer-item')].map(i=>({t:i.querySelector('.di-label').textContent.trim(), n:i.querySelector('.di-count').textContent.trim(), active:i.classList.contains('active')}));
  return {open:d.classList.contains('open'), onScreen:r.right<=window.innerWidth+1 && r.width>200,
    overlay:!o.classList.contains('hidden'), items, groups:groups.map(g=>g.name)};
});
ok('الدرج بيفتح وبيغطي جزء من الشاشة', opened.open && opened.onScreen, opened.onScreen?'':'بره الشاشة');
ok('الخلفية المعتمة ظاهرة مع الدرج', opened.overlay);
ok('الدرج فيه كل المجموعات ومن غير «كل الأذكار»',
   !opened.items.some(i=>i.t==='كل الأذكار') && opened.groups.every(g=>opened.items.some(i=>i.t===g)),
   opened.items.map(i=>i.t).join(' | '));
ok('المجموعة الحالية معلّمة', opened.items.filter(i=>i.active).length===1, opened.items.filter(i=>i.active).map(i=>i.t).join(','));
ok('عدد أذكار كل مجموعة مظبوط', opened.items.find(i=>i.t==='أذكار الصباح').n==='20', JSON.stringify(opened.items.map(i=>i.t+':'+i.n)));

/* اختيار مجموعة من الدرج: يتحدد والدرج يفضل مفتوح */
const pick=await p.evaluate(async()=>{
  const items=[...document.querySelectorAll('.drawer-item')];
  const target=items.find(i=>i.querySelector('.di-label').textContent.trim()==='أذكار النوم');
  target.click();
  await new Promise(r=>setTimeout(r,450));
  const actives=[...document.querySelectorAll('.drawer-item.active')].map(i=>i.querySelector('.di-label').textContent.trim());
  return {group:currentGroup, open:document.getElementById('sideDrawer').classList.contains('open'),
    actives, label:document.getElementById('progLabel').textContent};
});
ok('اختيار مجموعة من الدرج بيغيّر المجموعة', pick.group==='أذكار النوم', JSON.stringify(pick).slice(0,90));
ok('الدرج بيفضل مفتوح بعد الاختيار', pick.open===true);
ok('المجموعة الجديدة هي المتحددة بس', pick.actives.length===1 && pick.actives[0]==='أذكار النوم', pick.actives.join(','));

/* تغيير تاني والتأكد إنه لسه مفتوح */
const pick2=await p.evaluate(async()=>{
  const items=[...document.querySelectorAll('.drawer-item')];
  items.find(i=>i.querySelector('.di-label').textContent.trim()==='أذكار عامة').click();
  await new Promise(r=>setTimeout(r,350));
  return {group:currentGroup, open:document.getElementById('sideDrawer').classList.contains('open'),
    actives:[...document.querySelectorAll('.drawer-item.active')].map(i=>i.querySelector('.di-label').textContent.trim())};
});
ok('اختيار تاني والدرج لسه مفتوح', pick2.open && pick2.actives.length===1 && pick2.actives[0]==='أذكار عامة', JSON.stringify(pick2));

/* الإغلاق بزر ✕ */
const closeByX=await p.evaluate(async()=>{
  document.getElementById('drawerClose').click();
  await new Promise(r=>setTimeout(r,400));
  return document.getElementById('sideDrawer').classList.contains('open');
});
ok('زر ✕ بيقفل الدرج', closeByX===false);

/* الإغلاق بالخلفية */
const closeByBg=await p.evaluate(async()=>{
  document.getElementById('menuBtn').click();
  await new Promise(r=>setTimeout(r,350));
  document.getElementById('drawerOverlay').click();
  await new Promise(r=>setTimeout(r,400));
  return document.getElementById('sideDrawer').classList.contains('open');
});
ok('الضغط على الخلفية بيقفل الدرج', closeByBg===false);

/* شرائح الوسوم اتشالت من شاشة القراءة */
const chipsHidden=await p.evaluate(()=>{
  document.querySelector('.nav-btn[data-view="Reader"]').click();
  return getComputedStyle(document.getElementById('groupsBar')).display;
});
ok('شرائح الوسوم مش ظاهرة في شاشة القراءة', chipsHidden==='none', chipsHidden);

/* زوم بإصبعين */
const pinch=await p.evaluate(async()=>{
  const t=(x,y,id)=>new Touch({identifier:id, target:document.body, clientX:x, clientY:y});
  const fire=(type,pts)=>document.dispatchEvent(new TouchEvent(type,{touches:pts, bubbles:true, cancelable:true}));
  const pinchTo=async(from,to)=>{
    fire('touchstart',[t(100,400,1),t(100+from,400,2)]);
    fire('touchmove',[t(100,400,1),t(100+to,400,2)]);
    fire('touchend',[]);
    await new Promise(r=>setTimeout(r,250));
    return document.body.classList.contains('fs-mode');
  };
  const a=await pinchTo(100,200);      /* تكبير */
  const b=await pinchTo(200,100);      /* تصغير */
  return {afterZoomIn:a, afterZoomOut:b};
});
ok('الزوم بالتكبير بيفعّل ملء الشاشة', pinch.afterZoomIn===true, JSON.stringify(pinch));
ok('الزوم بالتصغير بيلغي ملء الشاشة', pinch.afterZoomOut===false);

/* زوم بإصبع واحد ما يعملش حاجة */
const oneFinger=await p.evaluate(async()=>{
  const before=document.body.classList.contains('fs-mode');
  const t=(x,y)=>new Touch({identifier:1, target:document.body, clientX:x, clientY:y});
  document.dispatchEvent(new TouchEvent('touchstart',{touches:[t(100,400)], bubbles:true}));
  document.dispatchEvent(new TouchEvent('touchmove',{touches:[t(200,400)], bubbles:true}));
  document.dispatchEvent(new TouchEvent('touchend',{touches:[], bubbles:true}));
  await new Promise(r=>setTimeout(r,250));
  return {before, after:document.body.classList.contains('fs-mode')};
});
ok('لمسة واحدة ما بتغيّرش ملء الشاشة', oneFinger.before===oneFinger.after, JSON.stringify(oneFinger));

/* ===== 2) ملء الشاشة ===== */
const fsOn=await p.evaluate(async()=>{
  document.getElementById('fsBtn').click();
  await new Promise(r=>setTimeout(r,450));
  return {fs:document.body.classList.contains('fs-mode'),
    topbar:getComputedStyle(document.querySelector('.topbar')).display,
    nav:getComputedStyle(document.querySelector('.bottomnav')).display,
    chips:getComputedStyle(document.getElementById('groupsBar')).display,
    progress:getComputedStyle(document.querySelector('.progress-wrap')).display,
    exit:getComputedStyle(document.getElementById('fsExit')).display,
    cardH:Math.round(document.getElementById('dhikrCard').getBoundingClientRect().height),
    saved:JSON.parse(localStorage.getItem('adhkari_settings_v1')||'{}').fullscreen};
});
ok('ملء الشاشة بيخفي الهيدر والشريط السفلي', fsOn.fs && fsOn.topbar==='none' && fsOn.nav==='none', JSON.stringify(fsOn).slice(0,120));
ok('ملء الشاشة بيخفي شرائح المجموعات وشريط التقدّم', fsOn.chips==='none' && fsOn.progress==='none');
ok('زر الخروج من ملء الشاشة ظاهر', fsOn.exit==='grid');
ok('حالة ملء الشاشة بتتحفظ', fsOn.saved===true, String(fsOn.saved));

await p.reload();await p.waitForTimeout(900);
const fsRestored=await p.evaluate(()=>document.body.classList.contains('fs-mode'));
ok('ملء الشاشة بيفضل شغال بعد إعادة الفتح', fsRestored===true, String(fsRestored));

const fsOff=await p.evaluate(async()=>{
  document.getElementById('fsExit').click();
  await new Promise(r=>setTimeout(r,400));
  return {fs:document.body.classList.contains('fs-mode'), topbar:getComputedStyle(document.querySelector('.topbar')).display,
    saved:JSON.parse(localStorage.getItem('adhkari_settings_v1')||'{}').fullscreen};
});
ok('الخروج من ملء الشاشة بيرجّع كل حاجة', !fsOff.fs && fsOff.topbar==='flex' && fsOff.saved===false, JSON.stringify(fsOff));

/* ===== 3) زر «إعادة» تحت = الذكر الحالي بس ===== */
const bottomReset=await p.evaluate(async()=>{
  switchGroup('أذكار الصباح');
  /* نعمل تقدّم في أكتر من ذكر */
  counts[viewList[0].id]=1; counts[viewList[1].id]=1; counts[viewList[2].id]=1;
  current=1; done=1; finished=false; render();
  await new Promise(r=>setTimeout(r,150));
  const before={c0:counts[viewList[0].id],c1:counts[viewList[1].id],c2:counts[viewList[2].id],cur:current};
  document.getElementById('restartBtn').click();
  await new Promise(r=>setTimeout(r,200));
  return {before, after:{c0:counts[viewList[0].id],c1:counts[viewList[1].id],c2:counts[viewList[2].id],cur:current,done}};
});
ok('زر «إعادة» تحت بيصفّر الذكر المحدد بس',
   bottomReset.after.c1===0 && bottomReset.after.c0===1 && bottomReset.after.c2===1, JSON.stringify(bottomReset));
ok('زر «إعادة» تحت ما بينقلش لذكر تاني', bottomReset.after.cur===bottomReset.before.cur, `${bottomReset.before.cur}→${bottomReset.after.cur}`);

/* ===== 4) زر فوق = كل الأذكار ===== */
const topReset=await p.evaluate(async()=>{
  const before=viewList.map(d=>counts[d.id]|0);
  document.getElementById('resetBtn').click();
  await new Promise(r=>setTimeout(r,250));
  const after=viewList.map(d=>counts[d.id]|0);
  return {before, after, cur:current, done};
});
ok('زر فوق بيصفّر كل الأذكار', topReset.after.every(v=>v===0) && topReset.before.some(v=>v>0), JSON.stringify(topReset).slice(0,100));
ok('زر فوق بيرجّعك لأول ذكر', topReset.cur===0, String(topReset.cur));

ok('مفيش أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
