/* فحوصات: وضوح أزرار «سرعة الحركة» و«حدود النص» في الستايلات الغامقة (نيون/ليلي)
   + تخفيف بهتان خلفية البطاقة في النيون */
const {chromium}=require('playwright');
const APP = 'file://' + require('path').join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
let pass=0,fail=0;
const ok=(n,c,x='')=>{c?pass++:fail++;console.log((c?'PASS ':'FAIL ')+n+(x?'  → '+x:''));};

/* نسبة التباين (WCAG) من قيم rgb المحسوبة */
const contrastFn=`
function _rgb(s){
  const m=String(s).match(/rgba?\\(([^)]+)\\)/); if(!m) return null;
  const p=m[1].split(',').map(v=>parseFloat(v));
  return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};
}
function _lum(c){
  const f=v=>{ v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4); };
  return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b);
}
function _mix(fg,bg){ /* دمج لون شبه شفاف على خلفية */
  return {r:fg.r*fg.a+bg.r*(1-fg.a),g:fg.g*fg.a+bg.g*(1-fg.a),b:fg.b*fg.a+bg.b*(1-fg.a),a:1};
}
function _ratio(fg,bg){
  const L1=_lum(fg), L2=_lum(bg);
  return (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
}`;

/* نفس الحسابات على جانب Node */
function _rgb(s){
  const m=String(s).match(/rgba?\(([^)]+)\)/); if(!m) return null;
  const q=m[1].split(',').map(v=>parseFloat(v));
  return {r:q[0],g:q[1],b:q[2],a:q.length>3?q[3]:1};
}
function _lum(c){
  const f=v=>{ v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4); };
  return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b);
}
function _mix(fg,bg){ return {r:fg.r*fg.a+bg.r*(1-fg.a),g:fg.g*fg.a+bg.g*(1-fg.a),b:fg.b*fg.a+bg.b*(1-fg.a),a:1}; }
function _ratio(fg,bg){ const L1=_lum(fg), L2=_lum(bg); return (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05); }

(async()=>{
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844}});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
p.on('dialog',d=>d.accept());
await p.goto(APP); await p.waitForTimeout(900);
await p.addScriptTag({content:contrastFn});

/* ===== 1) بهتان خلفية البطاقة في النيون ===== */
const veil=await p.evaluate(async()=>{
  const out={};
  for(const t of ['neon','night','gold']){
    settings.theme=t; save(); applySettings();
    await new Promise(r=>setTimeout(r,220));
    out[t]=getComputedStyle(document.body).getPropertyValue('--card-veil').trim();
  }
  return out;
});
const alpha=s=>{ const m=String(s).match(/rgba?\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/); return m?parseFloat(m[1]):1; };
ok('النيون: البهتان بقى ٠.٨٤ (أخف من ٠.٩١)', Math.abs(alpha(veil.neon)-0.84)<0.001, veil.neon);
ok('الليلي سايب زي ما هو ٠.٩١', Math.abs(alpha(veil.night)-0.91)<0.001, veil.night);
ok('الستايلات الفاتحة لسه ٠.٦٠', Math.abs(alpha(veil.gold)-0.60)<0.001, veil.gold);

/* ===== 2) أزرار سرعة الحركة في النيون والليلي ===== */
const speeds=await p.evaluate(async()=>{
  const out={};
  for(const t of ['neon','night']){
    settings.theme=t; settings.led=true; settings.ledSpeed='fast';
    save(); applySettings(); applyLed();
    goView('Settings');
    document.querySelectorAll('.acc-card').forEach(c=>c.classList.toggle('open', c.dataset.acc==='behave'));
    await new Promise(r=>setTimeout(r,300));
    const box=document.getElementById('ledSpeeds');
    const parentBg=_rgb(getComputedStyle(box.closest('.panel')||document.body).backgroundColor);
    const btns=[...box.children].map(b=>{
      const cs=getComputedStyle(b);
      return {txt:b.textContent, on:b.classList.contains('active'), color:cs.color, bg:cs.backgroundColor,
              cls:b.className, style:b.getAttribute('style')||''};
    });
    out[t]={parentBg, btns};
  }
  return out;
});
for(const t of ['neon','night']){
  const s=speeds[t];
  const bad=s.btns.filter(b=>{
    const fg=_rgb(b.color), bg=_rgb(b.bg);
    if(!fg||!bg) return true;
    const realBg=_mix(bg, s.parentBg);
    return _ratio(_mix(fg,realBg), realBg) < 4.5;
  });
  ok(`أزرار سرعة الحركة واضحة في «${t==='neon'?'نيون':'ليلي'}»`, bad.length===0,
     bad.map(x=>x.txt+':'+x.color+'/'+x.bg).join(' | ') || 'كلها فوق ٤.٥:١');
  ok(`والزر الشغال محدَّد بلون واضح في «${t==='neon'?'نيون':'ليلي'}»`,
     s.btns.filter(b=>b.on).length===1 && !/^rgb\(255,\s*255,\s*255\)$/.test(s.btns.find(b=>b.on).bg),
     JSON.stringify(s.btns.find(b=>b.on)));
  const opaqueWhite=b=>{ const c=_rgb(b.bg); return c && c.a>0.5 && c.r>245 && c.g>245 && c.b>245; };
  ok(`أزرار سرعة الحركة مش بكلام أبيض على خلفية بيضاء (${t})`,
     !s.btns.some(b=>opaqueWhite(b) && /234,\s*252,\s*255|238,\s*240,\s*255/.test(b.color)),
     s.btns.filter(opaqueWhite).map(b=>b.txt).join(',')||'مفيش خلفية بيضاء');
}

