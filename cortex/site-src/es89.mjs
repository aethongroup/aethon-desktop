import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','es'); localStorage.removeItem('omni.intro'); });
await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(2500);
await p.evaluate(() => { const btn=[...document.querySelectorAll('button')].find(x=>/^(Entrar|Step in)$/.test(x.textContent.trim())); if(btn) btn.click(); }); await wait(1000);
// language modal
await p.evaluate(() => document.querySelector('[data-act="lang"],#tb-lang,.tb-lang')?.click());
await wait(1200);
const modal = await p.evaluate(() => { const m=document.getElementById('lang-modal'); return m && !m.hidden ? m.innerText.replace(/\n+/g,' | ').slice(0,300) : 'modal not open'; });
console.log('ES MODAL:', modal);
await p.screenshot({ path: '/downloads/cortex-589-langmodal-es.png' });
await p.keyboard.press('Escape'); await wait(600);
// home overture
await p.evaluate(() => window.__omni.wm.openApp('home')); await wait(2500);
const ov = await p.evaluate(() => document.body.innerText.replace(/\n+/g,' | ').slice(0,240));
console.log('HOME:', ov);
await p.screenshot({ path: '/downloads/cortex-589-home-es-live.png' });
await b.close();
