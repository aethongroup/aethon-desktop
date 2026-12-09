import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const L = process.argv[2] || 'en';
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 300, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.evaluateOnNewDocument((l) => {
  localStorage.clear(); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1');
  sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l);
  let cb = null;
  window.aethonDesktop = {
    updateCheck: async () => ({available:true, version:'5.81.0', url:'x', sha256:'y', file:'CORTEX-Setup-5.81.0.exe'}),
    updateApply: async () => { for (const pct of [12, 47, 88]) { if (cb) cb({pct}); await new Promise(r=>setTimeout(r, 500)); } if (cb) cb({pct:100}); await new Promise(r=>setTimeout(r, 500)); return {ok:true, restarting:true}; },
    onUpdateProgress: f => { cb = f; }
  };
}, L);
await p.goto('http://127.0.0.1:8899/?cb=u2' + L, {waitUntil:'networkidle2', timeout:45000});
await wait(2400);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(1800);
await p.evaluate(() => { const c = document.querySelector('#upd-card'); if (c) c.scrollIntoView({block:'center'}); });
await p.evaluate(() => document.querySelector('#upd-get') && document.querySelector('#upd-get').click());
await wait(900);
const chars = await p.evaluate(() => {
  const el = document.querySelector('#upd-line'); const node = el.firstChild; const t = el.textContent;
  const range = document.createRange(); const out = []; let u = 0;
  for (const c of [...t]) { range.setStart(node,u); range.setEnd(node,u+c.length); const b = range.getBoundingClientRect(); if (c.trim()) out.push(c+'@'+Math.round(b.x)); u += c.length; }
  return {text: t, coords: out.join(' ')};
});
console.log('MID300 ' + JSON.stringify(chars));
const mid = await p.evaluate(() => ({line: document.querySelector('#upd-line') && document.querySelector('#upd-line').textContent, barHidden: document.querySelector('#upd-bar') && document.querySelector('#upd-bar').hidden, width: document.querySelector('#upd-fill') && document.querySelector('#upd-fill').style.inlineSize}));
let clip = await p.evaluate(() => { const c = document.querySelector('#upd-card').getBoundingClientRect(); return {x: Math.max(0,c.x-8), y: Math.max(0,c.y-8), width: Math.min(360,c.width+16), height: c.height+16}; });
await p.screenshot({path: `/downloads/cortex-upd-${L}-downloading-300.png`, clip});
await wait(2600);
const endchars = await p.evaluate(() => {
  const el = document.querySelector('#upd-line'); const node = el.firstChild; const t = el.textContent;
  const range = document.createRange(); const out = []; let u = 0;
  for (const c of [...t]) { range.setStart(node,u); range.setEnd(node,u+c.length); const b = range.getBoundingClientRect(); if (c.trim()) out.push(c+'@'+Math.round(b.x)); u += c.length; }
  return {text: t, coords: out.join(' ')};
});
console.log('END300 ' + JSON.stringify(endchars));
const end = await p.evaluate(() => ({line: document.querySelector('#upd-line') && document.querySelector('#upd-line').textContent, buttons: [...document.querySelectorAll('#upd-card button')].map(b=>b.textContent.trim())}));
clip = await p.evaluate(() => { const c = document.querySelector('#upd-card').getBoundingClientRect(); return {x: Math.max(0,c.x-8), y: Math.max(0,c.y-8), width: Math.min(360,c.width+16), height: c.height+16}; });
await p.screenshot({path: `/downloads/cortex-upd-${L}-ready-300.png`, clip});
console.log(L, 'mid', JSON.stringify(mid), 'end', JSON.stringify(end));
await b.close();
