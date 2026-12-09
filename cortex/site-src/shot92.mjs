import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
async function mk(lang){ const p=await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:360,height:900,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(l=>{localStorage.setItem('aethon_splash_i','0');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('omni.lang',l);localStorage.removeItem('omni.intro');},lang);
  await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'networkidle2'}); await wait(2500); return p; }
// fr welcome button
let p = await mk('fr');
const wl = await p.evaluate(() => { const el=document.querySelector('.wl-go'); return el ? el.textContent : null; });
console.log('FR welcome button:', wl);
await p.screenshot({ path: '/downloads/cortex-593-welcome-fr.png' });
await p.close();
// de screens
p = await mk('de');
await p.evaluate(() => { const btn=document.querySelector('#lockscreen .lk-btn'); if(btn) btn.click(); }); await wait(1200);
await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(3000);
await p.screenshot({ path: '/downloads/cortex-593-settings-de.png' });
const f = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const h=[...w.querySelectorAll('*')].find(e=>e.children.length===0&&/^Berechtigungen$/.test(e.textContent.trim())); if(!h) return false; h.scrollIntoView({block:'start'}); return true; });
await wait(1000);
await p.screenshot({ path: '/downloads/cortex-593-settings-de-perms.png' });
console.log('de perms found:', f, 'overflow:', await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth));
await b.close();
