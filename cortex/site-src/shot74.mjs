import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('omni.intro','{"browser":1,"files":1,"identity":1,"notes":1}'); localStorage.setItem('aethon_splash_i','0');
  localStorage.setItem('omni.files', JSON.stringify([{id:'root',name:'/',folder:true,parent:null},{id:'f1',name:'plan.txt',folder:false,parent:'/',content:'x'}])); });
await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1400);
await p.screenshot({ path:'/downloads/cortex-v5.74-home-topbar-en.png' });
for (const id of ['browser','files','identity','notes']) {
  await p.evaluate((i) => window.__omni.wm.openApp(i), id); await wait(700);
  await p.screenshot({ path:'/downloads/cortex-v5.74-'+id+'-en.png' });
  const g = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const re=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu; return (w.innerText.match(re)||[]).filter((v,i,a)=>a.indexOf(v)===i); });
  console.log(id, 'glyphs:', g.join(' '));
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(150);
}
console.log('errors', JSON.stringify(errs));
await b.close();
