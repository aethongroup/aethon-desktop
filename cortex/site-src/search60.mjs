import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1'); localStorage.removeItem('omni.searchRecent'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(800);
const type = async v => { await p.evaluate(v => { const i = document.querySelector('#os-input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(900); };
const dump = async label => {
  const r = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    return { res: (w.querySelector('#os-results') || {}).innerText, data: (w.querySelector('#os-data') || {}).innerText, recent: (w.querySelector('#os-recent') || {}).innerText, da: w.querySelectorAll('[data-da]').length, dr: w.querySelectorAll('[data-r]').length };
  });
  console.log('==', label, JSON.stringify(r));
};
await dump('empty');
await type('a'); await dump('a');
await type('cre'); await dump('cre');
await type('zzqqxx'); await dump('zzqqxx');
await type('notes'); await dump('notes');
const clicked = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const b = w.querySelector('[data-da]'); if (!b) return 'none'; b.click(); return b.dataset.da; });
console.log('clicked data-da:', clicked);
await wait(900);
console.log('recent stored:', await p.evaluate(() => localStorage.getItem('omni.searchRecent')));
await b.close();
