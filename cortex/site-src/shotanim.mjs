import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'] });
for (const v of [1,2]) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((i) => { localStorage.setItem('omni.lang','en'); localStorage.setItem('aethon_splash_i', String(i)); }, v - 1);
  await p.goto('http://localhost:8765/', { waitUntil:'domcontentloaded' });
  await wait(600);
  await p.screenshot({ path: `/downloads/cortex-v5.69-open-variant-${v}.png` });
  await p.close();
}
await b.close();
