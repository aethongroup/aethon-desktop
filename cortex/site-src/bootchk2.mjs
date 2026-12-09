import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); const errs=[];
p.on('pageerror',e=>errs.push('PAGEERROR '+e.message.slice(0,160)));
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,4000));
console.log(JSON.stringify(await p.evaluate(()=>({
  boot: !!document.getElementById('cortexboot'),
  bodyKids: [...document.body.children].map(e=>e.tagName+'#'+(e.id||'')+'.'+(e.className||'').toString().slice(0,24)),
  session: Object.keys(sessionStorage||{}).slice(0,6),
  hasOpenFn: typeof window.cortexOpen
}))));
console.log('errs',errs.slice(0,3));
await b.close();
