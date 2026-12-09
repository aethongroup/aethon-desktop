import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const ok=[],bad=[]; const chk=(c,m)=>(c?ok:bad).push(m);
for (const lang of ['en','ar']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.evaluateOnNewDocument((l) => { localStorage.clear(); localStorage.setItem('omni.lang', l); localStorage.setItem('aethon_splash_i','0'); }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil:'networkidle2' }); await wait(1800);
  const w = await p.evaluate(() => { const el=document.querySelector('.welcome'); return el ? el.innerText : ''; });
  chk(/DATUM/.test(w) && !/AETHON/.test(w), `live ${lang}: first-open screen says by DATUM`);
  if (lang==='ar') await p.screenshot({ path:'/downloads/cortex-live-v5.72-welcome-ar.png' });
  await p.click('.wl-go'); await wait(400);
  await p.evaluate(() => window.__omni.wm.openApp('about')); await wait(900);
  const about = await p.evaluate(() => [...document.querySelectorAll('.window')].pop().innerText);
  chk(/DATUM/.test(about) && !/AETHON/.test(about), `live ${lang}: about says DATUM`);
  if (lang==='en') await p.screenshot({ path:'/downloads/cortex-live-v5.72-about-en.png' });
  chk(errs.length===0, `live ${lang}: no page errors ${JSON.stringify(errs)}`);
  await p.close();
}
console.log('PASS',ok.length,'FAIL',bad.length); ok.forEach(m=>console.log(' ok  '+m)); bad.forEach(m=>console.log(' BAD '+m));
await b.close(); process.exit(bad.length?1:0);
