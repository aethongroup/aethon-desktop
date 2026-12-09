import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); localStorage.removeItem('omni.intro'); });
await p.goto('https://cortex-datum.pages.dev/?cb=headcheck', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
for (const app of ['creator','packages','settings']) {
  await p.evaluate(a => window.__omni.wm.openApp(a), app);
  await wait(1400);
  const r = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const tb = w.querySelector('.titlebar');
    const cl = w.querySelector('.w-close');
    const rr = e => { if (!e) return null; const b = e.getBoundingClientRect(); const c = getComputedStyle(e); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), disp: c.display, vis: c.visibility, op: c.opacity, bg: c.backgroundColor, z: c.zIndex }; };
    const before = getComputedStyle(w, '::before');
    return { cls: w.className, tb: rr(tb), close: rr(cl), beforeH: before.height, beforeZ: before.zIndex, beforeContent: before.content };
  });
  console.log(app, JSON.stringify(r));
  await p.screenshot({ path: '/downloads/top-' + app + '-360.png' });
  await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const c = w.querySelector('.w-close'); if (c) c.click(); });
  await wait(800);
}
await b.close();
