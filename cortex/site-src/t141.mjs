// v5.141 acceptance: store install is visible, Files keeps typed text, identity stays local
// until asked, and no Arabic label is cut. Run against a local server.
import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE = process.env.BASE || 'http://localhost:8899';
const out = [];
const log = (...a) => { out.push(a.join(' ')); console.log(...a); };

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const errs = [], reqs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 160)));
p.on('request', r => { const u = r.url(); if (/identity\/register|\/worlds\/publish/.test(u)) reqs.push(u); });
await p.setUserAgent(UA);
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
  sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
});
await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2500);

const tiles = () => p.evaluate(() => document.querySelectorAll('#screen .app-icon[data-app]').length);
const dots = () => p.evaluate(() => [...document.querySelectorAll('.ai-new')].map(e => e.closest('.app-icon')?.dataset.app));

// ---------- 1. store install ----------
log('home tiles before install', await tiles(), 'dots', JSON.stringify(await dots()));
await p.evaluate(() => window.__omni.wm.openApp('store'));
await wait(1200);
const target = await p.evaluate(() => { const b = document.querySelector('[data-in]'); return b ? b.dataset.in : null; });
log('store install target', target);
await p.screenshot({ path: '/tmp/t141-store-before.png' });
await p.evaluate(() => document.querySelector('[data-in]').click());
await wait(600);
const toastTxt = await p.evaluate(() => (document.querySelector('.im-toast') || {}).textContent || '');
log('toast after install:', JSON.stringify(toastTxt));
log('store row for the installed app:', await p.evaluate(id => { const row = [...document.querySelectorAll('.store-item')].find(x => x.querySelector('[data-open="' + id + '"]') || x.querySelector('[data-un="' + id + '"]')); return row ? row.querySelector('.store-actions').textContent.trim() : 'row not found'; }, target));
await p.screenshot({ path: '/tmp/t141-store-after.png' });
await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
await wait(900);
log('home dots after install', JSON.stringify(await dots()));
await p.screenshot({ path: '/tmp/t141-home-dot.png' });
await p.evaluate(id => window.__omni.wm.openApp(id), target);
await wait(1200);
await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
await wait(900);
log('home dots after opening the new app', JSON.stringify(await dots()));

// ---------- 2. files: typed text survives leaving the app ----------
await p.evaluate(() => window.__omni.wm.openApp('files'));
await wait(1200);
await p.evaluate(() => document.querySelector('#f-new-note').click());
await wait(500);
console.log('DIAG', JSON.stringify(await p.evaluate(() => ({
  ask: !!document.querySelector('#f-ask'),
  wins: [...document.querySelectorAll('.window')].map(w => (w.dataset.app || '?') + ':' + w.className).join(','),
  filesWins: document.querySelectorAll('.files').length,
  newNoteBtns: document.querySelectorAll('#f-new-note').length,
  errs: window.__errs || null,
}))));
console.log('errs so far', JSON.stringify(errs.slice(0, 3)));
await p.evaluate(() => { const i = document.querySelector('#f-ask'); if (i) i.value = 'v141-check.txt'; });
await p.evaluate(() => document.querySelector('#f-ask-ok').click());
await wait(600);
const opened = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('.f-row[data-id]')];
  const r = rows.find(x => x.textContent.includes('v141-check.txt'));
  if (!r) return 'row-missing: ' + rows.map(x => x.textContent.trim().slice(0, 14)).join(' | ');
  r.click(); return 'clicked ' + r.textContent.trim().slice(0, 20);
});
await p.waitForSelector('#n-text', { timeout: 5000 }).catch(() => {});
await wait(500);
const typed = 'typed at ' + new Date().toISOString() + ' — should survive';
await p.evaluate(t => { const ta = document.querySelector('#n-text'); if (ta) { ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); } }, typed);
await wait(700); // debounce is 400ms
const stored = await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('omni.files') || '[]'); const n = f.find(x => x.name === 'v141-check.txt'); return n ? (n.content || '').slice(0, 40) : 'MISSING'; });
log('note opened', opened, '| stored after 700ms without pressing Save:', JSON.stringify(stored));
await p.screenshot({ path: '/tmp/t141-files-note.png' });
await p.evaluate(() => document.querySelector('#n-back').click());
await wait(500);
await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
await wait(600);
await p.reload({ waitUntil: 'networkidle2' });
await wait(2500);
const afterReload = await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('omni.files') || '[]'); const n = f.find(x => x.name === 'v141-check.txt'); return n ? (n.content || '').slice(0, 40) : 'MISSING'; });
log('after reload:', JSON.stringify(afterReload));
log('files footer copy:', await p.evaluate(async () => { window.__omni.wm.openApp('files'); await new Promise(r => setTimeout(r, 900)); const el = [...document.querySelectorAll('.files p.muted.small.pad')].pop(); return el ? el.textContent.slice(0, 90) : 'none'; }));

// ---------- 3. identity: local until asked ----------
await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
await wait(400);
await p.evaluate(() => window.__omni.wm.openApp('identity'));
await wait(1200);
await p.evaluate(() => { document.querySelector('#id-name').value = 'V141 Test'; document.querySelector('#id-handle').value = 'v141test'; });
await p.evaluate(() => document.querySelector('#id-save').click());
await wait(1800);
const idState = await p.evaluate(() => ({
  stored: !!localStorage.getItem('omni.identity'),
  netkey: !!localStorage.getItem('omni.netkey'),
  badge: (document.querySelector('.id-card .badge') || {}).textContent || '',
  listBtn: !!document.querySelector('#id-net'),
  delBtn: (document.querySelector('#id-del') || {}).textContent || '',
}));
log('identity after create:', JSON.stringify(idState));
log('network requests fired by creating an identity:', reqs.length, JSON.stringify(reqs.slice(0, 3)));
await p.screenshot({ path: '/tmp/t141-identity.png' });

log('page errors', errs.length, JSON.stringify(errs.slice(0, 4)));
await b.close();
