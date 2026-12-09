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
  if (!sessionStorage.getItem('e64')) {
    localStorage.setItem('omni.notes', JSON.stringify([{ text: 'buy milk and bread', time: 1700000000000 }, { text: 'milk the cow at noon', time: 1700000001000 }, { text: 'call the dentist', time: 1700000002000 }]));
    sessionStorage.setItem('e64','1');
  }
});
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(1500);
await p.evaluate(() => window.__omni.wm.openApp('search')); await wait(800);
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const el=w.querySelector('#os-input'); el.value='milk'; el.dispatchEvent(new Event('input',{bubbles:true})); }); await wait(800);
const nRows = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return [...w.querySelectorAll('[data-da]')].filter(x => x.dataset.da === 'notes').length; });
ok('search: both notes with the word are listed', nRows === 2, String(nRows));
const tapped = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const rows=[...w.querySelectorAll('[data-da]')].filter(x => x.dataset.da === 'notes'); const r = rows[1]; if (!r) return null; r.click(); return r.dataset.nid; });
await wait(1200);
const state = await p.evaluate(() => {
  const w = [...document.querySelectorAll('.window')].pop();
  const hl = w.querySelector('.note-item.hl');
  const ids = JSON.parse(localStorage.getItem('omni.notes') || '[]').map(n => !!n.id);
  return { hlText: hl ? hl.innerText.replace(/\s+/g, ' ') : null, allHaveIds: ids.every(Boolean), count: ids.length };
});
ok('notes: every saved note now carries an id', state.allHaveIds && state.count === 3, 'allHaveIds=' + state.allHaveIds + ' count=' + state.count);
ok('search: the tapped note is the one highlighted', !!state.hlText && /milk the cow/.test(state.hlText), String(state.hlText));
ok('search: the tap carries that note id through', !!tapped && tapped.length > 0, String(tapped));
await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const c=w.querySelector('#note-clr'); if (c) c.click(); }); await wait(700);
const after = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); const hl=w.querySelector('.note-item.hl'); return { hl: hl ? hl.innerText.replace(/\s+/g,' ') : null, txt: w.innerText.replace(/\s+/g,' ') }; });
ok('notes: Show all reveals every note and keeps the highlight', /call the dentist/.test(after.txt) && !!after.hl && /milk the cow/.test(after.hl), String(after.hl));
ok('no page errors', errs.length === 0, JSON.stringify(errs.slice(0,2)));
console.log(out.join('\n'));
await b.close();
