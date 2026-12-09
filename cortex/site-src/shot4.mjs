import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const LANG = process.argv[2] || 'ru';
const W = parseInt(process.argv[3] || '320', 10);
const BASE = process.argv[4] || 'https://cortex-datum.pages.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: W, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(l => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang',l); localStorage.removeItem('omni.intro'); }, LANG);
await p.goto(BASE + '?cb=w' + LANG + W, { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(1800);
const r = await p.evaluate(() => {
  const el = document.querySelector('.wall-grid');
  if (!el) return 'no wall-grid';
  el.scrollIntoView({ block: 'center' });
  const w=[...document.querySelectorAll('.window')].pop();
  const wb=w.getBoundingClientRect();
  let over=0;
  for (const c of w.querySelectorAll('*')) { const b=c.getBoundingClientRect(); if (b.width && (b.right>wb.right+1.5||b.left<wb.left-1.5)) over++; }
  return JSON.stringify({ over, labels: [...el.querySelectorAll('span')].slice(0,4).map(s=>s.textContent) });
});
await wait(700);
console.log('wall-grid:', r);
await p.screenshot({ path: '/downloads/cortex-hy-' + LANG + '-' + W + '-themes.png' });
await b.close();
