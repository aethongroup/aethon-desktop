import puppeteer from 'puppeteer-core';
const dir = '/tmp/s15';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage(); await page.setViewport({ width: 360, height: 780, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2500);
const set = async (k, v) => { await page.evaluate((k, v) => { localStorage.setItem('omni.' + k, JSON.stringify(v)); document.dispatchEvent(new CustomEvent('omni:wallpaper')); document.dispatchEvent(new CustomEvent('omni:theme')); }, k, v); await wait(500); };
for (const w of ['pitch', 'arena', 'city-night', 'mount-dusk', 'mesh-sunrise', 'poly-blue']) { await set('wallpaper', w); await page.screenshot({ path: `${dir}/w-${w}.png` }); }
await set('theme', 'crimson'); await set('wallpaper', 'arena'); await set('iconShape', 'hex'); await page.screenshot({ path: `${dir}/w-crimson-hex.png` });
await set('theme', 'cyber'); await set('wallpaper', 'aurora'); await set('iconShape', 'auto'); await page.screenshot({ path: `${dir}/w-cyber.png` });
await page.evaluate(() => window.__omni.wm.openApp('settings')); await wait(900);
await page.evaluate(() => document.querySelector('.wall-grid').scrollIntoView()); await wait(300); await page.screenshot({ path: `${dir}/w-settings.png` });
await page.setViewport({ width: 1280, height: 720 }); await set('theme', 'glass'); await set('heroStyle', 'pitch'); await page.goto('http://localhost:8765/?tv=1', { waitUntil: 'networkidle2' }); await wait(2500); await page.screenshot({ path: `${dir}/w-tvhero.png` });
console.log(JSON.stringify({ errors })); await browser.close();
