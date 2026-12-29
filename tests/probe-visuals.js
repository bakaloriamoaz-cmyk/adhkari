const {chromium}=require('playwright');
const path = require('path');
const os = require('os');
const URL = 'file://' + path.join(__dirname, '..', 'adhkar-app', 'www', 'index.html');
/* أداة لقطات يدوية (مش جزء من run.sh): الصور بتطلع في مجلد مؤقت */
const OUT = process.env.SHOT_DIR || os.tmpdir();
(async()=>{
const b=await chromium.launch();
const shot=async(vp,name,setup)=>{
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:2});
  const p=await ctx.newPage();
  await p.goto(URL);await p.waitForTimeout(900);
  if(setup) await p.evaluate(setup);
  await p.waitForTimeout(700);
  await p.screenshot({path:path.join(OUT, `v11_${name}.png`)});
  const m=await p.evaluate(()=>{
    const g=s=>{const el=document.querySelector(s);if(!el)return null;const r=el.getBoundingClientRect(),cs=getComputedStyle(el);
      return {w:Math.round(r.width),h:Math.round(r.height),fs:cs.fontSize};};
    return {topbar:g('.topbar'),word:g('.logo-word'),ring:g('.ring'),num:g('.ring-num b'),tag:g('.card-tag'),chip:g('.group-chip.active')};
  });
  console.log(vp.width+'x'+vp.height,name,JSON.stringify(m));
  await ctx.close();
};
await shot({width:390,height:844},'phone_neon',()=>{settings.theme='neon';settings.led=true;save();applySettings();});
await shot({width:768,height:1024},'tablet_neon',()=>{settings.theme='neon';settings.led=true;save();applySettings();});
// الزر العائم + الذكر الطويل
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
const p=await ctx.newPage();
await p.goto(URL);await p.waitForTimeout(900);
const fl=await p.evaluate(()=>{
  switchGroup('أذكار المساء');
  const cur=viewList[0];
  done=1;setCount(0,1);current=0;render();
  floatState.visible=true;floatState.x=250;floatState.y=430;saveFloat();showFloat();updateFloat();
  return {group:currentGroup,curCount:cur.count,wrongCount:adhkar[0].count,done,
    shown:document.getElementById('floatNum').textContent,expected:Math.max(0,Math.max(1,cur.count|0)-done)};
});
console.log('float:',JSON.stringify(fl));
await p.screenshot({path:path.join(OUT, 'v11_float.png')});
await b.close();})();
