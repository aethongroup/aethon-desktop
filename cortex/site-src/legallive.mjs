import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu']});
for (const lang of ['ar', 'en']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 3});
  await p.goto('https://cortex-datum.pages.dev/?cb=live' + lang, {waitUntil: 'networkidle2', timeout: 60000});
  await p.evaluate(l => { localStorage.setItem('omni.lang', l); localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); }, lang);
  await p.reload({waitUntil: 'networkidle2'});
  await wait(2600);
  await p.evaluate(() => window.__omni.wm.openApp('about'));
  await wait(2000);
  const links = await p.evaluate(() => [...document.querySelectorAll('.about-legal a')].map(a => ({t: a.textContent, h: a.href})));
  const [popup] = await Promise.all([
    new Promise(res => p.once('popup', res)),
    p.evaluate(() => document.querySelector('.about-legal a').click())
  ]);
  let out = 'no popup';
  if (popup) {
    await popup.waitForNavigation({waitUntil: 'domcontentloaded', timeout: 25000}).catch(() => {});
    const h1 = await popup.evaluate(() => (document.querySelector('h1') || {}).textContent || '');
    const hasArabic = await popup.evaluate(() => /[\u0600-\u06FF]/.test(document.body.innerText));
    out = popup.url() + ' | h1: ' + h1.trim().slice(0, 60) + ' | arabic on page: ' + hasArabic;
    await popup.close();
  }
  console.log(lang.toUpperCase() + ' LIVE links=' + JSON.stringify(links) + ' -> ' + out);
  await p.close();
}
await b.close();
