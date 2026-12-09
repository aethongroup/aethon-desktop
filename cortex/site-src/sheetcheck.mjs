import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); localStorage.removeItem('omni.intro'); });
await p.goto('https://cortex-datum.pages.dev/?cb=sheetcheck', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
const out = [];
for (const app of ['packages','marketplace','creator','notes']) {
  const ok = await p.evaluate(a => { try { window.__omni.wm.openApp(a); return true; } catch (e) { return false; } }, app);
  if (!ok) { out.push([app,'no open']); continue; }
  await wait(1200);
  const r = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const body = w.querySelector('.w-body');
    body.scrollTop = 120;
    const sheet = document.querySelector('.window.sheet') || w;
    const scrim = getComputedStyle(sheet, '::before');
    const els = document.elementsFromPoint(30, 20).slice(0, 4).map(e => (e.className || e.tagName).toString().slice(0, 26));
    return { scrolled: body.scrollTop, scrimH: scrim.height, scrimZ: scrim.zIndex, stack: els };
  });
  out.push([app, JSON.stringify(r)]);
  await p.screenshot({ path: '/downloads/sheet-' + app + '-360.png' });
  await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const c = w.querySelector('.w-close'); if (c) c.click(); });
  await wait(700);
}
console.log(out.map(o => o.join(' :: ')).join('\n'));
await b.close();
