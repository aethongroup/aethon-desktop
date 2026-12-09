import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto('http://localhost:8931/', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  localStorage.setItem('omni.worlds', JSON.stringify([
    { id: 'w10a', name: 'Majlis Test', kind: 'community', template: 'community', address: 'omni://tester/majlis-test', desc: 'A gathering place', layout: [] },
  ]));
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 1500));
await page.evaluate(() => window.__omni.wm.openApp('creator'));
await new Promise(r => setTimeout(r, 600));
await page.evaluate(() => {
  const win = document.querySelector('.window .body') || document.scrollingElement;
  const h = document.evaluate("//*[contains(text(),'Your spaces')]", document, null, 9, null).singleNodeValue;
  if (h) h.scrollIntoView({ block: 'start' });
});
await new Promise(r => setTimeout(r, 500));
await page.screenshot({ path: '/tmp/v10-row.png' });
await browser.close();
