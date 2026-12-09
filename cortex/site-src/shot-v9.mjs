import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2500));
await page.evaluate(() => window.__omni.wm.openApp('world'));
await new Promise(r => setTimeout(r, 500));
await page.evaluate(() => { const b = document.querySelector('[data-m="3d"]'); if (b) b.click(); });
await new Promise(r => setTimeout(r, 3500));
await page.screenshot({ path: '/downloads/omniverse/v9-hub-prod.png' });
// look around to show sky
await page.mouse.move(300, 500); await page.mouse.down(); await page.mouse.move(120, 420, { steps: 8 }); await page.mouse.up();
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: '/downloads/omniverse/v9-hub2-prod.png' });
console.log(JSON.stringify({ errors: errors.slice(0,5) }));
await browser.close();
