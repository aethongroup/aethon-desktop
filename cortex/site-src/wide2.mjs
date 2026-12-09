// Which element is wider than the viewport? Run per app, with the window open, and report the
// page's scrollWidth and the visual viewport scale so a zoom-out shows up as a number.
import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE || 'http://localhost:8899';
const lang = process.env.LANG_UI || 'ar';
const W = +(process.env.W || 390), H = +(process.env.H || 844);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(l => {
  localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1');
  sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
}, lang);
await p.goto(BASE + '/?lang=' + lang + '&cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);

const probe = () => p.evaluate(() => {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const scale = (window.visualViewport && window.visualViewport.scale) || 1;
  const wide = [];
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2) continue;
    const over = Math.round(r.right - vw), under = Math.round(-r.left);
    if (over > 1 || under > 1) wide.push({
      el: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''),
      w: Math.round(r.width), over, under,
    });
  }
  return { vw, scrollW: de.scrollWidth, scale: +scale.toFixed(3), wide: wide.slice(0, 8), wideCount: wide.length };
});

let base = await probe();
console.log('home            scrollW', base.scrollW, 'vw', base.vw, 'scale', base.scale, 'wide', base.wideCount);
const apps = await p.evaluate(() => Object.keys(window.__omni.APPS).filter(a => a !== 'home'));
const bad = [];
for (const app of apps) {
  await p.evaluate(a => { try { window.__omni.wm.openApp(a); } catch {} }, app);
  await wait(900);
  const r = await probe();
  const vv = await p.evaluate(() => ({ iw: window.innerWidth, vvw: window.visualViewport ? Math.round(window.visualViewport.width) : null, vvs: window.visualViewport ? +window.visualViewport.scale.toFixed(3) : null, cw: document.documentElement.clientWidth }));
  const flag = r.scrollW > r.vw + 1 || r.scale < 0.999 || r.wideCount > 0 || vv.iw !== 390 ? ' <<<' : '';
  console.log(app.padEnd(16), 'scrollW', r.scrollW, 'vw', r.vw, 'scale', r.scale, 'innerW', vv.iw, 'vvW', vv.vvw, 'wide', r.wideCount, flag);
  if (flag) { bad.push({ app, r }); r.wide.slice(0, 5).forEach(x => console.log('     ', x.el, 'w=' + x.w, 'over=' + x.over, 'under=' + x.under)); }
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(350);
}
const after = await probe();
console.log('after closing   scrollW', after.scrollW, 'vw', after.vw, 'scale', after.scale, 'wide', after.wideCount);
console.log('APPS WITH OVERFLOW:', bad.map(x => x.app).join(', ') || 'none');
await p.screenshot({ path: `/tmp/wide-${lang}-${W}.png` });
await b.close();
