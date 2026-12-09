import puppeteer from 'puppeteer-core';
import { cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const SITE = '/tmp/swsite';
rmSync(SITE, { recursive: true, force: true });
mkdirSync(SITE, { recursive: true });
cpSync('/tmp/merge/public', SITE, { recursive: true });

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1'); });
await p.goto('http://localhost:8766/', { waitUntil: 'networkidle2', timeout: 20000 });
await p.evaluate(() => navigator.serviceWorker.ready);
await wait(2500);
const before = await p.evaluate(async () => ({
  keys: (await caches.keys()).slice().sort(),
  controlled: !!navigator.serviceWorker.controller,
  app: !!document.querySelector('.app-icon, .os-grid, .home, #home-native'),
}));

// deploy a new build: only the cache stamp changes
const swPath = SITE + '/sw.js';
const src = readFileSync(swPath, 'utf8');
const stamp = (src.match(/const CACHE = '([^']+)'/) || [])[1];
writeFileSync(swPath, src.replace(/const CACHE = '[^']+'/, "const CACHE = 'cortex-209912312359'"));
await p.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) await reg.update();
});
await wait(4000);
await p.reload({ waitUntil: 'networkidle2' });
await wait(2500);
const after = await p.evaluate(async () => ({
  keys: (await caches.keys()).slice().sort(),
  controlled: !!navigator.serviceWorker.controller,
  app: !!document.querySelector('.app-icon, .os-grid, .home, #home-native'),
}));
// offline boot from the new cache
await p.setOfflineMode(true);
await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
await wait(2000);
const offline = await p.evaluate(() => ({ booted: !!document.querySelector('.app-icon, .os-grid, .home, #home-native, .window'), len: document.body.innerText.length }));
await p.setOfflineMode(false);

const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
ok('SW installs and controls the page', before.controlled && before.keys.length >= 1, JSON.stringify(before));
ok('new cache stamp replaces the old cache', after.keys.includes('cortex-209912312359') && !after.keys.includes(stamp), JSON.stringify({ stamp, after: after.keys }));
ok('page still boots after the update', after.app && after.controlled, JSON.stringify(after));
ok('offline boot from cache after update', offline.booted && offline.len > 200, JSON.stringify(offline));
ok('no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 2)));
console.log(out.join('\n'));
await b.close();
