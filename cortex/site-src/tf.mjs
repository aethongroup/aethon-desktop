import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 360, height: 780, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await page.evaluateOnNewDocument(() => { window.OmniNative = { listApps: () => '[]', isLauncher: () => true, hasAllFilesAccess: () => true, storageRoot: () => '/storage/emulated/0', listDir: p => JSON.stringify([{name:'DCIM',dir:true,size:0},{name:'notes.txt',dir:false,size:2048}]) }; });
await page.goto('http://localhost:8765/?launcher=1', { waitUntil: 'networkidle2' }); await new Promise(r => setTimeout(r, 2500));
await page.evaluate(() => window.__omni.wm.openApp('files')); await new Promise(r => setTimeout(r, 800));
await page.evaluate(() => document.querySelector('[data-mode=device]').click()); await new Promise(r => setTimeout(r, 800));
console.log(await page.evaluate(() => { const w = document.querySelector('.window'); const r = document.querySelector('.f-row'); return JSON.stringify([w && w.getBoundingClientRect(), r && r.getBoundingClientRect(), document.querySelector('.files').outerHTML.slice(0, 500)]); }));
await page.screenshot({ path: '/tmp/s15/f2.png' }); await browser.close();
