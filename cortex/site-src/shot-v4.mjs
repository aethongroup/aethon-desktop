import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const handle = 'v4test' + Date.now().toString(36);
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
// 1. Create identity via UI (registers on network)
await page.evaluate(() => window.__omni.wm.openApp('identity'));
await new Promise(r => setTimeout(r, 800));
await page.type('#id-name', 'V4 Tester');
await page.type('#id-handle', handle);
await page.click('#id-save');
await new Promise(r => setTimeout(r, 3000));
const badge = await page.evaluate(() => (document.querySelector('.id-card .badge') || {}).innerText || 'NO-BADGE');
const nk = await page.evaluate(() => localStorage.getItem('omni.netkey') ? 'stored' : 'missing');
// 2. Create a world via creator quick builder (should publish)
await page.evaluate(() => window.__omni.wm.openApp('creator'));
await new Promise(r => setTimeout(r, 900));
await page.evaluate(() => document.querySelector('[data-tp="community"]').click());
await new Promise(r => setTimeout(r, 500));
await page.type('#cw-name', 'V4 Test World');
await page.click('#cw-create');
await new Promise(r => setTimeout(r, 2500));
const worlds = await page.evaluate(() => JSON.parse(localStorage.getItem('omni.worlds') || '[]').map(w => w.address));
// 3. Backend should now list it
const dir = await fetch('https://omniverse-api.aethongroup.workers.dev/worlds').then(r => r.json());
const listed = (dir.worlds || []).filter(w => w.owner === handle).map(w => w.address);
// 4. Browser: omni://home shows network directory
await page.evaluate(() => window.__omni.wm.openApp('browser', { params: { address: 'omni://home' } }));
await new Promise(r => setTimeout(r, 2500));
const dirShown = await page.evaluate(() => (document.querySelector('#net-dir') || { innerText: 'NO-DIR' }).innerText.slice(0, 150));
await page.screenshot({ path: '/downloads/omniverse/v4-browserhome.png' });
// 5. Resolve own world via browser address bar (local resolution)
await page.evaluate((a) => { document.querySelector('#b-addr').value = a || 'omni://world/x/y'; }, worlds[0]);
await page.click('#b-go');
await new Promise(r => setTimeout(r, 1500));
// 6. Remote-only world resolution: clear local worlds, keep netkey, reload, resolve address
await page.evaluate(() => localStorage.setItem('omni.worlds', '[]'));
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2000));
await page.evaluate((a) => window.__omni.wm.openApp('browser', { params: { address: a } }), worlds[0]);
await new Promise(r => setTimeout(r, 3000));
const remotePage = await page.evaluate(() => (document.querySelector('#b-page') || { innerText: 'NO-PAGE' }).innerText.slice(0, 220));
await page.screenshot({ path: '/downloads/omniverse/v4-networld.png' });
// 7. Remote identity card
await page.evaluate((h) => window.__omni.wm.openApp('browser', { params: { address: 'omni://user/' + h } }), handle);
await new Promise(r => setTimeout(r, 3000));
const idPage = await page.evaluate(() => (document.querySelector('#b-page') || { innerText: 'NO-PAGE' }).innerText.slice(0, 200));
await page.screenshot({ path: '/downloads/omniverse/v4-netid.png' });
console.log(JSON.stringify({ errors: errors.slice(0, 6), badge, nk, worlds, listed, dirShown, remotePage, idPage }));
await browser.close();
