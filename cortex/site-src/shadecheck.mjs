import puppeteer from 'puppeteer-core';
const U = 'https://cortex-datum.pages.dev';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.goto(U + '/manifest.webmanifest', { waitUntil: 'domcontentloaded' });
await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('omni.lang','"en"'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); });
await p.goto(U + '/?cb=shade' + Date.now(), { waitUntil: 'networkidle2' });
await wait(1200);
const before = await p.evaluate(() => ({ shade: !!document.getElementById('shade'), open: !!(document.getElementById('shade') && document.getElementById('shade').classList.contains('open')) }));
await p.screenshot({ path: '/downloads/shade-0-home.png' });
/* open the shade the way the app does: the module is bundled, so drive it through the UI - pull from the top edge */
const opened = await p.evaluate(() => {
  const s = document.getElementById('shade');
  if (!s) return 'no #shade element';
  return s.className;
});
console.log('before', JSON.stringify(before), 'shade class', opened);
/* try the documented entry: a drag from the very top downward */
await p.touchscreen.touchStart(180, 6);
for (let y = 20; y <= 260; y += 20) { await p.touchscreen.touchMove(180, y); await wait(16); }
await p.touchscreen.touchEnd();
await wait(600);
const st = await p.evaluate(() => {
  const s = document.getElementById('shade');
  const r = s && s.getBoundingClientRect();
  return { cls: s && s.className, open: !!(s && s.classList.contains('open')), rect: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, scrollH: s ? s.scrollHeight : null };
});
await p.screenshot({ path: '/downloads/shade-1-open.png' });
console.log('after drag', JSON.stringify(st));
console.log('errors', JSON.stringify(errs.slice(0, 5)));
await b.close();
