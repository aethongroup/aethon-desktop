import puppeteer from 'puppeteer-core';
const url = process.argv[2], dir = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', e => errors.push(e.message));
const px = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await page.evaluateOnNewDocument((px) => {
  const names = ['Camera','Chrome','Gallery','Messages','Phone','Maps','WhatsApp','Settings','YouTube','Clock','Calculator','Files','Music','Notes'];
  window.__launched = [];
  window.OmniNative = { listApps: () => JSON.stringify(names.map((n) => ({ package: 'com.x.' + n.toLowerCase(), label: n, system: false }))), getIcon: (p, s) => (p.length % 2 ? 'data:image/png;base64,' + px : ''), isLauncher: () => true, openHomeSettings: () => true, uninstall: p => window.__launched.push('un:' + p), launch: p => window.__launched.push(p), appInfo: p => window.__launched.push('info:' + p) };
}, px);
await page.goto(url + '?launcher=1', { waitUntil: 'networkidle2' });
await wait(3500);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload({ waitUntil: 'networkidle2' }); await wait(3200);
await page.screenshot({ path: `${dir}/v14-home.png` });
const res = {};
// language switch via topbar, offline
await page.setOfflineMode(true);
for (const code of ['ar', 'ja', 'he']) {
  await page.click('#tb-lang'); await wait(500);
  res['modalItems_' + code] = await page.evaluate(() => document.querySelectorAll('#lang-modal [data-lang]').length);
  await page.evaluate(c => document.querySelector(`#lang-modal [data-lang="${c}"]`).click(), code); await wait(900);
  res[code] = await page.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, h: document.querySelector('.os-search input').placeholder.slice(0, 20) }));
  if (code === 'ar') await page.screenshot({ path: `${dir}/v14-ar.png` });
}
// settings language button
await page.evaluate(() => window.__omni.wm.openApp('settings')); await wait(700);
await page.evaluate(() => document.querySelector('#st-lang').click()); await wait(600);
res.settingsModal = await page.evaluate(() => document.querySelectorAll('#lang-modal [data-lang]').length);
await page.evaluate(() => document.querySelector('#lang-modal [data-lang="en"]').click()); await wait(800);
await page.setOfflineMode(false);
// native apps
res.native = await page.evaluate(() => document.querySelectorAll('#home-native .app-icon.native').length);
await page.evaluate(() => document.querySelector('#home-native .app-icon.native').click());
res.launched = await page.evaluate(() => window.__launched);
// back behaviour: open app, back closes it, back at home stays
await page.evaluate(() => window.__omni.wm.openApp('notes')); await wait(500);
await page.evaluate(() => history.back()); await wait(500);
res.winsAfterBack = await page.evaluate(() => document.querySelectorAll('.window').length);
await page.evaluate(() => history.back()); await wait(500);
res.stillHere = await page.evaluate(() => !!document.querySelector('.home.os'));
await page.evaluate(() => document.dispatchEvent(new CustomEvent('omni:start'))); await wait(600);
await page.screenshot({ path: `${dir}/v14-drawer.png` });
res.launcherClass = await page.evaluate(() => document.body.classList.contains('launcher'));
console.log(JSON.stringify({ errors, res }));
await browser.close();
