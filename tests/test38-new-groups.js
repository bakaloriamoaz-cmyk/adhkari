/* فحوصات: المجموعات الأربعة الجديدة + ترتيبها + شيل «كل الأذكار» + الترقية من نسخة قديمة */
const {chromium}=require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass=0,fail=0;
const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n+(x?'  → '+x:''));};

const EXPECT_GROUPS=['أذكار الصباح','أذكار المساء','أذكار النوم','أذكار الاستيقاظ من النوم',
  'الذكر بعد الفراغ من الوضوء','أذكار الخروج من المنزل','الذكر بعد الصلاة','أذكار عامة'];
const EXPECT_COUNTS=[20,21,25,3,3,3,10,12];

(async()=>{
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
const errs=[];
p.on('pageerror',e=>errs.push(e.message));
p.on('dialog',d=>d.accept());
await p.goto(APP);await p.waitForTimeout(1000);

/* ===== 1) المجموعات والترتيب ===== */
const base=await p.evaluate(()=>({
  total:adhkar.length,
  groups:groups.map(g=>g.name),
  counts:groups.map(g=>adhkar.filter(d=>d.cat===g.name).length),
  order:adhkar.map(d=>d.cat).filter((v,i,a)=>a.indexOf(v)===i)
}));
ok('الترتيب: بعد أذكار النوم وقبل أذكار عامة', base.groups.join('|')===EXPECT_GROUPS.join('|'), base.groups.join(' | '));
ok('عدد الأذكار في كل مجموعة صح', base.counts.join(',')===EXPECT_COUNTS.join(','), base.counts.join(','));
ok('ترتيب الأذكار نفسه متوافق مع ترتيب المجموعات', base.order.join('|')===EXPECT_GROUPS.join('|'));
ok('إجمالي الأذكار 97', base.total===97, String(base.total));

/* ===== 2) محتوى كل مجموعة ===== */
const content=await p.evaluate(()=>{
  const grab=(cat)=>adhkar.filter(d=>d.cat===cat).map(d=>({t:d.text,c:d.count}));
  return {
    wake:grab('أذكار الاستيقاظ من النوم'),
    wudu:grab('الذكر بعد الفراغ من الوضوء'),
    exit:grab('أذكار الخروج من المنزل'),
    prayer:grab('الذكر بعد الصلاة')
  };
});
ok('الاستيقاظ: فيه «أحيانا بعد ما أماتنا»', content.wake.some(x=>/أَحْيَانَا بَعْدَ مَا أَمَاتَنَا/.test(x.t)), content.wake.length+' أذكار');
ok('الاستيقاظ: فيه «رد علي روحي»', content.wake.some(x=>/رَدَّ عَلَيَّ رُوحِي/.test(x.t)));
ok('الوضوء: فيه الشهادتان + «من التوابين»', content.wudu.some(x=>/التَّوَّابِينَ/.test(x.t)) && content.wudu.some(x=>/أَشْهَدُ أَنْ لَا إِلَٰهَ/.test(x.t)));
ok('الخروج: فيه «توكلت على الله» + «أن أضل أو أضل»', content.exit.some(x=>/تَوَكَّلْتُ عَلَى اللَّهِ/.test(x.t)) && content.exit.some(x=>/أَضِلَّ أَوْ أُضَلَّ/.test(x.t)));
ok('بعد الصلاة: فيه استغفار ٣ + السلام + آية الكرسي + المعوذات',
   content.prayer.some(x=>x.c===3 && /أَسْتَغْفِرُ اللَّهَ/.test(x.t))
   && content.prayer.some(x=>/أَنْتَ السَّلَامُ/.test(x.t))
   && content.prayer.some(x=>/آيَةُ الْكُرْسِيِّ/.test(x.t))
   && content.prayer.some(x=>/الْمُعَوِّذَاتُ/.test(x.t)));
const threes=content.prayer.filter(x=>x.c===33).map(x=>x.t.replace(/[^\u0621-\u064A ]/g,'').trim());
ok('بعد الصلاة: ٣ تسبيحات ٣٣ مرة', content.prayer.filter(x=>x.c===33).length===3, threes.join(' / '));

/* ===== 3) القائمة الجانبية ===== */
await p.evaluate(()=>document.getElementById('menuBtn').click());
await p.waitForTimeout(420);
const drawer=await p.evaluate(()=>({
  items:[...document.querySelectorAll('.drawer-item')].map(i=>i.querySelector('.di-label').textContent.trim()),
  counts:[...document.querySelectorAll('.drawer-item')].map(i=>i.querySelector('.di-count').textContent.trim())
}));
ok('الدرج: «كل الأذكار» اتشالت', !drawer.items.some(t=>t==='كل الأذكار'), drawer.items.join(' | '));
ok('الدرج: نفس ترتيب المجموعات', drawer.items.join('|')===EXPECT_GROUPS.join('|'));
ok('الدرج: عدّاد كل مجموعة صح', drawer.counts.join(',')===EXPECT_COUNTS.join(','));

/* اختيار «الذكر بعد الصلاة» من الدرج */
const pick=await p.evaluate(async()=>{
  const it=[...document.querySelectorAll('.drawer-item')].find(i=>i.querySelector('.di-label').textContent.trim()==='الذكر بعد الصلاة');
  it.click();
  await new Promise(r=>setTimeout(r,420));
  return {group:currentGroup, len:viewList.length, label:document.querySelector('.progress-wrap').textContent.trim().replace(/\s+/g,' ')};
});
ok('اختيار «الذكر بعد الصلاة» بيفتح ١٠ أذكار', pick.group==='الذكر بعد الصلاة' && pick.len===10, JSON.stringify(pick));
ok('عنوان الشاشة بيعرض اسم المجموعة', /الذكر بعد الصلاة/.test(pick.label), pick.label);

/* ===== 4) الترقية من نسخة قديمة (٧٧ ذكر / ٤ مجموعات) ===== */
const oldLike=await p.evaluate(()=>{
  /* نرجّع الحالة لشكل النسخة القديمة: 4 مجموعات + أذكار بدون الأربعة الجديدة */
  const newCats=['أذكار الاستيقاظ من النوم','الذكر بعد الفراغ من الوضوء','أذكار الخروج من المنزل','الذكر بعد الصلاة'];
  adhkar=adhkar.filter(d=>!newCats.includes(d.cat));
  adhkar.push({id:'custom-1',text:'ذكر مخصص بتاعي',count:7,cat:'مجموعتي'});
  groups=groups.filter(g=>!newCats.includes(g.name)).map(g=>({id:g.id,name:g.name}));
  groups.push({id:'g-custom',name:'مجموعتي'});
  counts['custom-1']=4;
  save(); saveGroups();
  localStorage.removeItem('adhkari_seed_v5');
  localStorage.setItem('adhkari_seed_v3','1');
  localStorage.setItem('adhkari_seed_v4','1');
  return {total:adhkar.length, groups:groups.map(g=>g.name)};
});
ok('تهيئة نسخة قديمة: ٧٩ ذكر + ٥ مجموعات', oldLike.total===79 && oldLike.groups.length===5, JSON.stringify(oldLike));

await p.reload();await p.waitForTimeout(1100);
const migrated=await p.evaluate(()=>({
  total:adhkar.length,
  groups:groups.map(g=>g.name),
  counts:groups.map(g=>adhkar.filter(d=>d.cat===g.name).length),
  customKept:adhkar.some(d=>d.id==='custom-1'),
  customCount:counts['custom-1']|0,
  newFlag:localStorage.getItem('adhkari_seed_v5'),
  order:adhkar.map(d=>d.cat).filter((v,i,a)=>a.indexOf(v)===i)
}));
ok('الترقية: الأربع مجموعات اتضافت في مكانها الصحيح',
   migrated.groups.slice(0,7).join('|')===EXPECT_GROUPS.slice(0,7).join('|') && migrated.groups.includes('أذكار عامة'),
   migrated.groups.join(' | '));
ok('الترقية: مجموعة المستخدم فضلت في الآخر', migrated.groups[migrated.groups.length-1]==='مجموعتي', migrated.groups.join(' | '));
ok('الترقية: ١٩ ذكر جديد اتضافوا (٧٩ + ١٩)', migrated.total===98, String(migrated.total));
ok('الترقية: عدّاد الذكر المخصص محفوظ', migrated.customKept===true && migrated.customCount===4, `${migrated.customKept}/${migrated.customCount}`);
ok('الترقية: الأذكار الجديدة في مكانها قبل العامة',
   migrated.order[3]==='أذكار الاستيقاظ من النوم' && migrated.order[6]==='الذكر بعد الصلاة' && migrated.order[7]==='أذكار عامة', migrated.order.join(' | '));
ok('الترقية: علامة النسخة ٥ اتسجلت', migrated.newFlag==='1', String(migrated.newFlag));

/* الترقية ما تتكررش */
await p.reload();await p.waitForTimeout(900);
const again=await p.evaluate(()=>({total:adhkar.length, groups:groups.length}));
ok('الترقية مش بتتكرر بعد إعادة التشغيل', again.total===98 && again.groups===9, JSON.stringify(again));

ok('مفيش أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();process.exit(fail?1:0);})();
