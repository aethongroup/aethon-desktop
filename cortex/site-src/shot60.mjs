import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
for (const [lang, name] of [['en','en'],['ar','ar']]) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); localStorage.setItem('omni.searchRecent', JSON.stringify(['creator','notes'])); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' });
  await wait(1600);
  await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(900);
  await p.screenshot({ path: `/downloads/cortex-v5.60-search-recent-${name}.png` });
  await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const el=w.querySelector('#os-input'); el.value='zzqqxx'; el.dispatchEvent(new Event('input',{bubbles:true})); });
  await wait(900);
  await p.screenshot({ path: `/downloads/cortex-v5.60-search-none-${name}.png` });
  await p.close();
}
await b.close();
