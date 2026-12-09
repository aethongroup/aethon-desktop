import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
await p.setUserAgent(UA);await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang','ar');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2',timeout:20000});await wait(2000);
for(const app of ['packages','network','runtime','developer','accounts','marketplace']){
 await p.evaluate(a=>window.__omni.wm.openApp(a),app);await wait(1000);
 await p.screenshot({path:`/tmp/ar-${app}.png`});
 const r=await p.evaluate(()=>{const w=document.querySelector('.win:last-of-type')||document.body;const t=w.innerText.replace(/\s+/g,' ');const eng=(t.match(/\b[A-Za-z]{4,}\b/g)||[]);return {len:t.length,sample:t.slice(0,80),eng:[...new Set(eng)].slice(0,8)}});
 console.log(app,'len='+r.len,JSON.stringify(r.sample),'ENG:',JSON.stringify(r.eng));
 await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(x=>x.click()));await wait(300);
}
console.log('errs',errs.length,errs.slice(0,2));
await b.close();
