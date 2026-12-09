import puppeteer from 'puppeteer-core';
const url = process.argv[2], dir = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const errors = [];
const wait = ms => new Promise(r => setTimeout(r, ms));
async function open(vw, vh, th, dsf = 2) {
  const page = await browser.newPage();
  await page.setViewport({ width: vw, height: vh, deviceScaleFactor: dsf });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, { waitUntil: 'networkidle2' });
  await page.evaluate(t => localStorage.setItem('omni.theme', JSON.stringify(t)), th);
  await page.reload({ waitUntil: 'networkidle2' });
  await wait(3200);
  return page;
}
for (const th of ['glass','neon','frost']) {
  const page = await open(390, 844, th);
  await page.screenshot({ path: `${dir}/v13-${th}.png` });
  if (th === 'glass') {
    await page.evaluate(() => window.__omni.wm.openApp('creator'));
    await wait(900);
    await page.screenshot({ path: `${dir}/v13-window.png` });
    await page.click('#tb-switch'); await wait(500);
    await page.screenshot({ path: `${dir}/v13-switcher.png` });
  }
  await page.close();
}
const d = await open(1280, 800, 'glass', 1);
await d.screenshot({ path: `${dir}/v13-desk-home.png` });
await d.evaluate(() => { window.__omni.wm.openApp('creator'); window.__omni.wm.openApp('settings'); });
await wait(900);
await d.keyboard.down('Control'); await d.keyboard.press('k'); await d.keyboard.up('Control'); await wait(500);
await d.screenshot({ path: `${dir}/v13-desk-start.png` });
console.log(JSON.stringify({ errors }));
await browser.close();
