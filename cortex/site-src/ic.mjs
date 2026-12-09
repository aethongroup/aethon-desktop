import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.homeScroll','"pages"')});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
console.log(JSON.stringify(await p.evaluate(()=>({icons:document.querySelectorAll('.app-icon').length,pages:document.querySelectorAll('.pg-page').length,per:[...document.querySelectorAll('.pg-page')].map(x=>x.querySelectorAll('.app-icon').length)})))); await b.close();
