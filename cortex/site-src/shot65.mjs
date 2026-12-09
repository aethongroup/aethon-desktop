import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
for (const lang of ['en','ar']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2', timeout: 30000 }); await wait(2200);
  await p.evaluate(() => window.__omni.wm.openApp('store')); await wait(1200);
  await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const btn=w.querySelector('[data-apk]'); if (btn) btn.scrollIntoView({block:'center'}); }); await wait(600);
  await p.screenshot({ path: `/downloads/cortex-live-v5.65-android-${lang}.png` });
  await p.close();
}
await b.close();
