import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader'] });
const wait=ms=>new Promise(r=>setTimeout(r,ms));
for (const th of ['frost','glass']) { const p = await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message));
 await p.setViewport({width:576,height:1000,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument(th=>localStorage.setItem('omni.theme',JSON.stringify(th)),th);
 await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'domcontentloaded'}); await wait(900); await p.screenshot({path:`/tmp/lm/spl-${th}.png`}); await wait(2500);
 console.log(th, await p.evaluate(()=>document.querySelectorAll('.app-icon').length), JSON.stringify(e)); await p.close(); }
await b.close();
