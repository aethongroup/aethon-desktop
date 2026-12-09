import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out = []; const ok = (n,c,x='') => out.push(`${c?'ok  ':'FAIL'} ${n} ${x}`);
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('dialog', d => d.accept('x').catch(()=>{}));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ar'); if (!sessionStorage.getItem('e61b')) { localStorage.removeItem('omni.worlds'); sessionStorage.setItem('e61b','1'); } });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1600);
const txt = () => p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ') : ''; });
// create a world from the first free template while the app is in Arabic
await p.evaluate(() => window.__omni.wm.openApp('market')); await wait(1000);
const made = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const b = w.querySelector('[data-it]:not([disabled])'); if (!b) return false; b.click(); return true; });
await wait(1400);
let s = await txt();
ok('market: template world created and opened in Arabic', made && /مسرح الفعاليات/.test(s), s.slice(0, 130));
// the same world found through search, still Arabic
await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(300);
await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(800);
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const el=w.querySelector('#os-input'); el.value='مسرح'; el.dispatchEvent(new Event('input',{bubbles:true})); });
await wait(900);
s = await txt();
ok('search: Arabic query finds the template world by its Arabic name', /مسرح الفعاليات/.test(s), s.slice(0, 140));
// switching to English shows the template name in English, not a frozen Arabic string
await p.evaluate(() => { const m = document.getElementById('lang-modal'); if (m) m.hidden = false; });
await wait(500);
await p.evaluate(() => { const m = document.getElementById('lang-modal'); const b = m && m.querySelector('[data-lang="en"]'); if (b) b.click(); });
await wait(1800);
await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(800);
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const el=w.querySelector('#os-input'); el.value='event'; el.dispatchEvent(new Event('input',{bubbles:true})); });
await wait(900);
s = await txt();
ok('search: the same world shows its English template name in English', /Event Stage/.test(s), s.slice(0, 140));
ok('no page errors', errs.length === 0, JSON.stringify(errs.slice(0,2)));
console.log(out.join('\n'));
await b.close();
