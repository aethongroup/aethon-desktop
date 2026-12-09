import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
for (const lang of ['ar','en']) {
const page = await browser.newPage();
await page.setViewport({ width: 384, height: 853, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await page.evaluateOnNewDocument((lang) => { localStorage.setItem('omni.lang',lang); localStorage.setItem('omni.homeScroll','"pages"'); localStorage.setItem('omni.pageEffect','"cube"'); const n = Array.from({ length: 60 }, (_, i) => 'App ' + i); window.OmniNative = { listApps: () => JSON.stringify(n.map((x,i) => ({ package: 'com.x.a' + i, label: x, system: false }))), getIcon: () => '', isLauncher: () => true, setImmersive: () => {} }; }, lang);
await page.goto('http://localhost:8765/?launcher=1', { waitUntil: 'networkidle2' }); await wait(3500);
const sg = lang==='ar'?1:-1;
await page.touchscreen.touchStart(190, 450); for (let i=1;i<=6;i++){ await page.touchscreen.touchMove(190+sg*20*i, 450); await wait(16);} await wait(200);
await page.screenshot({ path: `/downloads/omniverse/mid-${lang}.png` });
await page.touchscreen.touchEnd(); await wait(800);
console.log(lang, await page.evaluate(()=>document.querySelector('.pg-track').scrollLeft));
}
await browser.close();
