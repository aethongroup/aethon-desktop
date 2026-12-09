import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out = []; const ok = (n,c,x='') => out.push(`${c?'ok  ':'FAIL'} ${n} ${x}`);
const APK = 'https://github.com/aethongroup/aethon-desktop/releases/download/cortex-android-v5.15.1/CORTEX-Android-5.15.1.apk';
for (const lang of ['en','ar']) {
  const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0,120)));
  p.on('dialog', d => d.accept('x').catch(()=>{}));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1500);
  await p.evaluate(() => window.__omni.wm.openApp('store')); await wait(1000);
  const s = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ') : ''; });
  ok(`store ${lang}: the Android download entry is shown`, /CORTEX Android 5\.15\.1/.test(s) && /2\.2 MB/.test(s) && /82bb5141/.test(s), s.slice(0, 120));
  ok(`store ${lang}: the entry says where it comes from`, lang === 'ar' ? /DATUM/.test(s) : /DATUM release page/.test(s), s.slice(0, 160));
  const btn = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const b=w.querySelector('[data-apk]'); return !!b; });
  ok(`store ${lang}: there is a Download button`, btn, String(btn));
  await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); w.querySelector('[data-apk]').click(); }); await wait(800);
  const url = await p.evaluate(() => (window.__opened && window.__opened[0]) || '');
  ok(`store ${lang}: Download opens the release APK address`, String(url).includes('CORTEX-Android-5.15.1.apk'), String(url).slice(0, 90));
  ok(`store ${lang}: no page errors`, errs.length === 0, JSON.stringify(errs.slice(0,2)));
  await p.screenshot({ path: `/downloads/cortex-v5.65-store-android-${lang}.png` });
  await p.close();
}
console.log(out.join('\n'));
await b.close();
