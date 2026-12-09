import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function one(name,delay,mode){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/p14-'+name+'-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const reqs=[]; p.on('request',r=>{const u=r.url(); if(/cortex-mark|icon-splash|cortex-open/.test(u)) reqs.push(u.split('/').pop());});
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
  await p.setCacheEnabled(false);
  await p.setRequestInterception(true);
  p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(delay); if(r.url().includes('cortex-mark.png')) await wait(2500); r.continue().catch(()=>{}); });
  const nav=p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
  let st=null;
  for(let i=0;i<60;i++){ try{ st=await p.evaluate(async(mode)=>{
    const now=()=>performance.now();
    if(mode==='mark'){ while(now()<1200) await new Promise(r=>setTimeout(r,20)); }
    const o=document.getElementById('cortexopen');
    const cs=o?getComputedStyle(o):null;
    const layers=o?[...o.querySelectorAll('div')].map(d=>getComputedStyle(d).backgroundImage||'').filter(v=>v.includes('url(')):[];
    return {at:Math.round(now()),overlay:!!o,op:cs?cs.opacity:null,vis:cs?cs.visibility:null,
      inlineMark:layers.some(v=>v.includes('data:image/webp')), fileMark:layers.some(v=>v.includes('cortex-mark.png'))};
  },mode); break; }catch(e){ if(i===59) throw e; await wait(80);} }
  console.log(name, JSON.stringify(st), 'requests:', JSON.stringify([...new Set(reqs)]));
  await nav; await b.close();
}
await one('while-file-in-flight','6000','mark');
await b.close();
