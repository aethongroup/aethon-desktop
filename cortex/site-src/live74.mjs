import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const ok=[],bad=[]; const chk=(c,m)=>(c?ok:bad).push(m);
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('omni.intro','{"browser":1,"files":1,"identity":1}'); localStorage.setItem('aethon_splash_i','0'); });
await p.goto('https://cortex-datum.pages.dev/', { waitUntil:'networkidle2' }); await wait(1800);
const home = await p.evaluate(() => { const re=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu; return [...new Set((document.getElementById('screen').innerText.match(re)||[]))]; });
chk(home.length===0, 'live home screen has no emoji glyphs: '+home.join(' '));
for (const id of ['browser','files','identity','store']) {
  await p.evaluate((i) => window.__omni.wm.openApp(i), id); await wait(800);
  const g = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const re=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu; return [...new Set((w.innerText.match(re)||[]))].filter(x=>x!=='✕'); });
  chk(g.length===0, `live ${id}: no emoji left (${g.join(' ')})`);
  if (id==='browser') await p.screenshot({ path:'/downloads/cortex-live-v5.74-browser-en.png' });
  if (id==='identity') await p.screenshot({ path:'/downloads/cortex-live-v5.74-identity-en.png' });
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(200);
}
chk(errs.length===0, 'live: no page errors '+JSON.stringify(errs));
console.log('PASS',ok.length,'FAIL',bad.length); ok.forEach(m=>console.log(' ok  '+m)); bad.forEach(m=>console.log(' BAD '+m));
await b.close(); process.exit(bad.length?1:0);
