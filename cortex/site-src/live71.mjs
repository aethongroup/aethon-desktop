import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const ok=[],bad=[]; const chk=(c,m)=>(c?ok:bad).push(m);
for (const lang of ['en','ar']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.evaluateOnNewDocument((l) => { localStorage.clear(); localStorage.setItem('omni.lang', l); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil:'networkidle2' }); await wait(1600);
  await p.evaluate(() => window.__omni.wm.openApp('files')); await wait(500);
  const t = await p.evaluate(() => { const o=document.querySelector('.overture'); return o && o.querySelector('.ov-desc') ? o.querySelector('.ov-desc').textContent : ''; });
  chk(t.includes(lang==='ar' ? 'ملفاتك' : 'Your files'), `live ${lang}: files intro shows its own line (${t.slice(0,36)})`);
  if (lang==='ar') await p.screenshot({ path:'/downloads/cortex-live-v5.71-intro-files-ar.png' });
  chk(errs.length===0, `live ${lang}: no page errors ${JSON.stringify(errs)}`);
  await p.close();
}
console.log('PASS',ok.length,'FAIL',bad.length); ok.forEach(m=>console.log(' ok  '+m)); bad.forEach(m=>console.log(' BAD '+m));
await b.close(); process.exit(bad.length?1:0);
