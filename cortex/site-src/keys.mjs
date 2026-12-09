import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{localStorage.setItem('aethon_splash_i','0');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'});await new Promise(r=>setTimeout(r,1500));
console.log(await p.evaluate(()=>Object.keys(window.__omni.APPS).join(',')));
await b.close();
