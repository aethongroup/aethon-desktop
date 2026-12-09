import puppeteer from 'puppeteer-core';
const url = process.argv[2], tag = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage();
await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
await page.setViewport({ width: 384, height: 853, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.evaluateOnNewDocument(() => { localStorage.setItem('omni.lang','"ar"'.replace(/"/g,'')); localStorage.setItem('omni.homeScroll','"pages"'); localStorage.setItem('omni.pageEffect','"cube"'); const n = Array.from({ length: 100 }, (_, i) => i%3?'Facebook '+i:'Bluetooth File Transfer ' + i); window.OmniNative = { listApps: () => JSON.stringify(n.map((x,i) => ({ package: 'com.x.a' + i, label: x, system: false }))), getIcon: () => '', isLauncher: () => true, setImmersive: () => {} }; });
await page.goto(url + '?launcher=1', { waitUntil: 'networkidle2' }); await wait(3500);
await page.screenshot({ path: `/downloads/omniverse/rtl-${tag}-0.png` });
const info = async () => page.evaluate(() => { const t = document.querySelector('.pg-track'); return t ? { sl: t.scrollLeft, w: t.clientWidth, n: t.children.length, dots: document.querySelectorAll('.pg-dots i').length, on: [...document.querySelectorAll('.pg-dots i')].findIndex(d=>d.classList.contains('on')), rows: getComputedStyle(document.querySelector('.pg-page:nth-child(2) .os-grid')).gridTemplateRows.split(' ').length, dir: document.documentElement.dir } : 'no track'; });
console.log(JSON.stringify(await info()));
// touch swipe: RTL next page = swipe right
const cdp = await page.createCDPSession();
async function swipe(x1, x2, y = 400) { await page.touchscreen.touchStart(x1, y); for (let i=1;i<=12;i++){ await page.touchscreen.touchMove(x1+(x2-x1)*i/12, y); await wait(16);} await page.touchscreen.touchEnd(); }
await swipe(80, 300); await wait(900);
console.log(JSON.stringify(await info()));
await page.screenshot({ path: `/downloads/omniverse/rtl-${tag}-1.png` });
await swipe(80, 300); await wait(900); console.log(JSON.stringify(await info()));
await swipe(300, 80); await wait(900); console.log(JSON.stringify(await info()));
await page.screenshot({ path: `/downloads/omniverse/rtl-${tag}-2.png` });
console.log(JSON.stringify(errors)); await browser.close();
