import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setViewport({width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.setContent('<div id="x" style="padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom) 0">hi</div>');
const before = await p.evaluate(() => getComputedStyle(document.getElementById('x')).paddingTop);
try {
  const c = await p.createCDPSession();
  await c.send('Emulation.setSafeAreaInsets', {insets: {top: 44, bottom: 34, left: 0, right: 0}});
  const after = await p.evaluate(() => getComputedStyle(document.getElementById('x')).paddingTop + ' / ' + getComputedStyle(document.getElementById('x')).paddingBottom);
  console.log('CDP_OK before=' + before + ' after=' + after);
} catch (e) { console.log('CDP_UNSUPPORTED ' + String(e).slice(0, 120) + ' before=' + before); }
await b.close();
