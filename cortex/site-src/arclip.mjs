// Arabic clipping audit: every leaf text element whose content is wider than its box.
import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE;
if (!BASE) {
  console.error('FAIL: BASE is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: BASE=https://<deployment>.cortex-datum.pages.dev node arclip.mjs');
  process.exit(1);
}
const W = +(process.env.W || 390), H = +(process.env.H || 844);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 140)));
await p.setUserAgent(UA);
await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('omni.lang', 'ar');
  localStorage.setItem('omni.welcome', '1');
  localStorage.setItem('omni.welcome2', '1');
  sessionStorage.setItem('omni.unlocked', '1');
  localStorage.setItem('aethon_splash_i', '0');
});
await p.goto(BASE + '/?lang=ar&cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 45000 });
await wait(3500);

const scan = () => p.evaluate(() => {
  const out = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const leaf = ![...el.childNodes].some(n => n.nodeType === 1);
      const txt = (el.textContent || '').replace(/\u2066|\u2069/g, '').trim();
      if (!leaf || !txt) continue;
      const clip = el.scrollWidth - el.clientWidth;
      if (clip > 1) {
        const ell = cs.textOverflow === 'ellipsis';
        out.push({ tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 44), clip, w: Math.round(el.clientWidth), txt: txt.slice(0, 46), ell });
      }
    }
  };
  walk(document);
  return out;
});

const show = (tag, rows) => {
  console.log('--- ' + tag + ' (' + rows.length + ' clipped)');
  rows.slice(0, 24).forEach(r => console.log('  ' + r.tag + '.' + r.cls + ' clip=' + r.clip + '/' + r.w + (r.ell ? ' ellipsis' : '') + ' :: ' + r.txt));
};

let rows = await scan();
show('home', rows);
await p.screenshot({ path: '/tmp/arclip-home.png' });

for (const app of ['store', 'files', 'identity', 'settings']) {
  await p.evaluate(a => window.__omni.wm.openApp(a), app);
  await wait(1600);
  rows = await scan();
  show(app, rows.filter(r => !/pg-track|app-icon/.test(r.cls)));
  await p.screenshot({ path: '/tmp/arclip-' + app + '.png' });
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(500);
}
console.log('errs', errs.length, errs.slice(0, 3));
await b.close();
