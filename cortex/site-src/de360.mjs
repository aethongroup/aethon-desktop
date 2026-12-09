import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const LANG = process.argv[3] || 'de';
const W = parseInt(process.argv[4] || '360', 10);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: W, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(l => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang',l); localStorage.removeItem('omni.intro'); }, LANG);
await p.goto(BASE, { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
const ids = ['settings','search','creator','files','identity','perms','notifs','studio','vstudio','network','cloud','security','tv','photos'];
const rows = [];
for (const id of ids) {
  const ok = await p.evaluate(i => { try { window.__omni.wm.openApp(i); return true; } catch(e) { return false; } }, id);
  await wait(1400);
  const r = await p.evaluate(() => {
    const w=[...document.querySelectorAll('.window')].pop();
    if (!w) return {id:'none'};
    const wb = w.getBoundingClientRect();
    const bad = [];
    for (const el of w.querySelectorAll('*')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (b.right > wb.right + 1.5 || b.left < wb.left - 1.5) {
        const cs = getComputedStyle(el);
        if (cs.overflow === 'hidden' && el.scrollWidth <= el.clientWidth + 1) continue;
        bad.push(el.className + '|' + Math.round(b.right - wb.right) + '|' + (el.textContent||'').replace(/\s+/g,' ').slice(0,50));
      }
    }
    return { id:'', win: Math.round(wb.width), scrollW: w.scrollWidth, clientW: w.clientWidth, overflow: bad.length, sample: bad.slice(0,4) };
  });
  r.id = id; r.ok = ok; rows.push(r);
}
for (const r of rows) console.log(JSON.stringify(r));
await p.screenshot({ path: '/downloads/cortex-de-360-' + (BASE.includes('127.0.0.1') ? 'local' : 'live') + '.png' });
await b.close();
