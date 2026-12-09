import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8931/', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  localStorage.setItem('omni.worlds', JSON.stringify([
    { id: 'w10a', name: 'Majlis Test', kind: 'community', template: 'community', address: 'omni://tester/majlis-test', desc: 'A gathering place', layout: [{type:'stage',x:0,z:-4,color:'#5b8cff'},{type:'plant',x:3,z:2,color:'#2fd4c4'}] },
  ]));
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2000));
await page.evaluate(() => window.__omni.wm.openApp('creator'));
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: '/tmp/v10-spaces.png' });
// open Visual Studio and save to test sync path (no netkey -> no sync text)
await page.evaluate(() => document.querySelector('[data-edit]').click());
await new Promise(r => setTimeout(r, 600));
await page.evaluate(() => document.querySelector('#vs-save').click());
await new Promise(r => setTimeout(r, 600));
const count = await page.evaluate(() => (document.querySelector('#vs-count') || {}).textContent || '');
await page.screenshot({ path: '/tmp/v10-studio.png' });
console.log(JSON.stringify({ errors: errors.slice(0,5), count }));
await browser.close();
