import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
async function page(lang){
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.clear(); localStorage.setItem('omni.lang',l); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1200);
  return p;
}
const p = await page('en');
const bar = await p.evaluate(() => document.querySelector('.os-bat') ? document.querySelector('.os-bat').innerHTML.slice(0,60) : 'no .os-bat');
console.log('statusbar bat:', bar);
await p.click('#tb-apps').catch(()=>{}); await wait(900);
await p.screenshot({ path:'/downloads/cortex-v5.77-allapps-en.png' });
// scroll grid down to see the rest
await p.evaluate(() => { const g=document.querySelector('#screen .os-grid'); const sc=[...document.querySelectorAll('#screen *')].find(e=>e.scrollHeight>e.clientHeight+20); if(sc) sc.scrollTop=sc.scrollHeight; });
await wait(600);
await p.screenshot({ path:'/downloads/cortex-v5.77-allapps-en-2.png' });
await p.close();
const q = await page('ar');
await q.click('#tb-apps').catch(()=>{}); await wait(900);
await q.screenshot({ path:'/downloads/cortex-v5.77-allapps-ar.png' });
await q.close();
await b.close(); console.log('ok');
