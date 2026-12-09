import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const ok=[],bad=[]; const chk=(c,m)=>(c?ok:bad).push(m);
for (const [lang, expect] of [['en','Nothing leaves this screen'],['ar','لا شيء يخرج'],['de','']]) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.evaluateOnNewDocument((l) => { localStorage.clear(); localStorage.setItem('omni.lang', l); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1200);
  await p.evaluate(() => window.__omni.wm.openApp('calc')); await wait(500);
  const txt = await p.evaluate(() => { const o=document.querySelector('.overture'); return o && o.querySelector('.ov-desc') ? o.querySelector('.ov-desc').textContent : ''; });
  if (expect) chk(txt.includes(expect), `${lang}: own line shown (${txt.slice(0,40)})`);
  else chk(txt.length > 8 && !/[\u0600-\u06FF]/.test(txt), `${lang}: falls back to the translated description (${txt.slice(0,40)})`);
  if (lang==='en') await p.screenshot({ path:'/downloads/cortex-v5.71-intro-calc-en.png' });
  if (lang==='ar') await p.screenshot({ path:'/downloads/cortex-v5.71-intro-calc-ar.png' });
  chk(errs.length===0, `${lang}: no page errors ${JSON.stringify(errs)}`);
  await p.close();
}
console.log('PASS',ok.length,'FAIL',bad.length); ok.forEach(m=>console.log(' ok  '+m)); bad.forEach(m=>console.log(' BAD '+m));
await b.close(); process.exit(bad.length?1:0);
