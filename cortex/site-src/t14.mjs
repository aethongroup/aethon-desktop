import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:360,height:780,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{ new MutationObserver(()=>{ const x=document.getElementById('boot'); if(x&&x.classList.contains('done')&&!window.__d){window.__d=performance.now();} }).observe(document,{subtree:true,attributes:true,childList:true}); });
await p.goto('http://localhost:8765/'); await new Promise(r=>setTimeout(r,3000));
console.log('boot done at ms', await p.evaluate(()=>window.__d)); await b.close();
