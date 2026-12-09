import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ar'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1500);
await p.evaluate(() => window.__omni.wm.openApp('browser')); await wait(1000);
console.log(await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  const hits = [];
  const walker = document.createTreeWalker(w, NodeFilter.SHOW_TEXT); let n;
  while ((n = walker.nextNode())) { const t=(n.textContent||'').trim(); if (t === 'home' || t === 'Home') { let el=n.parentElement, path=[]; while (el && path.length<4){ path.push(el.tagName + (el.className?'.'+String(el.className).split(' ')[0]:'')); el=el.parentElement; } hits.push(path.join(' < ')); } }
  return hits;
}));
await b.close();
