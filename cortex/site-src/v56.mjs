import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

async function page(lang, w = 412, pre = null) {
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l, pre) => {
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', l);
    sessionStorage.setItem('omni.unlocked', '1');
    if (pre) new Function(pre)();
  }, lang, pre);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
  await wait(1500);
  return { p, errs };
}

{ // store at 360 with 12 installed applets
  const { p, errs } = await page('ar', 360, "localStorage.setItem('installedApplets', JSON.stringify(['calc','notes','timer','convert','todo','clock','browser','files','world','creator','market','identity','store','settings','about','tv']))");
  await p.evaluate(() => window.__omni.wm.openApp('store')); await wait(1000);
  const r = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const sc = w.querySelector('.w-body') || w;
    const btns = [...w.querySelectorAll('.store-actions button')];
    const vw = window.innerWidth;
    const clipped = btns.filter(x => { const b = x.getBoundingClientRect(); return b.right > vw + 1 || b.left < -1 || b.width < 28 || b.height < 24; }).length;
    return { ov: w.scrollWidth - w.clientWidth, btns: btns.length, clipped, items: w.querySelectorAll('.store-item').length, scrollable: sc.scrollHeight > sc.clientHeight, sc: sc.className || sc.tagName };
  });
  ok('360px store: 25 rows, no overflow, no clipped buttons, scrolls', r.items >= 25 && r.ov <= 0 && r.clipped === 0 && r.scrollable, JSON.stringify(r));
  ok('360px store: no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 2)));
  await p.screenshot({ path: '/downloads/cortex-v5.56-store-360-ar.png' });
  await p.close();
}

{ // RTL detail: identity avatar row and TV example in AR
  const { p, errs } = await page('ar');
  await p.evaluate(() => window.__omni.wm.openApp('identity')); await wait(800);
  const idr = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const avs = [...w.querySelectorAll('[data-av]')];
    const vw = window.innerWidth;
    const bad = avs.filter(x => { const b = x.getBoundingClientRect(); return b.right > vw + 1 || b.left < -1; }).length;
    return { n: avs.length, bad, dir: getComputedStyle(w).direction, ov: w.scrollWidth - w.clientWidth };
  });
  ok('AR identity: 10 avatars fit, RTL, no overflow', idr.n === 10 && idr.bad === 0 && idr.ov <= 0, JSON.stringify(idr));
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await p.evaluate(() => window.__omni.wm.openApp('tv')); await wait(800);
  const tvr = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop(); const pre = w.querySelector('.tv-example pre');
    if (!pre) return { ex: false };
    const r = pre.getBoundingClientRect();
    return { ex: true, ov: w.scrollWidth - w.clientWidth, preOv: pre.scrollWidth - pre.clientWidth, ltr: getComputedStyle(pre).direction, w: Math.round(r.width), vw: window.innerWidth };
  });
  ok('AR tv: example fits, no overflow, code left-to-right', tvr.ex && tvr.ov <= 0 && tvr.preOv <= 0 && tvr.ltr === 'ltr', JSON.stringify(tvr));
  ok('AR RTL pass: no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 2)));
  await p.close();
}

{ // AR screenshots of System Control Center and Settings
  const { p } = await page('ar');
  await p.evaluate(() => window.__omni.wm.openApp('system')); await wait(1200);
  await p.screenshot({ path: '/downloads/cortex-v5.56-system-ar.png' });
  const sys = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    return { txt: w.innerText.replace(/\s+/g, ' ').slice(0, 160), ov: w.scrollWidth - w.clientWidth };
  });
  ok('AR system screen: Arabic text, no overflow', /[\u0600-\u06FF]/.test(sys.txt) && sys.ov <= 0, JSON.stringify(sys));
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(1000);
  await p.screenshot({ path: '/downloads/cortex-v5.56-settings-ar.png' });
  await p.close();
}

console.log(out.join('\n'));
await b.close();
