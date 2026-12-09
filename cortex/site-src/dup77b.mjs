import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); });
await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1300);
const rows = await p.evaluate(() => [...document.querySelectorAll('#screen .app-icon, #screen .dk-app')].map(el => {
  const svg = el.querySelector('svg');
  return [el.textContent.trim().slice(0,28), svg ? svg.innerHTML.slice(0,20) : 'NOSVG'];
}));
rows.forEach(([n,pa]) => console.log(n, '=>', pa));
await b.close();
