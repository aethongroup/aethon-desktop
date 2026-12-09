import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8931/', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  localStorage.setItem('omni.worlds', JSON.stringify([{ id: 'wtest', name: 'My Plaza', template: 'community', kind: 'community', address: 'omni://world/guest/my-plaza', created: Date.now(), local: true, layout: [] }]));
  localStorage.setItem('omni.identity', JSON.stringify({ name: 'Test', handle: 'guest', created: Date.now() }));
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
await page.click('[data-app="creator"]');
await new Promise(r => setTimeout(r, 800));
await page.click('[data-edit="wtest"]');
await new Promise(r => setTimeout(r, 800));
// place two objects on the canvas
const cv = await page.$('#vs-canvas');
const box = await cv.boundingBox();
await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.4);
await page.click('[data-tool="stall"]');
await page.mouse.click(box.x + box.width * 0.65, box.y + box.height * 0.6);
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: '/tmp/v2-vstudio.png' });
await page.click('#vs-view');
await new Promise(r => setTimeout(r, 1500));
await page.screenshot({ path: '/tmp/v2-myworld.png' });
console.log(JSON.stringify({ errors: errors.slice(0, 5) }));
await browser.close();
