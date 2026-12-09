import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for (const [n,w,h,u] of [['phone',390,800,'/?desktop=orbit'],['tv',1280,720,'/?tv=1']]) {
 const p = await b.newPage(); await p.setViewport({width:w,height:h}); const e=[]; p.on('pageerror',x=>e.push(x.message));
 await p.goto('http://localhost:8765'+u,{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,1200));
 console.log(n, await p.evaluate(()=>document.body.dataset.ui+'/'+document.body.dataset.desk), e); await p.close(); }
await b.close();
