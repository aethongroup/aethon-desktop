import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 300, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.evaluateOnNewDocument(() => {
  localStorage.clear(); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1');
  sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ar');
  window.aethonDesktop = { updateCheck: async () => ({available:true, version:'5.81.0', url:'x', sha256:'y', file:'CORTEX-Setup-5.81.0.exe'}), updateApply: async () => ({ok:true}), onUpdateProgress: () => {} };
});
await p.goto('http://127.0.0.1:8899/?cb=av300', {waitUntil:'networkidle2', timeout:45000});
await wait(2400);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(1800);
const r = await p.evaluate(() => {
  const el = document.querySelector('#upd-line'); const node = el.firstChild; const t = el.textContent;
  const range = document.createRange(); const out = []; let u = 0;
  for (const c of [...t]) { range.setStart(node,u); range.setEnd(node,u+c.length); const b = range.getBoundingClientRect(); if (c.trim()) out.push(c+'@'+Math.round(b.x)); u += c.length; }
  const card = document.querySelector('#upd-card').getBoundingClientRect();
  return {text: t, coords: out.join(' '), cardW: Math.round(card.width), cardH: Math.round(card.height), overflow: el.scrollWidth > el.clientWidth};
});
console.log('AVAIL300 ' + JSON.stringify(r));
await p.evaluate(() => { const c = document.querySelector('#upd-card'); if (c) c.scrollIntoView({block:'center'}); });
const clip = await p.evaluate(() => { const c = document.querySelector('#upd-card').getBoundingClientRect(); return {x: Math.max(0,c.x-8), y: Math.max(0,c.y-8), width: Math.min(300,c.width+16), height: c.height+16}; });
await p.screenshot({path: '/downloads/cortex-upd-ar-available-300.png', clip});
await b.close();
