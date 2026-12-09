import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE;
if (!BASE) {
  console.error('FAIL: BASE is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: BASE=https://<deployment>.cortex-datum.pages.dev node arph.mjs');
  process.exit(1);
}
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = {};
for (const W of [360, 390, 412, 576]) {
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: W, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('omni.lang', 'ar'); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  });
  await p.goto(BASE + '/?lang=ar&cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 45000 });
  await wait(3000);
  out[W] = await p.evaluate(() => {
    const res = [];
    const inputs = [...document.querySelectorAll('input[placeholder]')];
    for (const el of inputs) {
      const cs = getComputedStyle(el);
      const c = document.createElement('canvas').getContext('2d');
      c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      const tw = c.measureText(el.placeholder).width;
      const box = el.clientWidth - parseFloat(cs.paddingInlineStart || cs.paddingLeft || 0) - parseFloat(cs.paddingInlineEnd || cs.paddingRight || 0);
      if (tw > box - 2) res.push({ sel: el.id || el.className, ph: el.placeholder.slice(0, 60), tw: Math.round(tw), box: Math.round(box) });
    }
    // names under icons, all of them, with their box
    const names = [...document.querySelectorAll('.ai-name')].map(n => ({ t: n.textContent, sw: n.scrollWidth, cw: n.clientWidth, h: Math.round(n.getBoundingClientRect().height) }));
    return { placeholders: res, names: names.filter(n => n.sw > n.cw + 1), nameCount: names.length, sample: names.slice(0, 4) };
  });
  await p.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
