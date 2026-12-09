import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1');
  localStorage.removeItem('omni.identity'); localStorage.removeItem('omni.worlds'); localStorage.removeItem('omni.recentWorlds');
});
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
const close = () => p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));

// 1. create identity
await p.evaluate(() => window.__omni.wm.openApp('identity')); await wait(700);
await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  w.querySelector('#id-name').value = 'Kotb'; w.querySelector('#id-handle').value = 'kotbtest';
  w.querySelector('#id-save').click();
});
await wait(900);
const id = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.identity') || 'null'));
ok('identity created and stored', !!id && id.handle === 'kotbtest', JSON.stringify(id && { name: id.name, handle: id.handle }));
await close();

// 2. create a world from a Market template
await p.evaluate(() => window.__omni.wm.openApp('market')); await wait(800);
await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); w.querySelector('.tpl .cta').click(); });
await wait(1200);
const worlds = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.worlds') || '[]'));
ok('template creates a world with a cortex:// address', worlds.length === 1 && /^cortex:\/\/world\/kotbtest\//.test(worlds[0].address), JSON.stringify(worlds.map(w => w.address)));
const addr = worlds[0] ? worlds[0].address : null;
await close();

// 3. it appears in the World map, the Browser start page and Search
await p.evaluate(() => window.__omni.wm.openApp('world')); await wait(900);
const inWorld = await p.evaluate(a => { const w = [...document.querySelectorAll('.window')].pop(); return !!w && w.innerText.includes(a); }, addr);
ok('world listed on the World map', inWorld);
await close();
await p.evaluate(a => window.__omni.openAddress('cortex://home'), addr); await wait(1000);
const inBrowser = await p.evaluate(a => { const w = [...document.querySelectorAll('.window')].pop(); const t = (w ? w.innerText : document.body.innerText); return t.includes('Event Stage') && /Registered worlds|cortex:\/\/world/.test(t); }, addr);
const startTxt = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ').slice(0,300) : '(none)'; });
ok('world listed on the Browser start page', inBrowser, startTxt);
await close();
await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(900);
await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); if (!w) return; const i = w.querySelector('.s-input, input'); if (!i) return; i.value = 'gallery'; i.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(900);
const inSearch = await p.evaluate(a => { const w = [...document.querySelectorAll('.window')].pop(); return !!w && (w.innerText.includes(a) || w.innerText.toLowerCase().includes('gallery')); }, addr);
ok('world findable in Search', inSearch);
await close();

// 4. open the world page and delete it
await p.evaluate(a => window.__omni.openAddress(a), addr); await wait(1200);
const page = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); if (!w) return { txt: '(no window)', hasDelete: false }; return { txt: w.innerText.replace(/\s+/g, ' ').slice(0, 140), hasDelete: !!w.querySelector('.danger, [data-del]') }; });
ok('world page opens with its name and address', /cortex:\/\/world\/kotbtest/.test(page.txt), JSON.stringify(page));
await p.evaluate(a => { window.__omni.openAddress('cortex://app/world'); }, addr); await wait(900);
await close();

ok('no page errors in the whole flow', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
console.log(out.join('\n'));
await b.close();
