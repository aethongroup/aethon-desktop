import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const handle = 'v6test' + Date.now().toString(36);
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await page.evaluate((h) => {
  localStorage.setItem('omni.identity', JSON.stringify({ name: 'V6', handle: h, created: Date.now() }));
  localStorage.setItem('omni.worlds', JSON.stringify([{ id: 'wv6', name: 'Map Plaza', template: 'community', kind: 'community', address: 'omni://world/' + h + '/map-plaza', created: Date.now(), local: true, layout: [{type:'stage',x:3,z:-4,color:'#5b8cff'},{type:'plant',x:-6,z:5,color:'#2fd4c4'}] }]));
}, handle);
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
// register identity on network via app (so publish works), then publish world via editor save
await page.evaluate(() => window.__omni.wm.openApp('identity'));
await new Promise(r => setTimeout(r, 3500)); // auto-retry registration path
const nk = await page.evaluate(() => !!localStorage.getItem('omni.netkey'));
// open 3D world with minimap (world view of own world)
await page.evaluate(() => window.__omni.wm.openApp('world', { params: { world: 'wv6' } }));
await new Promise(r => setTimeout(r, 3000));
const mmVisible = await page.evaluate(() => { const c = document.querySelector('.w3d-minimap'); return c ? c.width : 0; });
await page.screenshot({ path: '/downloads/omniverse/v6-minimap.png' });
// walk forward a bit so minimap shows movement
await page.evaluate(() => { document.querySelector('[data-dir="f"]').dispatchEvent(new PointerEvent('pointerdown')); });
await new Promise(r => setTimeout(r, 900));
await page.evaluate(() => { document.querySelector('[data-dir="f"]').dispatchEvent(new PointerEvent('pointerup')); });
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: '/downloads/omniverse/v6-minimap2.png' });
// world page with visit counts (local)
await page.evaluate(() => window.__omni.wm.openApp('browser', { params: { address: 'omni://home' } }));
await new Promise(r => setTimeout(r, 2500));
const dir = await page.evaluate(() => (document.querySelector('#net-dir') || { innerText: 'NO-DIR' }).innerText.slice(0, 160));
console.log(JSON.stringify({ errors: errors.slice(0,5), nk, mmVisible, dir }));
await browser.close();
