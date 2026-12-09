import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out = []; const ok = (n,c,x='') => out.push(`${c?'ok  ':'FAIL'} ${n} ${x}`);
for (const lang of ['en','ar']) {
  const p = await b.newPage(); const errs = []; const csp = [];
  p.on('pageerror', e => errs.push(String(e).slice(0,120)));
  p.on('console', m => { if (m.type()==='error' && /Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0,100)); });
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2', timeout: 30000 }); await wait(2500);
  const ver = await p.evaluate(() => document.querySelector('script[src*="app.js"]')?.getAttribute('src'));
  ok(`live ${lang}: serves v5.65`, ver === '/app.js?v=565', String(ver));
  await p.evaluate(() => window.__omni.wm.openApp('store')); await wait(1200);
  const s = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ') : ''; });
  ok(`live ${lang}: the store shows the Android download`, /CORTEX Android 5\.15\.1/.test(s) && /82bb5141/.test(s), s.slice(0, 90));
  await p.evaluate(() => { window.__opened=[]; window.open=(u)=>{window.__opened.push(String(u)); return null;}; });
  await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const b=w.querySelector('[data-apk]'); if (b) b.click(); }); await wait(700);
  const url = await p.evaluate(() => (window.__opened && window.__opened[0]) || '');
  ok(`live ${lang}: Download points at the release APK`, url.includes('CORTEX-Android-5.15.1.apk'), url.slice(0, 80));
  await p.screenshot({ path: `/downloads/cortex-live-v5.65-store-${lang}.png` });
  ok(`live ${lang}: no page errors or CSP refusals`, errs.length === 0 && csp.length === 0, JSON.stringify({e:errs.slice(0,1),c:csp.slice(0,1)}));
  await p.close();
}
console.log(out.join('\n'));
await b.close();
