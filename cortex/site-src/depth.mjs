import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2',timeout:20000});await wait(1600);
for(const app of ['world','market','store','creator','identity','tv']){
 await p.evaluate(a=>window.__omni.wm.openApp(a),app);await wait(900);
 const t=await p.evaluate(()=>{const w=[...document.querySelectorAll('.window')].pop()||document.body;return w.innerText.replace(/\s+/g,' ').slice(0,320)});
 console.log('##',app,'|',t);
 await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(x=>x.click()));await wait(200);
}
await b.close();
