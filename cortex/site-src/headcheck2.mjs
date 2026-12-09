import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ja'); localStorage.removeItem('omni.intro'); });
await p.goto('https://cortex-datum.pages.dev/?cb=headcheck2', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
for (const app of ['creator','packages']) {
  await p.evaluate(a => window.__omni.wm.openApp(a), app);
  await wait(4200);
  const r = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const c = w.querySelector('.w-close');
    const cb = c && c.getBoundingClientRect();
    const glyphs = [];
    for (const e of w.querySelectorAll('*')) {
      if (e.children.length) continue;
      const t = (e.textContent || '').trim();
      if (t.length === 1 && /[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/u.test(t)) glyphs.push('U+' + t.codePointAt(0).toString(16).toUpperCase());
    }
    return { close: cb ? [Math.round(cb.x), Math.round(cb.y), Math.round(cb.width)] : null, glyphs: glyphs.slice(0, 6) };
  });
  console.log(app, JSON.stringify(r));
  await p.screenshot({ path: '/downloads/top2-' + app + '-360.png' });
  await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const c = w.querySelector('.w-close'); if (c) c.click(); });
  await wait(800);
}
await b.close();
