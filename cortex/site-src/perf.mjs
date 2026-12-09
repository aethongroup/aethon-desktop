import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U=process.env.U; const N=+process.env.N||3;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const med=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const cold=[],open=[],back=[],sw=[];
for(let i=0;i<N;i++){
 const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 const c=await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate',{rate:4}); await c.send('Network.enable'); await c.send('Network.setCacheDisabled',{cacheDisabled:true});
 await c.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:1.5e6/8*8,uploadThroughput:1e6,connectionType:'cellular4g'});
 await p.evaluateOnNewDocument(()=>{window.__t0=performance.now();new MutationObserver(()=>{if(!window.__home&&document.querySelectorAll('.app-icon').length>5){const r=document.querySelector('.app-icon').getBoundingClientRect();window.__home=performance.now();}}).observe(document,{childList:true,subtree:true});});
 await p.goto(U+(U.includes('?')?'&':'?')+'x='+Math.random(),{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.__home,{timeout:30000});
 cold.push(Math.round(await p.evaluate(()=>window.__home)));
 await wait(6000);
 const m=await p.evaluate(async()=>{
  const nextDone=async(sel)=>{const t=performance.now();for(let k=0;k<400;k++){await new Promise(r=>requestAnimationFrame(r));const w=document.querySelector(sel);if(w&&w.getAnimations({subtree:true}).every(a=>a.playState!=='running'))break;}return performance.now()-t};
  const O=[],B=[];
  for(const id of ['notes','settings','files']){
   const t=performance.now(); window.__omni.wm.openApp(id); const d=await nextDone('.window.focus'); O.push(performance.now()-t);
   const t2=performance.now(); window.__omni.wm.closeFocused&&0; document.querySelector('.window.focus .w-close').click(); await new Promise(r=>requestAnimationFrame(r)); await new Promise(r=>requestAnimationFrame(r)); B.push(performance.now()-t2);
  }
  return {O,B};});
 open.push(...m.O); back.push(...m.B);
 await ctx.close();}
console.log(JSON.stringify({url:U,coldHomeMs:cold,coldMedian:med(cold),openMedian:Math.round(med(open)),backMedian:Math.round(med(back))}));
await b.close();
