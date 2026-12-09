// Permanent test: a string that lives in a host-injected script does not exist in a packaged app.
// Loads the app with every request to the shared host aborted and asserts the legal row still reads
// in the app's own language. Run it after any change to the legal row or the shared script tag.
import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.evaluateOnNewDocument(()=>{Object.defineProperty(navigator,'language',{get:()=>'ar-EG'});Object.defineProperty(navigator,'languages',{get:()=>['ar-EG']});});
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.setRequestInterception(true);
p.on('request',r=>{ if(/datumhq\.pages\.dev/.test(r.url())) return r.abort(); r.continue().catch(()=>{}); });
await p.goto('http://localhost:8899/?cb='+Math.random(),{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,2500));
const out=await p.evaluate(()=>{
  const slots=[...document.querySelectorAll('[data-datum-legal]')].map(e=>({attr:e.dataset.datumLegal,text:(e.textContent||'').trim().slice(0,80)}));
  return {slots, dir:document.documentElement.dir, lang:document.documentElement.lang, script:typeof window.DatumAccount};
});
const slot = out.slots[0] || { text: '' };
const ok = out.script === 'undefined' && /[\u0600-\u06FF]/.test(slot.text) && out.dir === 'rtl';
console.log((ok ? 'PASS' : 'FAIL') + ' | host script absent (' + out.script + '), legal row: ' + JSON.stringify(slot.text) + ', dir ' + out.dir);
await b.close();
process.exit(ok ? 0 : 1);
