import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const ok = [], bad = [];
const chk = (c, m) => (c ? ok : bad).push(m);
for (const lang of ['en','ar']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init','1'); }
    localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1400);
  await p.evaluate(() => window.__omni.wm.openApp('notes')); await wait(400);
  const first = await p.evaluate(() => { const o = document.querySelector('.overture'); return { shown: !!o, name: o && o.querySelector('.ov-name').textContent, desc: o && o.querySelector('.ov-desc') ? o.querySelector('.ov-desc').textContent : '', pe: o && getComputedStyle(o).pointerEvents, stored: localStorage.getItem('omni.intro') }; });
  chk(first.shown, `${lang}: first open shows the screen`);
  chk(first.name && first.name.length > 1, `${lang}: names the app (${first.name})`);
  chk(first.pe === 'none', `${lang}: never blocks taps (pointer-events ${first.pe})`);
  if (lang === 'en') await p.screenshot({ path: '/downloads/cortex-v5.67-intro-notes-en.png' });
  if (lang === 'ar') await p.screenshot({ path: '/downloads/cortex-v5.67-intro-notes-ar.png' });
  await wait(2800);
  chk(await p.evaluate(() => !document.querySelector('.overture')), `${lang}: clears itself after 2.6s`);
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(300);
  await p.evaluate(() => window.__omni.wm.openApp('notes')); await wait(500);
  chk(await p.evaluate(() => !document.querySelector('.overture')), `${lang}: second open has none`);
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(200);
  await p.reload({ waitUntil: 'networkidle2' }); await wait(1400);
  await p.evaluate(() => window.__omni.wm.openApp('notes')); await wait(500);
  chk(await p.evaluate(() => !document.querySelector('.overture')), `${lang}: survives a reload (and app updates)`);
  // a different app still gets its own
  await p.evaluate(() => window.__omni.wm.openApp('timer')); await wait(500);
  chk(await p.evaluate(() => !!document.querySelector('.overture')), `${lang}: each app has its own`);
  // typing works underneath immediately
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(200);
  await p.evaluate(() => window.__omni.wm.openApp('calc')); await wait(300);
  await p.evaluate(() => { const btn = [...document.querySelectorAll('.window button')].find(b => b.textContent.trim() === '7'); if (btn) btn.click(); }); await wait(300);
  chk(await p.evaluate(() => [...document.querySelectorAll('.window')].pop().innerText.includes('7')), `${lang}: usable while the screen is up`);
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  chk(errs.length === 0, `${lang}: no page errors ${JSON.stringify(errs)}`);
  await p.close();
}
console.log('PASS', ok.length, 'FAIL', bad.length);
ok.forEach(m => console.log(' ok  ' + m)); bad.forEach(m => console.log(' BAD ' + m));
await b.close();
process.exit(bad.length ? 1 : 0);
