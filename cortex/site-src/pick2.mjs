import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
const dialogs=[]; p.on('dialog',async d=>{dialogs.push(d.message().slice(0,90)); await d.dismiss();});
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,1200));
const open=async()=>{ await p.evaluate(()=>{const e=[...document.querySelectorAll('button,a,div')].find(x=>/^Files$/i.test((x.textContent||'').trim())&&x.getBoundingClientRect().width>20); e&&e.click();}); await new Promise(r=>setTimeout(r,500));
  await p.evaluate(()=>{const c=[...document.querySelectorAll('button.chip')].find(x=>/Device storage/i.test(x.textContent||'')); c&&c.click();}); await new Promise(r=>setTimeout(r,400)); };
await open();
// 1. cancel: fire change with no files
const before=await p.evaluate(()=>document.querySelectorAll('button.chip[data-mode]').length);
await p.evaluate(()=>{const i=document.querySelector('#f-pickin'); i.dispatchEvent(new Event('change'));});
await new Promise(r=>setTimeout(r,400));
const afterCancel=await p.evaluate(()=>({still:!!document.querySelector('#f-pickin'), files:JSON.parse(localStorage.getItem('omni.files')||'[]').length}));
console.log('cancel:', JSON.stringify(afterCancel), 'dialogs:', dialogs.length);
// 2. oversize binary
await open(); const inp=await p.$('#f-pickin'); await inp.uploadFile('/tmp/big.bin'); await new Promise(r=>setTimeout(r,1200));
console.log('after big.bin dialogs:', JSON.stringify(dialogs));
// 3. long text
await open(); const inp2=await p.$('#f-pickin'); await inp2.uploadFile('/tmp/big.txt'); await new Promise(r=>setTimeout(r,1500));
console.log('after big.txt dialogs:', JSON.stringify(dialogs));
await b.close();
