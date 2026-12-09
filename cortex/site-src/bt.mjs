import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.homeScroll','"pages"')});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
console.log(JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.bottom>innerHeight-30&&r.height<40&&r.width>200&&s.display!=='none'}).map(e=>e.tagName+'#'+e.id+'.'+e.className+' '+JSON.stringify(e.getBoundingClientRect().toJSON()))))); await b.close();