/* ===== 3) أزرار «حدود النص» + المعاينة ===== */
const stroke=await p.evaluate(async()=>{
  const out={};
  for(const t of ['neon','night','gold']){
    settings.theme=t; settings.strokeW=0.8; save(); applySettings();
    goView('Settings');
    document.querySelectorAll('.acc-card').forEach(c=>c.classList.toggle('open', c.dataset.acc==='text'));
    await new Promise(r=>setTimeout(r,300));
    const row=document.getElementById('strokeRow');
    const panel=row.closest('.panel');
    const parentBg=_rgb(getComputedStyle(panel).backgroundColor);
    const chips=[...row.children].map(c=>{const cs=getComputedStyle(c);return {txt:c.textContent,on:c.classList.contains('active'),color:cs.color,bg:cs.backgroundColor};});
    const prev=getComputedStyle(document.getElementById('strokePreview'));
    out[t]={parentBg, chips, prevBg:prev.backgroundColor, prevImg:prev.backgroundImage, prevColor:prev.color};
  }
  return out;
});
for(const t of ['neon','night']){
  const s=stroke[t];
  const bad=s.chips.filter(c=>{
    const fg=_rgb(c.color), bg=_rgb(c.bg);
    if(!fg||!bg) return true;
    return _ratio(_mix(fg,_mix(bg,s.parentBg)), _mix(bg,s.parentBg)) < 4.5;
  });
  ok(`أزرار «حدود النص» واضحة في «${t==='neon'?'نيون':'ليلي'}»`, bad.length===0,
     bad.map(x=>x.txt+':'+x.color+'/'+x.bg).join(' | ') || 'كلها فوق ٤.٥:١');
}
ok('معاينة النص في النيون بقت على خلفية غامقة مش خضراء', !/11,\s*61,\s*46|20,\s*83,\s*45/.test(stroke.neon.prevImg), stroke.neon.prevImg.slice(0,60));
ok('ومعاينة الليلي كمان غامقة', /linear-gradient|rgb\(18, 19, 42\)/.test(stroke.night.prevImg), stroke.night.prevImg.slice(0,60));
ok('والستايلات الفاتحة معاينتها زي ما هي', /11,\s*61,\s*46/.test(stroke.gold.prevImg), stroke.gold.prevImg.slice(0,50));

/* ===== 4) اختيار السرعة بيسجّل فعلًا ===== */
const clickSpeed=await p.evaluate(async()=>{
  settings.theme='neon'; settings.led=true; save(); applySettings(); applyLed();
  goView('Settings');
  document.querySelectorAll('.acc-card').forEach(c=>c.classList.toggle('open', c.dataset.acc==='behave'));
  await new Promise(r=>setTimeout(r,250));
  const box=document.getElementById('ledSpeeds');
  box.children[2].click();
  await new Promise(r=>setTimeout(r,250));
  return {saved:settings.ledSpeed, on2:box.children[2].classList.contains('active'),
          on0:box.children[0].classList.contains('active'), ledDur:getComputedStyle(document.body).getPropertyValue('--led-dur').trim()};
});
ok('الضغط على زر سرعة بيسجّل الاختيار ويحدّده', clickSpeed.on2===true && clickSpeed.on0===false, clickSpeed.saved);

ok('مفيش أخطاء JS', errs.length===0, errs.slice(0,2).join(' | '));
console.log(`\nنتيجة: ${pass} نجح / ${fail} فشل`);
await b.close();
process.exit(fail?1:0);
})();
