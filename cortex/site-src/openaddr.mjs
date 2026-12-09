import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
for (const addr of ['cortex://home', 'cortex://app/browser', 'cortex://world/aethon/genesis-plaza']) {
  await p.evaluate(a => { window.__omni.openAddress(a); }, addr);
  await wait(1200);
  const r = await p.evaluate(() => {
    const ws = [...document.querySelectorAll('.window')];
    const w = ws[ws.length - 1];
    return { count: ws.length, title: w ? (w.querySelector('.w-title') || {}).textContent : null,
      txt: w ? w.innerText.replace(/\s+/g, ' ').slice(0, 120) : '(none)' };
  });
  console.log(addr, '->', JSON.stringify(r));
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(300);
}
await b.close();
