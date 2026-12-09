import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.clear(); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); });
await p.goto('http://localhost:8765/', { waitUntil:'networkidle2' }); await wait(1300);
const rows = await p.evaluate(() => {
  const out = [];
  document.querySelectorAll('#screen .app-icon, #screen .dk-app').forEach(el => {
    const svg = el.querySelector('svg'); if (!svg) return;
    out.push([el.textContent.trim().slice(0,26), svg.innerHTML.slice(0,26)]);
  });
  return out;
});
const seen = new Map();
for (const [name, path] of rows) { if (!seen.has(path)) seen.set(path, []); seen.get(path).push(name); }
for (const [path, names] of seen) if (names.length > 1) console.log('DUP:', names.join(' | '));
console.log('total tiles', rows.length, 'unique', seen.size);
await b.close();
