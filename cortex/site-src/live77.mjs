import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); });
await p.goto('https://cortex-datum.pages.dev/', { waitUntil:'networkidle2' }); await wait(1800);
const bat = await p.evaluate(() => document.querySelector('.os-bat').innerHTML.slice(0,40));
await p.click('#tb-apps').catch(()=>{}); await wait(1000);
const marks = await p.evaluate(() => {
  const out = {};
  document.querySelectorAll('#screen .app-icon, #screen .dk-app').forEach(el => {
    const svg = el.querySelector('svg'); const n = el.textContent.trim().slice(0,30);
    if (svg) out[n] = svg.innerHTML.length;
  });
  return out;
});
const sys = ['System Control Center','Network Manager','Update & Package Manager','Developer Studio','App Runtime','CORTEX App Marketplace','Developer Accounts','Cloud Identity & Sync'];
const lens = sys.map(s => marks[s]);
console.log('bat', bat);
console.log('system mark lengths', JSON.stringify(lens), 'distinct', new Set(lens.filter(Boolean)).size);
await p.screenshot({ path:'/downloads/cortex-live-v5.77-allapps-en.png' });
console.log('pageerrors', errs.length, errs.slice(0,2));
await b.close();
