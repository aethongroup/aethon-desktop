import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(e.message));
await page.setViewport({ width: 384, height: 853, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await page.evaluateOnNewDocument(() => { localStorage.setItem('omni.homeScroll','"pages"'); const n = Array.from({ length: 60 }, (_, i) => 'App ' + i); window.OmniNative = { listApps: () => JSON.stringify(n.map((x,i) => ({ package: 'com.x.a' + i, label: x, system: false }))), getIcon: () => '', isLauncher: () => true, setImmersive: () => {} }; });
await page.goto('http://localhost:8765/?launcher=1', { waitUntil: 'networkidle2' }); await wait(3000);
const cnt = () => page.evaluate(()=>({pages:document.querySelectorAll('.pg-page').length, p1:document.querySelectorAll('.pg-page:nth-child(2) .app-icon').length}));
console.log('default', JSON.stringify(await cnt()));
await page.evaluate(() => window.__omni.wm.openApp('settings')); await wait(900);
for (const sel of ['[data-pgz="s"]','[data-pgc="5"]','[data-pgr="7"]','[data-pgr="auto"]']) { await page.evaluate(s=>document.querySelector(s).click(), sel); await wait(900); console.log(sel, JSON.stringify(await cnt())); }
await page.evaluate(()=>document.querySelector('[data-pgz]').scrollIntoView()); await wait(300);
await page.screenshot({ path: '/downloads/omniverse/set-v28.png' });
console.log(JSON.stringify(errs)); await browser.close();
