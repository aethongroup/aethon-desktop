import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const ok=[],bad=[]; const chk=(c,m)=>(c?ok:bad).push(m);
for (const lang of ['en','ar','ru','hi']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.evaluateOnNewDocument((l) => { localStorage.clear(); localStorage.setItem('omni.lang', l); localStorage.setItem('aethon_splash_i','0'); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1300);
  const w = await p.evaluate(() => { const el=document.querySelector('.welcome'); return el ? el.innerText : ''; });
  chk(/DATUM/.test(w) && !/AETHON/.test(w), `${lang}: welcome shows DATUM (${w.replace(/\n/g,' | ').slice(0,60)})`);
  if (lang==='en') await p.screenshot({ path:'/downloads/cortex-v5.72-welcome-datum-en.png' });
  if (lang==='ar') await p.screenshot({ path:'/downloads/cortex-v5.72-welcome-datum-ar.png' });
  await p.click('.wl-go'); await wait(400);
  await p.evaluate(() => window.__omni.wm.openApp('about')); await wait(900);
  const about = await p.evaluate(() => [...document.querySelectorAll('.window')].pop().innerText);
  chk(/DATUM/.test(about) && !/AETHON/.test(about), `${lang}: about copy shows DATUM`);
  if (lang==='en') await p.screenshot({ path:'/downloads/cortex-v5.72-about-datum-en.png' });
  chk(errs.length===0, `${lang}: no page errors ${JSON.stringify(errs)}`);
  await p.close();
}
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); });
await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1200);
const sweep = await p.evaluate(async () => {
  const out = [];
  const ids = ['home','browser','files','search','world','identity','creator','market','tvhome','store','settings','about','network','developer','cloud-sync','packages','runtime','marketplace','developer-accounts','iptv','calc','notes','timer','convert','todo','clock'];
  for (const id of ids) {
    try { window.__omni.wm.openApp(id); } catch (e) { continue; }
    await new Promise(r => setTimeout(r, 260));
    const w = [...document.querySelectorAll('.window')].pop();
    const txt = w ? w.innerText : '';
    if (/AETHON|Aethon/.test(txt)) out.push(id);
    document.querySelectorAll('.window .w-close').forEach(x => x.click());
    await new Promise(r => setTimeout(r, 60));
  }
  return out;
});
chk(sweep.length===0, 'no AETHON text in any of 26 app screens: '+JSON.stringify(sweep));
await p.close();
console.log('PASS',ok.length,'FAIL',bad.length); ok.forEach(m=>console.log(' ok  '+m)); bad.forEach(m=>console.log(' BAD '+m));
await b.close(); process.exit(bad.length?1:0);
