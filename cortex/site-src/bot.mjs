import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
for (const [lang, nat] of [['en',0],['ar',0],['ar',1]]) {
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 860, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await page.evaluateOnNewDocument((lang, nat) => { localStorage.setItem('omni.lang',lang); if (nat) { const n = Array.from({ length: 20 }, (_, i) => 'App ' + i); window.OmniNative = { listApps: () => JSON.stringify(n.map((x,i) => ({ package: 'com.x.a' + i, label: x, system: false }))), getIcon: () => '', isLauncher: () => true, setImmersive: () => {} }; } }, lang, nat);
  await page.goto('http://localhost:8765/' + (nat ? '?launcher=1' : ''), { waitUntil: 'networkidle2' }); await wait(3000);
  const r = await page.evaluate(() => { const sc = document.querySelector('#screen'); sc.scrollTop = 99999; const foot = document.querySelector('.home-foot').getBoundingClientRect(); const dock = document.querySelector('.os-dock').getBoundingClientRect(); return { footBottom: Math.round(foot.bottom), dockTop: Math.round(dock.top) }; });
  await wait(300);
  console.log(lang, nat, JSON.stringify(r), r.footBottom <= r.dockTop ? 'CLEAR' : 'OVERLAP');
  await page.screenshot({ path: `/downloads/omniverse/bot-${lang}${nat}.png` }); await page.close();
}
await browser.close();
