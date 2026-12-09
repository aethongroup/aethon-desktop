import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('dialog', d => d.accept('x').catch(() => {}));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1');
  if (!sessionStorage.getItem('e2e61.seeded')) {
    localStorage.setItem('omni.files', JSON.stringify([
      { id: 'root', name: '/', folder: true, parent: null },
      { id: 'f1', name: 'alpha-report.txt', folder: false, parent: '/', content: 'hello from alpha report' },
      { id: 'd1', name: 'docs', folder: true, parent: '/' },
      { id: 'f2', name: 'inside.txt', folder: false, parent: '/docs', content: 'inside docs folder' },
    ]));
    sessionStorage.setItem('e2e61.seeded', '1');
  }
});
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
const openApp = a => p.evaluate(x => window.__omni.wm.openApp(x), a);
const closeAll = () => p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
const txt = () => p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g, ' ') : ''; });
const typeIn = async (sel, val) => { for (let i = 0; i < 25; i++) { const d = await p.evaluate((s, v) => { const w = [...document.querySelectorAll('.window')].pop(); if (!w) return false; const el = w.querySelector(s); if (!el) return false; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return true; }, sel, val); if (d) return true; await wait(200); } return false; };
const clickText = async (needle, sel = '[data-i]') => { for (let i = 0; i < 20; i++) { const d = await p.evaluate((n, s) => { const w = [...document.querySelectorAll('.window')].pop(); if (!w) return false; const el = [...w.querySelectorAll(s)].find(x => x.innerText.includes(n)); if (!el) return false; el.click(); return true; }, needle, sel); if (d) return true; await wait(200); } return false; };

// 1. search finds the file and opens its contents
await openApp('search'); await wait(900);
await typeIn('#os-input', 'alpha'); await wait(900);
let s = await txt();
ok('search: file result appears', /alpha-report/.test(s), s.slice(0, 120));
await clickText('alpha-report'); await wait(1200);
s = await txt();
const ta2 = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const t = w && w.querySelector('textarea'); return t ? t.value : 'NO-TEXTAREA'; });
ok('search: tapping a file result opens the file itself', /hello from alpha report/.test(ta2) && /alpha-report/.test(s), String(ta2).slice(0, 80));

// 2. plain Files open still shows the folder list
await closeAll(); await wait(400);
await openApp('files'); await wait(1000);
s = await txt();
ok('files: normal open still shows the folder list', /docs/.test(s) && /alpha-report/.test(s) && !/Back/.test(s), s.slice(0, 160));

// 3. tapping a file inside Files still opens it
await clickText('inside', '[data-id]'); await wait(300);
await clickText('docs', '[data-id]'); await wait(700);
s = await txt();
ok('files: opening the docs folder lists its file', /inside\.txt/.test(s), s.slice(0, 140));
await clickText('inside.txt', '[data-id]'); await wait(900);
const ta = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const t = w && w.querySelector('textarea'); return t ? t.value : 'NO-TEXTAREA'; });
ok('files: tapping the file opens its text', /inside docs folder/.test(ta), String(ta).slice(0, 80));

// 4. a folder found in search opens that folder
await closeAll(); await wait(400);
await openApp('search'); await wait(900);
await typeIn('#os-input', 'docs'); await wait(900);
await clickText('docs'); await wait(1200);
s = await txt();
ok('search: tapping a folder result opens that folder', /inside\.txt/.test(s) && !/Empty folder/.test(s), s.slice(0, 160));

// 5. recent search recorded for the file open
const recent = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.searchRecent') || '[]'));
ok('search: opening a result records the query', recent.length >= 1 && recent.includes('alpha'), JSON.stringify(recent));

ok('no page errors across all flows', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
console.log(out.join('\n'));
await b.close();
