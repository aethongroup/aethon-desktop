import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 300, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.evaluateOnNewDocument(() => {
  let cb = null;
  window.aethonDesktop = {
    updateCheck: async () => ({available: true, version: '5.81.0', url: 'x', sha256: 'y', file: 'CORTEX-Setup-5.81.0.exe'}),
    updateApply: async () => { if (cb) cb({pct: 47}); await new Promise(r => setTimeout(r, 60000)); return {ok: true}; },
    onUpdateProgress: f => { cb = f; }
  };
});
await p.goto('http://127.0.0.1:8899/?cb=dirbar', {waitUntil: 'networkidle2'});
await p.evaluate(() => {
  localStorage.setItem('omni.lang', 'ur');
  localStorage.setItem('aethon_splash_i', '0');
  localStorage.setItem('omni.welcome', '1');
  sessionStorage.setItem('omni.unlocked', '1');
});
await p.reload({waitUntil: 'networkidle2'});
await wait(2200);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(1600);
await p.evaluate(() => { const btn = document.querySelector('#upd-get'); if (btn) btn.click(); });
await wait(1200);
const geom = () => p.evaluate(() => {
  const bar = document.querySelector('#upd-bar').getBoundingClientRect();
  const fill = document.querySelector('#upd-fill').getBoundingClientRect();
  const line = document.querySelector('#upd-line');
  const btn = document.querySelector('#upd-get');
  return {
    dir: document.documentElement.dir || getComputedStyle(document.documentElement).direction,
    bar: {x: Math.round(bar.x), w: Math.round(bar.width)},
    fill: {x: Math.round(fill.x), w: Math.round(fill.width)},
    anchoredRight: Math.abs((bar.x + bar.width) - (fill.x + fill.width)) < 2,
    anchoredLeft: Math.abs(bar.x - fill.x) < 2,
    line: line ? line.textContent : null
  };
});
console.log('RTL ' + JSON.stringify(await geom()));
await p.evaluate(() => { const c = document.querySelector('#upd-card'); if (c) c.scrollIntoView({block: 'center'}); });
await wait(250);
const clip = await p.evaluate(() => { const r = document.querySelector('#upd-card').getBoundingClientRect(); return {x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(300, r.width + 16), height: r.height + 16}; });
await p.screenshot({path: '/downloads/cortex-card-ur-downloading-300.png', clip});
// switch the whole document to LTR mid-download and measure again
await p.evaluate(() => { document.documentElement.dir = 'ltr'; document.body.dir = 'ltr'; });
await wait(500);
console.log('LTR ' + JSON.stringify(await geom()));
await p.screenshot({path: '/downloads/cortex-card-ur-downloading-ltr-300.png', clip});
await b.close();
