import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
const t0=Date.now();
p.goto(process.env.BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
const rows=[];
for(let i=0;i<40;i++){
  await wait(40);
  try{
    const r=await p.evaluate(()=>{const el=document.getElementById('cortexopen');if(!el)return {s:'absent'};const cs=getComputedStyle(el);return {s:'present',o:+cs.opacity,v:cs.visibility};});
    rows.push({t:Date.now()-t0,...r});
  }catch(e){}
}
const first=rows.find(r=>r.s==='present');
const hidden=rows.find(r=>r.s==='present'&&r.v==='hidden');
const absent=rows.find(r=>r.s==='absent'&&r.t>300);
console.log('first painted overlay at', first?first.t:'-','ms, opacity', first?first.o:'-');
console.log('opacity at 700/800/900/1000ms:', rows.filter(r=>[700,800,900,1000].some(x=>Math.abs(r.t-x)<45)).map(r=>r.t+':'+(r.o??'-')).join(' '));
console.log('visibility hidden at', hidden?hidden.t:'-','ms | node absent at', absent?absent.t:'-','ms');
await b.close();
