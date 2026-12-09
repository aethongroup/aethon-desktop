import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width: 300, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
await p.evaluateOnNewDocument(() => {
  window.aethonDesktop = {updateCheck: async () => ({available:true, version:'5.81.0', url:'x', sha256:'y', file:'f.exe'}), updateApply: async () => ({ok:true}), onUpdateProgress: () => {}};
});
await p.goto('http://127.0.0.1:8899/?cb=urfit', {waitUntil:'networkidle2'});
await p.evaluate(() => { localStorage.setItem('omni.lang','ur'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); });
await p.reload({waitUntil:'networkidle2'});
await wait(2200);
await p.evaluate(() => window.__omni.wm.openApp('about'));
await wait(1600);
console.log(JSON.stringify(await p.evaluate(() => {
  const el = document.querySelector('#upd-line');
  const cs = getComputedStyle(el);
  const node = el.firstChild;
  const range = document.createRange(); range.selectNodeContents(el);
  const rects = [...range.getClientRects()].map(r => ({y: Math.round(r.y), h: Math.round(r.height)}));
  return {text: el.textContent, elH: Math.round(el.getBoundingClientRect().height), clientW: el.clientWidth, scrollW: el.scrollWidth,
          lineHeight: cs.lineHeight, fontSize: cs.fontSize, fontFamily: cs.fontFamily.slice(0, 40), rects};
})));
await b.close();
