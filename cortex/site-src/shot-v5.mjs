import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const handle = 'v5test' + Date.now().toString(36);
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
const dotBefore = await page.evaluate(() => !document.getElementById('notif-dot').hidden);
// register identity -> should notify
await page.evaluate(() => window.__omni.wm.openApp('identity'));
await new Promise(r => setTimeout(r, 800));
await page.type('#id-name', 'V5 Tester');
await page.type('#id-handle', handle);
await page.click('#id-save');
await new Promise(r => setTimeout(r, 3500));
// create world -> publish notification
await page.evaluate(() => window.__omni.wm.openApp('creator'));
await new Promise(r => setTimeout(r, 900));
await page.click('[data-tp="community"]');
await new Promise(r => setTimeout(r, 500));
await page.type('#cw-name', 'V5 Notif World');
await page.click('#cw-create');
await new Promise(r => setTimeout(r, 3500));
// open notifications panel
await page.click('#tb-notif');
await new Promise(r => setTimeout(r, 600));
const items = await page.evaluate(() => [...document.querySelectorAll('.np-item')].map(x => x.innerText.replace(/\n/g, ' | ').slice(0, 90)));
const dotAfterOpen = await page.evaluate(() => !document.getElementById('notif-dot').hidden);
const hasClear = await page.evaluate(() => !!document.getElementById('np-clear'));
await page.screenshot({ path: '/downloads/omniverse/v5-notifs.png' });
console.log(JSON.stringify({ errors: errors.slice(0,5), dotBefore, dotAfterOpen, hasClear, count: items.length, top: items.slice(0,4) }));
await browser.close();
