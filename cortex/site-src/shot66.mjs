import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
for (const lang of ['en','ar']) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l);
    localStorage.setItem('omni.files', JSON.stringify([{id:'root',name:'/',folder:true,parent:null},{id:'f1',name:'plan.txt',folder:false,parent:'/',content:'x'},{id:'d1',name:'docs',folder:true,parent:'/'}])); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1500);
  await p.evaluate(() => window.__omni.wm.openApp("store")); await wait(3300);
  await p.screenshot({ path: `/downloads/cortex-v5.66-store-marks-${lang}.png` });
  const r = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return { svg: w.querySelectorAll('svg.mk').length, emoji: (w.innerText.match(/[\u{1F300}-\u{1FAFF}]/gu)||[]).length }; });
  console.log(lang, 'store marks', r.svg, 'emoji left', r.emoji);
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(300);
  await p.evaluate(() => window.__omni.wm.openApp('files')); await wait(900);
  await p.screenshot({ path: `/downloads/cortex-v5.66-files-marks-${lang}.png` });
  await p.close();
}
await b.close();
