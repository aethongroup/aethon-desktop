import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  localStorage.setItem('omni.worlds', JSON.stringify([
    { id: 'w10a', name: 'Majlis Test', kind: 'community', template: 'community', address: 'omni://tester/majlis-test', desc: 'A gathering place', layout: [] },
  ]));
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1800));
await page.evaluate(() => window.__omni.wm.openApp('creator'));
await new Promise(r => setTimeout(r, 700));
await page.evaluate(() => {
  const h = document.evaluate("//*[contains(text(),'Your spaces')]", document, null, 9, null).singleNodeValue;
  if (h) h.scrollIntoView({ block: 'start' });
});
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: '/downloads/omniverse/v10-creator-prod.png' });
console.log(JSON.stringify({ errors: errors.slice(0,5) }));
await browser.close();
