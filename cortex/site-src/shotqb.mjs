import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const L = process.argv[2] || 'ar';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
// State before the shot: splash skipped, welcome dismissed, unlocked, language = L, fresh storage.
await p.evaluateOnNewDocument(l => { localStorage.clear(); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang',l); }, L);
await p.goto('http://127.0.0.1:8899/?cb=q' + L, { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
await p.evaluate(() => window.__omni.wm.openApp('creator'));
await wait(4500);
const info = await p.evaluate(() => {
  const ps = [...document.querySelectorAll('p.muted')].filter(e => e.textContent.includes('cortex'));
  const el = ps[0];
  if (!el) return { found: 0 };
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { found: ps.length, text: el.textContent, box: { x: r.x, y: r.y, w: r.width, h: r.height }, dir: getComputedStyle(el).direction };
});
await wait(500);
if (info.found) {
  const clip = await p.evaluate(() => {
    const el = [...document.querySelectorAll('p.muted')].filter(e => e.textContent.includes('cortex'))[0];
    const r = el.getBoundingClientRect();
    return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(360, r.width + 16), height: r.height + 16 };
  });
  await p.screenshot({ path: `/downloads/cortex-qb-${L}-360.png`, clip });
}
console.log(L, JSON.stringify({ found: info.found, dir: info.dir, box: info.box }));
console.log('text:', JSON.stringify(info.text || ''));
await b.close();
