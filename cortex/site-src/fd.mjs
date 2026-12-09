import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 860, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await page.evaluateOnNewDocument(() => { localStorage.setItem('omni.homeScroll','"pages"'); localStorage.setItem('omni.pageEffect','"fade"'); const n = Array.from({ length: 70 }, (_, i) => 'App ' + i); window.OmniNative = { listApps: () => JSON.stringify(n.map((x,i) => ({ package: 'com.x.a' + i, label: x, system: false }))), getIcon: () => '', isLauncher: () => true, setImmersive: () => {} }; });
await page.goto('http://localhost:8765/?launcher=1', { waitUntil: 'networkidle2' }); await wait(2800);
const st = () => page.evaluate(()=>{const t=document.querySelector('.pg-track'); return {sl:t.scrollLeft, op:[...t.children].map(p=>p.style.opacity)}});
for (const [a,b] of [[330,80],[330,80],[80,330]]) { await page.touchscreen.touchStart(a,450); for(let i=1;i<=12;i++){await page.touchscreen.touchMove(a+(b-a)*i/12,450); await wait(16);} await page.touchscreen.touchEnd(); await wait(1200); console.log(JSON.stringify(await st())); }
await browser.close();
