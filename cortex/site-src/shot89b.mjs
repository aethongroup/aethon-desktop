import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','es'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2500);
await p.evaluate(() => { const btn=[...document.querySelectorAll('button')].find(x=>/^(Entrar|Step in)$/.test(x.textContent.trim())); if(btn) btn.click(); }); await wait(1200);
await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(3000);
// find the Permissions heading and scroll it into view
const found = await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  const h = [...w.querySelectorAll('*')].find(e => e.children.length===0 && /^(Permisos)$/.test(e.textContent.trim()));
  if (!h) return false;
  h.scrollIntoView({block:'start'}); return true;
});
await wait(1000);
await p.screenshot({ path: '/downloads/cortex-589-settings-es-perms.png' });
console.log('permissions heading found:', found);
await p.evaluate(() => window.__omni.wm.openApp('home')); await wait(2500);
await p.screenshot({ path: '/downloads/cortex-589-home-es.png' });
console.log('home ok');
await b.close();
