import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const L = process.argv[2] || 'en';
const MODE = process.argv[3] || 'available';
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.evaluateOnNewDocument((l, mode) => {
  localStorage.clear();
  localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1');
  sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l);
  // Stub of the desktop shell bridge, exactly the shape preload.js exposes.
  let progressCb = null;
  window.aethonDesktop = {
    updateCheck: async () => mode === 'none' ? {available:false, current:'5.81.0', latest:'5.81.0'}
      : mode === 'offline' ? {available:false, offline:true, error:'socket hang up'}
      : {available:true, version:'5.81.0', url:'x', sha256:'y', file:'CORTEX-Setup-5.81.0.exe'},
    updateApply: async () => { if (progressCb) { progressCb({pct: 42}); await new Promise(r=>setTimeout(r,400)); progressCb({pct:100}); } return {ok:true, restarting:true}; },
    onUpdateProgress: cb => { progressCb = cb; }
  };
}, L, MODE);
await p.goto('http://127.0.0.1:8899/?cb=upd' + L + MODE, {waitUntil:'networkidle2', timeout:45000});
await wait(2400);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(2200);
const info = await p.evaluate(() => {
  const card = document.querySelector('#upd-card');
  if (!card) return {found: false};
  card.scrollIntoView({block: 'center'});
  const line = document.querySelector('#upd-line');
  return {found: true, line: line ? line.textContent : '', dir: getComputedStyle(document.documentElement).direction,
          buttons: [...card.querySelectorAll('button')].map(b => b.textContent.trim())};
});
await wait(400);
if (info.found) {
  const clip = await p.evaluate(() => { const c = document.querySelector('#upd-card').getBoundingClientRect(); return {x: Math.max(0,c.x-8), y: Math.max(0,c.y-8), width: Math.min(360,c.width+16), height: c.height+16}; });
  await p.screenshot({path: `/downloads/cortex-upd-${L}-${MODE}-360.png`, clip});
}
console.log(L, MODE, JSON.stringify(info));
await b.close();
