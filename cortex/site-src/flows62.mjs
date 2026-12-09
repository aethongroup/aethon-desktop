import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out = []; const ok = (n,c,x='') => out.push(`${c?'ok  ':'FAIL'} ${n} ${x}`);
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('dialog', d => d.accept('x').catch(()=>{}));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en');
  if (!sessionStorage.getItem('e62')) {
    localStorage.setItem('omni.notes', JSON.stringify([{ text: 'buy milk and bread', time: 1 }, { text: 'call the dentist', time: 2 }]));
    localStorage.setItem('omni.todos', JSON.stringify([{ text: 'call mom on friday', done: false, time: 1 }, { text: 'renew passport', done: false, time: 2 }]));
    sessionStorage.setItem('e62','1');
  }
});
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1500);
const txt = () => p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g,' ') : ''; });
const closeAll = () => p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
const search = async (q) => { await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(700); await p.evaluate((v) => { const w=[...document.querySelectorAll('.window')].pop(); const el=w.querySelector('#os-input'); el.value=v; el.dispatchEvent(new Event('input',{bubbles:true})); }, q); await wait(800); };
const tapData = async (needle) => p.evaluate((n) => { const w=[...document.querySelectorAll('.window')].pop(); const b=[...w.querySelectorAll('[data-da]')].find(x=>x.innerText.includes(n)); if(!b) return false; b.click(); return true; }, needle);

// note row opens that note, filtered
await search('milk');
let s = await txt();
ok('search: the note shows up under notes and tasks, with no "nothing found" line', /buy milk and bread/.test(s) && !/No local results/.test(s), s.slice(0, 120));
const tapped = await tapData('buy milk'); await wait(1000);
s = await txt();
ok('search: tapping a note opens Notes filtered to that note', tapped && /buy milk and bread/.test(s) && !/call the dentist/.test(s), s.slice(0, 160));
ok('search: the filtered view says so and offers Show all', /Filtered to your search/.test(s) && /Show all/.test(s), s.slice(0, 160));
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const b=w.querySelector('#note-clr'); if (b) b.click(); }); await wait(700);
s = await txt();
ok('notes: Show all restores every note', /buy milk and bread/.test(s) && /call the dentist/.test(s), s.slice(0, 160));

// task row opens Tasks filtered to that task
await closeAll(); await wait(300);
await search('mom');
const tapped2 = await tapData('call mom'); await wait(1000);
s = await txt();
ok('search: tapping a task opens Tasks filtered to that task', tapped2 && /call mom on friday/.test(s) && !/renew passport/.test(s), s.slice(0, 160));
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const b=w.querySelector('#td-qclr'); if (b) b.click(); }); await wait(700);
s = await txt();
ok('tasks: Show all restores every task', /renew passport/.test(s), s.slice(0, 140));

// plain open still unfiltered
await closeAll(); await wait(300);
await p.evaluate(() => window.__omni.wm.openApp('notes')); await wait(900);
s = await txt();
ok('notes: a plain open shows everything with no filter banner', /call the dentist/.test(s) && !/Filtered to your search/.test(s), s.slice(0, 140));

ok('no page errors', errs.length === 0, JSON.stringify(errs.slice(0,2)));
console.log(out.join('\n'));
await b.close();
