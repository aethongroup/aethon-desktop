import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
async function page(lang){
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((l) => { localStorage.clear(); localStorage.setItem('omni.lang',l); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.intro','{"about":1,"system":1,"network":1,"packages":1,"developer":1,"runtime":1,"marketplace":1,"accounts":1,"cloud":1}'); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1200);
  return p;
}
let p = await page('en');
await p.click('#tb-apps').catch(()=>{}); await wait(900);
await p.screenshot({ path:'/downloads/cortex-v5.77-allapps-en.png' });
// open Network Manager window to see mark in chrome
await p.evaluate(() => window.__omni.wm.openApp('network')); await wait(1000);
await p.screenshot({ path:'/downloads/cortex-v5.77-network-en.png' });
await p.close();
p = await page('ar');
await p.click('#tb-apps').catch(()=>{}); await wait(900);
await p.screenshot({ path:'/downloads/cortex-v5.77-allapps-ar.png' });
await p.close();
await b.close();
console.log('shots done');
