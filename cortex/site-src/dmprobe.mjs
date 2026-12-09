import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-gpu','--app=http://127.0.0.1:8899/dmprobe.html']});
await new Promise(r=>setTimeout(r,2500));
const pages = await b.pages();
for (const p of pages){ try{ console.log(p.url(), await p.evaluate(()=>JSON.stringify({standalone:matchMedia('(display-mode: standalone)').matches, full:matchMedia('(display-mode: fullscreen)').matches, min:matchMedia('(display-mode: minimal-ui)').matches, browser:matchMedia('(display-mode: browser)').matches, ua:navigator.userAgent.slice(0,60)}))); }catch(e){console.log('err',e.message)} }
await b.close();
