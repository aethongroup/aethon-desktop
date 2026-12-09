import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
// state: cold start, first open of each app (omni.intro cleared), lang ja
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); });
const t0 = Date.now();
await p.goto('http://127.0.0.1:8899/?cb=overtim', { waitUntil: 'domcontentloaded', timeout: 45000 });
await p.waitForFunction(() => !!window.__omni, { timeout: 30000 });
const bootMs = Date.now() - t0;
// 1. no tap: how long until the app is clear
const r1 = await p.evaluate(async () => {
  const t = performance.now();
  window.__omni.wm.openApp('settings');
  await new Promise(res => { const i = setInterval(() => { if (!document.querySelector('.overture')) { clearInterval(i); res(); } }, 16); });
  return Math.round(performance.now() - t);
});
// 2. tap at 250ms skips it
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const c=w.querySelector('.w-close'); if(c) c.click(); });
await wait(600);
const r2 = await p.evaluate(async () => {
  const t = performance.now();
  window.__omni.wm.openApp('notes');
  await new Promise(r => setTimeout(r, 250));
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  const at = performance.now();
  await new Promise(res => { const i = setInterval(() => { if (!document.querySelector('.overture')) { clearInterval(i); res(); } }, 16); });
  return { tappedAt: Math.round(at - t), goneAt: Math.round(performance.now() - t) };
});
// 3. deep link must not show one at all
const r3 = await p.evaluate(() => {
  window.__omni.wm.openApp('browser', { params: { address: 'cortex://plaza' } });
  return !!document.querySelector('.overture');
});
console.log(JSON.stringify({ bootToApiMs: bootMs, firstOpenNoTapMs: r1, tapSkip: r2, overtureOnDeepLink: r3 }));
await b.close();
