import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  localStorage.setItem('omni.worlds', JSON.stringify([{ id: 'wtest', name: 'My Plaza', template: 'community', kind: 'community', address: 'omni://world/guest/my-plaza', created: Date.now(), local: true, layout: [] }]));
  localStorage.setItem('omni.identity', JSON.stringify({ name: 'Kotb', handle: 'kotb', address: 'omni://user/kotb', created: Date.now() }));
});
await page.reload({ waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
// 1. Settings favorites editor
await page.evaluate(() => window.__omni.wm.openApp('settings'));
await new Promise(r => setTimeout(r, 800));
const favRows = await page.$$eval('[data-fav]', els => els.length);
await page.screenshot({ path: '/downloads/omniverse/v3-settings.png' });
// uncheck market, verify home reflects it later
const wins = await page.$$('.window, .win');
// close settings by going home
// 2. Browser user card: open browser, navigate to omni://user/kotb
await page.evaluate(() => window.__omni.wm.openApp('browser'));
await new Promise(r => setTimeout(r, 800));
await page.evaluate(() => { document.querySelector('#b-addr').value = 'omni://user/kotb'; });
await page.click('#b-go');
await new Promise(r => setTimeout(r, 800));
const hasCard = await page.$('.id-card') ? true : false;
const cardText = hasCard ? await page.$eval('.id-card', el => el.innerText.slice(0, 120)) : '';
await page.screenshot({ path: '/downloads/omniverse/v3-usercard.png' });
// 3. Browser missing identity
await page.evaluate(() => { document.querySelector('#b-addr').value = 'omni://user/nobody'; });
await page.click('#b-go');
await new Promise(r => setTimeout(r, 600));
const missingText = await page.$eval('#b-page', el => el.innerText.slice(0, 80));
// 4. Creator: rename + desc + delete button visible
await page.evaluate(() => window.__omni.wm.openApp('creator'));
await new Promise(r => setTimeout(r, 700));
await page.click('[data-edit="wtest"]');
await new Promise(r => setTimeout(r, 700));
await page.evaluate(() => { document.querySelector('#vs-name').value = 'Renamed Plaza'; document.querySelector('#vs-desc').value = 'A test plaza'; });
await page.click('#vs-save');
await new Promise(r => setTimeout(r, 400));
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('omni.worlds'))[0]);
await page.screenshot({ path: '/downloads/omniverse/v3-vstudio.png' });
console.log(JSON.stringify({ errors: errors.slice(0,6), favRows, hasCard, cardText, missingText, savedName: saved.name, savedDesc: saved.desc }));
await browser.close();
