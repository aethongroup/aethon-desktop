import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); localStorage.removeItem('omni.intro'); });
await p.goto('http://127.0.0.1:8765/', { waitUntil: 'networkidle2' }); await wait(2200);
await p.evaluate(() => { const btn=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='はじめる'); if(btn) btn.click(); }); await wait(1200);
await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(2500);
const out = await p.evaluate(() => {
  const w=[...document.querySelectorAll('.window')].pop();
  const h=[...w.querySelectorAll('*')].find(e=>e.children.length===0 && e.textContent.trim().length>2 && e.textContent.trim().startsWith('\u3088\u304f\u4f7f\u3046'));
  if(!h) return 'heading not found';
  const box=h.parentElement;
  return box.outerHTML.replace(/\s+/g,' ').slice(0,900);
});
console.log(out);
await b.close();
