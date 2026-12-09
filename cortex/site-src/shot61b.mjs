import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1600);
await p.evaluate(() => window.__omni.wm.openApp('market')); await wait(1000);
await p.screenshot({ path: '/downloads/cortex-v5.61-market-en.png' });
// does this Chrome render these emoji at all?
console.log(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 20; const x = c.getContext('2d'); x.font = '16px sans-serif'; const m = (s) => { x.clearRect(0,0,40,20); x.fillText(s, 2, 16); return x.getImageData(0,0,40,20).data.some(v => v !== 0); }; return ['🎤','🧪','🏠','🎓'].map(e => e + ':' + m(e)).join(' '); }));
await b.close();
