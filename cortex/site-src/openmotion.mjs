import puppeteer from 'puppeteer-core';
const U = 'http://127.0.0.1:8811';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = [];
for (const style of [0, 1, 2, 3]) {
  const p = await b.newPage();
  await p.setRequestInterception(true);
  p.on('request', (r) => (/\/app\.js/.test(r.url()) ? r.abort() : r.continue()));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.goto(U + '/manifest.webmanifest', { waitUntil: 'domcontentloaded' });
  await p.evaluate((s) => { localStorage.clear(); localStorage.setItem('omni.lang','"en"'); localStorage.setItem('omni.theme','"emerald"'); localStorage.setItem('cortex.open.style', String((s+3)%4)); }, style);
  await p.goto(U + '/?cb=m' + style + '-' + Date.now(), { waitUntil: 'domcontentloaded' });
  /* geometry at rest: the vector blades' painted box against the embedded still's painted box */
  const geo = await p.evaluate(() => {
    const box = document.querySelector('#cortexopen > div:last-child');
    const svg = document.querySelector('#cortexopen svg');
    const mk = svg ? svg.previousElementSibling : null;
    const paths = svg ? [...svg.querySelectorAll('path')].map((e) => e.getBoundingClientRect()) : [];
    const bx = box.getBoundingClientRect();
    const W = bx.width, H = bx.height;
    const cont = (iw, ih) => { const sc = Math.min(W/iw, H/ih); return [iw*sc, ih*sc]; };
    const [pw, ph] = cont(476, 512);
    const u = paths.reduce((a, r) => ({ l: Math.min(a.l, r.left), t: Math.min(a.t, r.top), r: Math.max(a.r, r.right), b: Math.max(a.b, r.bottom) }), { l: 1e9, t: 1e9, r: -1e9, b: -1e9 });
    return {
      box: [Math.round(W), Math.round(H)],
      thumbPainted: [Math.round(pw*10)/10, Math.round(ph*10)/10, Math.round((bx.left + (W-pw)/2)*10)/10, Math.round((bx.top + (H-ph)/2)*10)/10],
      bladesPainted: [Math.round((u.r-u.l)*10)/10, Math.round((u.b-u.t)*10)/10, Math.round(u.l*10)/10, Math.round(u.t*10)/10],
      mkOpacity: mk ? mk.style.opacity : 'n/a',
    };
  });
  const marks = [40, 200, 380, 560, 760, 1000, 1300, 1700];
  let prev = 0;
  for (const ms of marks) { await wait(ms - prev); prev = ms; await p.screenshot({ path: `/downloads/mot-s${style}-${ms}.png` }); }
  console.log('STYLE', style, JSON.stringify(geo));
  await p.close();
}
await b.close();
