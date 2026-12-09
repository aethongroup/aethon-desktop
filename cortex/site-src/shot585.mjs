import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
for (const lang of ['ms','ar']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(l => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(1500);
  await p.evaluate(() => window.__omni.wm.openApp('identity')); await wait(1500);
  await p.screenshot({ path: `/downloads/cortex-587-identity-${lang}.png` });
  const txt = await p.evaluate(() => [...document.querySelectorAll('.window')].pop().innerText.replace(/\n+/g,' | '));
  console.log(lang, '=>', txt.slice(0,400));
  await p.close();
}
await b.close();
