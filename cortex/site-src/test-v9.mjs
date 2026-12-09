import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8931/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2500));
await page.evaluate(() => window.__omni.wm.openApp('world'));
await new Promise(r => setTimeout(r, 500));
await page.evaluate(() => { const b = document.querySelector('[data-m="3d"]'); if (b) b.click(); });
await new Promise(r => setTimeout(r, 3500));
await page.screenshot({ path: '/tmp/v9-hub.png' });
// walk forward toward a portal to trigger proximity info
await page.evaluate(() => { document.querySelector('[data-dir="f"]').dispatchEvent(new PointerEvent('pointerdown')); });
await new Promise(r => setTimeout(r, 2600));
await page.evaluate(() => { document.querySelector('[data-dir="f"]').dispatchEvent(new PointerEvent('pointerup')); });
await new Promise(r => setTimeout(r, 600));
const msg = await page.evaluate(() => (document.querySelector('#w3d-msg') || { innerText: '' }).innerText.slice(0, 120));
await page.screenshot({ path: '/tmp/v9-portal.png' });
console.log(JSON.stringify({ errors: errors.slice(0,5), msg }));
await browser.close();
