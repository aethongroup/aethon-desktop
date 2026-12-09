import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' });
await new Promise(r => setTimeout(r, 2200));
// store on HOME?
const homeHasStore = await page.evaluate(() => !!document.querySelector('[data-app="store"]'));
// open store, install calculator
await page.evaluate(() => window.__omni.wm.openApp('store'));
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: '/downloads/omniverse/v7-store.png' });
await page.click('[data-in="calc"]');
await new Promise(r => setTimeout(r, 500));
const installed = await page.evaluate(() => JSON.parse(localStorage.getItem('omni.installedApplets') || '[]'));
const favs = await page.evaluate(() => JSON.parse(localStorage.getItem('omni.favApps') || '[]'));
// open calculator and compute 7×8+2
await page.evaluate(() => window.__omni.wm.openApp('calc'));
await new Promise(r => setTimeout(r, 700));
for (const k of ['7','×','8','+','2','=']) await page.click(`[data-k="${k}"]`);
await new Promise(r => setTimeout(r, 300));
const result = await page.evaluate(() => document.querySelector('#calc-out').textContent);
await page.screenshot({ path: '/downloads/omniverse/v7-calc.png' });
// notes applet
await page.evaluate(() => window.__omni.wm.openApp('store'));
await new Promise(r => setTimeout(r, 600));
await page.click('[data-in="notes"]');
await new Promise(r => setTimeout(r, 400));
await page.evaluate(() => window.__omni.wm.openApp('notes'));
await new Promise(r => setTimeout(r, 600));
await page.type('#note-new', 'First note');
await page.click('#note-add');
await new Promise(r => setTimeout(r, 400));
const noteShown = await page.evaluate(() => (document.querySelector('.note-item p') || {}).textContent || 'NONE');
// world clock
await page.evaluate(() => window.__omni.wm.openApp('store'));
await new Promise(r => setTimeout(r, 600));
await page.click('[data-in="clock"]');
await new Promise(r => setTimeout(r, 400));
await page.evaluate(() => window.__omni.wm.openApp('clock'));
await new Promise(r => setTimeout(r, 700));
const clockRows = await page.evaluate(() => [...document.querySelectorAll('.clock-row')].map(r => r.innerText.replace(/\n/g,' ')));
await page.screenshot({ path: '/downloads/omniverse/v7-clock.png' });
// HOME now shows installed applets
await page.evaluate(() => { document.getElementById('tb-home').click(); });
await new Promise(r => setTimeout(r, 900));
const homeApplets = await page.evaluate(() => [...document.querySelectorAll('.app-grid .app-icon')].map(a => a.innerText.replace(/\n/g,' ')).filter(x => /Calculator|Notes|Clock/.test(x)));
console.log(JSON.stringify({ errors: errors.slice(0,5), homeHasStore, installed, favsHasCalc: favs.includes('calc'), result, noteShown, clockRows, homeApplets }));
await browser.close();
