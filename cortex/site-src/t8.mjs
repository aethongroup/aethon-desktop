import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:390,height:800}); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,3000));
console.log(await p.evaluate(()=>{const r=document.querySelector('.home.os').getBoundingClientRect(); return [r.width,r.height,document.body.dataset.desk]}), e);
await b.close();
