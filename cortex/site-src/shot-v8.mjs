import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
await page.evaluate(() => window.__omni.wm.openApp('search'));
await new Promise(r => setTimeout(r, 800));
await page.type('#os-input', 'zephyr');
await new Promise(r => setTimeout(r, 2500));
const netSection = await page.evaluate(() => (document.querySelector('#os-net') || { innerText: 'NONE' }).innerText.slice(0, 150));
await page.screenshot({ path: '/downloads/omniverse/v8-search.png' });
// click the network result -> should resolve via network
await page.evaluate(() => { const b = document.querySelector('#os-net [data-nav]'); if (b) b.click(); });
await new Promise(r => setTimeout(r, 3500));
const dest = await page.evaluate(() => (document.querySelector('#b-page') || { innerText: 'NO-BROWSER-PAGE' }).innerText.slice(0, 120));
console.log(JSON.stringify({ errors: errors.slice(0,5), netSection, dest }));
await browser.close();
