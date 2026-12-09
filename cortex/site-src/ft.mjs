import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--allow-file-access-from-files'] });
const p = await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message)); await p.setViewport({width:390,height:800,isMobile:true,hasTouch:true});
await p.goto('file:///downloads/omniverse/omniverse.html'); await new Promise(r=>setTimeout(r,3500));
console.log(await p.evaluate(()=>({icons:document.querySelectorAll('.app-icon').length, sw: 'serviceWorker' in navigator})), JSON.stringify(e));
await p.screenshot({path:'/downloads/omniverse/single.png'}); await b.close();
