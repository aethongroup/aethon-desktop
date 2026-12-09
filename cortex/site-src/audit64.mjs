import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const [theme, lang] = (process.argv[2] || 'emerald/en').split('/');
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
await p.setUserAgent(UA);
await p.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument((t, l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.theme', t); localStorage.setItem('omni.lang', l); }, theme, lang);
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1300);
const ids = await p.evaluate(() => Object.keys(window.__omni.APPS));
const bad = [];
for (const id of ids) {
  await p.evaluate((i) => { location.hash = '#/app/' + i; }, id); await wait(400);
  const r = await p.evaluate(() => {
    const ov = document.documentElement.scrollWidth - innerWidth;
    const w = [...document.querySelectorAll('.window')].pop();
    let clipped = 0, widest = 0;
    if (w) { const box = w.getBoundingClientRect(); w.querySelectorAll('*').forEach(el => { const r2 = el.getBoundingClientRect(); if (r2.width === 0) return; widest = Math.max(widest, r2.right - box.right); if (r2.right > box.right + 2 && getComputedStyle(el).position !== 'fixed') clipped++; }); }
    return { ov, clipped, widest: Math.round(widest) };
  });
  if (r.ov > 1 || r.clipped > 2) bad.push(`${id} ov=${r.ov} clipped=${r.clipped} over=${r.widest}`);
}
console.log(`[${lang}/${theme}]`, bad.length ? bad.join(' | ') : 'clean', 'errors=' + errs.length);
await b.close();
