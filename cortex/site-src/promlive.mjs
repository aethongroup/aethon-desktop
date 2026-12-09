import puppeteer from 'puppeteer-core';
const URL_=process.argv[2]||'https://cortex-datum.pages.dev/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
try { await p.emulateNetworkConditions({offline:false,latency:300,download:300*1024/8,upload:300*1024/8}); } catch(e) { console.log('no throttle:',e.message.slice(0,60)); }
await p.goto(URL_+'?cb='+Date.now(),{waitUntil:'domcontentloaded'});
const samples=[];
for (let i=0;i<40;i++){
  await new Promise(r=>setTimeout(r,200));
  const s=await p.evaluate(()=>{const c=document.getElementById('cortexboot'); if(!c) return null; const ds=[...c.querySelectorAll('*')];
    const prom=ds.filter(d=>{const s=getComputedStyle(d); const m=s.transform; return (s.willChange&&s.willChange!=='auto')||s.perspective!=='none'||s.transformStyle!=='flat'||(m&&m!=='none'&&m.split(',').length>=16);});
    return {kids:ds.length, promoted:prom.length, what:prom.slice(0,6).map(d=>d.tagName+(d.id?'#'+d.id:'')+'['+(getComputedStyle(d).willChange||'')+'|'+(getComputedStyle(d).transformStyle||'')+'|'+(getComputedStyle(d).perspective||'')+']')};});
  if(s) samples.push(s); else if(samples.length) break;
}
console.log('samples:',samples.length,'| promoted counts:',samples.map(s=>s.promoted).join(','));
if(samples.length) console.log('worst sample:',JSON.stringify(samples.sort((a,b)=>b.promoted-a.promoted)[0]));
await b.close();
