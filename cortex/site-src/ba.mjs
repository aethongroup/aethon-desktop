import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const U=process.env.U, out=process.env.O, lang=process.env.L||'en';
const p=await b.newPage(); await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true,deviceScaleFactor:1.4});
await p.evaluateOnNewDocument((l)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.homeScroll','"pages"')},lang);
await p.goto(U,{waitUntil:'networkidle2'}); await wait(2500); await p.screenshot({path:out}); await b.close();
