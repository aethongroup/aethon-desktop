import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:390,height:800}); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.evaluateOnNewDocument(()=>{ window.__omniSharePending={url:'',text:'look https://example.org/a',title:'Ex'}; });
await p.goto('http://localhost:8765/',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,2500));
console.log(await p.evaluate(()=>[localStorage.getItem('omni.pinSites'), typeof window.__omniSharePending]));
await p.evaluate(()=>window.dispatchEvent(new CustomEvent('omni-share',{detail:{url:'https://news.ycombinator.com',text:'',title:''}}))); await new Promise(r=>setTimeout(r,500));
console.log(await p.evaluate(()=>[JSON.parse(localStorage.getItem('omni.pinSites')).length, document.querySelectorAll('.site-pin').length]), e);
await b.close();
