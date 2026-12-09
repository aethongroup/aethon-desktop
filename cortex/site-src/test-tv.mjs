import puppeteer from 'puppeteer-core';
const url = process.argv[2], dir = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.evaluateOnNewDocument(() => { const n = ['Camera','Chrome','Gallery','Netflix','Phone','Maps','YouTube','Clock']; window.__log = [];
  window.OmniNative = { version: () => '1.7.0', isTv: () => true, hasTouch: () => false, listApps: () => JSON.stringify(n.map(x => ({ package: 'com.x.' + x.toLowerCase(), label: x, system: false }))), getIcon: () => '', isLauncher: () => true, launch: p => window.__log.push(p), setImmersive: () => {} }; });
await page.goto(url + '?tv=1', { waitUntil: 'networkidle2' }); await wait(3500);
const res = {};
res.ui = await page.evaluate(() => document.body.dataset.ui);
res.focus0 = await page.evaluate(() => document.activeElement.outerHTML.slice(0, 60));
await page.screenshot({ path: `${dir}/tv-home.png` });
for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown']) { await page.keyboard.press(k); await wait(150); }
res.focus1 = await page.evaluate(() => document.activeElement.className + '|' + document.activeElement.textContent.trim().slice(0, 20));
await page.screenshot({ path: `${dir}/tv-focus.png` });
for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowDown'); await wait(120); }
res.focus2 = await page.evaluate(() => document.activeElement.className + '|' + document.activeElement.textContent.trim().slice(0, 20));
await page.keyboard.press('Enter'); await wait(800);
res.win = await page.evaluate(() => document.querySelectorAll('.window').length);
await page.screenshot({ path: `${dir}/tv-app.png` });
await page.keyboard.press('Escape'); await wait(600);
res.winAfterEsc = await page.evaluate(() => document.querySelectorAll('.window').length);
await page.evaluate(() => document.querySelector('[data-sc=prayer]').click()); await wait(1500);
await page.screenshot({ path: `${dir}/tv-prayer.png` });
console.log(JSON.stringify({ errors, res }));
await browser.close();
