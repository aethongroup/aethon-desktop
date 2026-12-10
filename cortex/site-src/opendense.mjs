import puppeteer from 'puppeteer-core';
const U = 'http://127.0.0.1:8811';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
for (const style of [0, 1, 2, 3]) {
  const p = await b.newPage();
  await p.setRequestInterception(true);
  p.on('request', (r) => (/\/app\.js/.test(r.url()) ? r.abort() : r.continue()));
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await p.goto(U + '/manifest.webmanifest', { waitUntil: 'domcontentloaded' });
  await p.evaluate((s) => { localStorage.clear(); localStorage.setItem('omni.lang','"en"'); localStorage.setItem('omni.theme','"emerald"'); localStorage.setItem('cortex.open.style', String((s+3)%4)); }, style);
  await p.goto(U + '/?cb=d' + style + '-' + Date.now(), { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 26; i++) {
    await p.screenshot({ path: `/tmp/dense-${style}-${String(i).padStart(2,'0')}.png` });
    await wait(55);
  }
  await p.close();
}
await b.close();
console.log('dense frames done');
