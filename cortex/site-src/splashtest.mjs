import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
const reqs=[]; p.on('request',r=>reqs.push(r.url().split('/').pop()));
await p.goto('http://localhost:8899/__splash-test.html',{waitUntil:'networkidle2',timeout:30000});
await new Promise(r=>setTimeout(r,900));
const st=await p.evaluate(()=>{
  const o=[...document.querySelectorAll('div')].find(d=>(getComputedStyle(d).backgroundImage||'').startsWith('url("data:image/webp'));
  const all=[...document.querySelectorAll('div')].filter(d=>(getComputedStyle(d).backgroundImage||'').includes('url('));
  return {overlay:!!document.querySelector('div[style*="position:absolute"][style*="inset:0"]'), markInline:!!o,
    marks:all.map(d=>(getComputedStyle(d).backgroundImage||'').slice(0,40)), preload:!!document.querySelector('link[data-ae-splash-preload]')};
});
await p.screenshot({path:'/tmp/splash-test.png'});
console.log(JSON.stringify(st),'icon-512 requested:',reqs.includes('icon-512.png'),'requests:',reqs.filter(u=>/icon|png|webp/.test(u)));
await b.close();
