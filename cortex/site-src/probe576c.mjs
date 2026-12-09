import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://localhost:8899';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto(BASE+'/?lang=en&cb='+Date.now(),{waitUntil:'networkidle2',timeout:45000});
await wait(2600);
const apps=await p.evaluate(()=>Object.keys(window.__omni.APPS).filter(a=>a!=='home'));
for(const app of apps){
  await p.evaluate(a=>window.__omni.wm.openApp(a),app);
  await wait(650);
  if(app==='accounts'){
    const d=await p.evaluate(()=>{
      const i=document.querySelector('#di-email'); if(!i) return {none:true};
      const chain=[]; let e=i;
      while(e && chain.length<9){const r=e.getBoundingClientRect();chain.push(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.className?'.'+String(e.className).split(' ').join('.'):'')+' w='+Math.round(r.width));e=e.parentElement;}
      const w=i.closest('.window');
      return {chain, win: w?Math.round(w.getBoundingClientRect().width):null, winCls: w?w.className:null, ui:document.body.dataset.ui, cols:getComputedStyle(i.closest('.grid-2')).gridTemplateColumns};
    });
    console.log(JSON.stringify(d,null,0));
  }
  await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(x=>x.click()));
  await wait(350);
}
await b.close();
