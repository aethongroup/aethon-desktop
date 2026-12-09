import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'networkidle2'});
await new Promise(r=>setTimeout(r,1500));
const clicked=await p.evaluate(()=>{const els=[...document.querySelectorAll('button,a,div')].filter(e=>/^Files$/i.test((e.textContent||'').trim())&&e.getBoundingClientRect().width>20); if(!els.length) return false; els[0].click(); return true;});
await new Promise(r=>setTimeout(r,800));
const tab=await p.evaluate(()=>{const b=[...document.querySelectorAll('button.chip')].find(x=>/Device storage/i.test(x.textContent||'')); if(!b) return false; b.click(); return true;});
await new Promise(r=>setTimeout(r,500));
const hasInput=await p.$('#f-pickin');
if(hasInput){ await hasInput.uploadFile('/tmp/sample.txt'); await new Promise(r=>setTimeout(r,900)); }
const res=await p.evaluate(()=>{const files=JSON.parse(localStorage.getItem('omni.files')||'[]'); const s=JSON.stringify(files); return {tabs:document.querySelectorAll('button.chip[data-mode]').length, imported:/sample\.txt/.test(s), body:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,90)};});
console.log(JSON.stringify({clicked,tab,hasInput:!!hasInput,...res}));
await b.close();
