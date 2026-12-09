import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const LANG = process.argv[2] || 'nl';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(l => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang',l); localStorage.removeItem('omni.intro'); }, LANG);
await p.goto('https://cortex-datum.pages.dev/?cb=shot' + LANG, { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
for (const id of ['settings','perms']) {
  await p.evaluate(i => window.__omni.wm.openApp(i), id);
  await wait(1600);
  const txt = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ').slice(0,260) : 'none'; });
  console.log(id, '|', txt);
  await p.screenshot({ path: '/downloads/cortex-5105-' + LANG + '-' + id + '.png' });
}
await b.close();
