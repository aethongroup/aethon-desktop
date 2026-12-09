import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','es'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2500);
const clicked = await p.evaluate(() => { const btn=[...document.querySelectorAll('button')].find(x=>/^(Entrar|Step in|ادخل|Enter)$/.test(x.textContent.trim())); if(btn){btn.click(); return true;} return false; });
await wait(1200);
await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(3000);
await p.screenshot({ path: '/downloads/cortex-589-settings-es-top.png' });
const info = await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  const cands = [...w.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40);
  const box = cands.sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];
  return { lock: clickedLock(), scrollers: cands.length, cls: box ? box.className : null, sh: box ? box.scrollHeight : 0, ch: box ? box.clientHeight : 0 };
  function clickedLock(){ return !!document.querySelector('.lock') || /Entrar/.test(document.body.innerText.slice(0,200)); }
});
console.log('lock button clicked:', clicked, JSON.stringify(info));
await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  const cands = [...w.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40);
  const box = cands.sort((a,b)=>b.scrollHeight-a.scrollHeight)[0];
  if (box) box.scrollTop = box.scrollHeight;
});
await wait(1200);
await p.screenshot({ path: '/downloads/cortex-589-settings-es-bottom.png' });
console.log('overflow px:', await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
await b.close();
