// LUCID UI check: run `W=576 H=1280 node cdp.js <url> ./audit.js` (cdp.js launches headless Chrome). Prints only problems unless all ok.
// scroll audit: for each viewport, open each surface and check every scroll container reaches its end & content not clipped
module.exports=async({ev,send,sleep,shot})=>{
 const all=[[576,1280],[360,640],[800,360],[1100,780],[380,520],[1366,768]];const sizes=process.env.SZ?all.slice(+process.env.SZ.split(',')[0],+process.env.SZ.split(',')[1]):all;
 const out=[];
 for(const [w,h] of sizes){
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<700});
  await sleep(500);
  const surfaces={
   home:`0`,
   settings:`document.getElementById('settingsBtn').click()`,
   plans:`document.getElementById('planBtn').click()`,
   models:`document.getElementById('modelChip').click()`,
   perms:`document.getElementById('settingsBtn').click();setTimeout(()=>document.querySelector('[data-tab=device]').click(),50)`,
   voice:`document.getElementById('micBtn').click()`
  };
  for(const [name,act] of Object.entries(surfaces)){
   await ev(`location.reload()`);await sleep(3300);
   if(name!=='home'){
     if(w<900) await ev(`document.getElementById('menuBtn').click()`),await sleep(400);
     if(name==='voice') await ev(`document.getElementById('voiceBtn')&&0`);
     await ev(act);await sleep(600);
   }
   const r=await ev(`(()=>{const res=[];const vh=innerHeight;
    document.querySelectorAll('*').forEach(e=>{const cs=getComputedStyle(e);if(!e.offsetParent&&cs.position!=='fixed')return;
     if(e.scrollHeight>e.clientHeight+2){const oy=cs.overflowY; const ok=/auto|scroll/.test(oy);
      if(!ok&&e.clientHeight>0&&(oy==='hidden'||oy==='clip')&&e.scrollHeight-e.clientHeight>4) res.push('CLIPPED '+e.tagName+(e.id||e.className)+' sh'+e.scrollHeight+' ch'+e.clientHeight);
      else if(ok){const t=e.scrollTop;e.scrollTop=1e6;const end=e.scrollTop+e.clientHeight>=e.scrollHeight-2;e.scrollTop=t;if(!end)res.push('NOSCROLL '+(e.id||e.className));}}});
    // visible-ness: bottom-most interactive controls in view
    const dh=document.documentElement;if(dh.scrollWidth>innerWidth+2)res.push('HSCROLL '+dh.scrollWidth);
    const cp=document.getElementById('composer');if(cp){const b=cp.getBoundingClientRect();if(b.bottom>innerHeight+1||b.top<0)res.push('COMPOSER OFFSCREEN');}
    const pc=document.querySelector('[data-panel=device]');if(pc&&!pc.hidden&&!/Microphone|الميكروفون/.test(pc.innerText))res.push('PERMS EMPTY');
    return res.join(' | ')})()`);
   out.push(`${w}x${h} ${name}: ${r||'ok'}`);
   if(name==='settings'||name==='plans'||name==='perms')await ev(`document.querySelectorAll('.modal').forEach(m=>m.hidden=true)`);
  }
 }
 const bad=out.filter(x=>!/: ok$/.test(x));console.log(out.join('\n'));console.log(bad.length?'FAIL '+bad.length:'ALL OK');process.exitCode=bad.length?1:0;
};
