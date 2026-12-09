import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
// seed once only: this must not run again on reload
await p.evaluateOnNewDocument(() => {
  if (!localStorage.getItem('seed.done')) {
    localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.lang', 'en');
    localStorage.removeItem('omni.intro');
    localStorage.setItem('seed.done', '1');
  }
  sessionStorage.setItem('omni.unlocked', '1');
});
await p.goto('https://cortex-datum.pages.dev/?cb=rl1', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2500);
const api = await p.evaluate(() => ({ hasSetLang: typeof (window.__omni && window.__omni.setLang), keys: Object.keys(window.__omni || {}).slice(0, 14) }));
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(1800);
await p.evaluate(() => document.getElementById('st-lang').click());
await wait(1000);
await p.evaluate(() => { const m = document.getElementById('lang-modal'); const de = [...m.querySelectorAll('[data-lang]')].find(x => x.getAttribute('data-lang') === 'de'); if (de) de.click(); });
await wait(2800);
const afterSwitch = await p.evaluate(() => ({ lang: document.documentElement.lang, store: localStorage.getItem('omni.lang') }));
await p.reload({ waitUntil: 'networkidle2' });
await wait(2800);
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(2200);
const afterReload = await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  return { lang: document.documentElement.lang, dir: document.documentElement.dir, store: localStorage.getItem('omni.lang'), text: w ? w.innerText.replace(/\s+/g, ' ').slice(0, 70) : 'none' };
});
console.log(JSON.stringify({ api, afterSwitch, afterReload }, null, 1));
await b.close();
