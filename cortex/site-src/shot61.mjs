import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
// 1. EN: search finds a file and opens it
let p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en');
  localStorage.setItem('omni.files', JSON.stringify([{ id:'root', name:'/', folder:true, parent:null }, { id:'f1', name:'week-plan.txt', folder:false, parent:'/', content:'Monday: build\nTuesday: test\nWednesday: ship' }])); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1600);
await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(800);
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const el=w.querySelector('#os-input'); el.value='week'; el.dispatchEvent(new Event('input',{bubbles:true})); }); await wait(800);
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const b=[...w.querySelectorAll('[data-i]')].find(x=>x.innerText.includes('week-plan')); if (b) b.click(); }); await wait(1200);
await p.screenshot({ path: '/downloads/cortex-v5.61-file-from-search-en.png' });
await p.close();
// 2. AR: world clock weekdays and market plan badge
p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ar'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1600);
await p.evaluate(() => window.__omni.wm.openApp('market')); await wait(1000);
await p.screenshot({ path: '/downloads/cortex-v5.61-market-ar.png' });
await p.close();
await b.close();
