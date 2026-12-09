import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
async function page(lang) {
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(l => { localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', l); sessionStorage.setItem('omni.unlocked', '1'); }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 }); await wait(1500);
  return { p, errs };
}
const open = (p, a) => p.evaluate(a => window.__omni.wm.openApp(a), a);
const close = p => p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));

{ // EN
  const { p, errs } = await page('en');
  await open(p, 'store'); await wait(900);
  const s = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    return { items: w.querySelectorAll('.store-item').length, builtin: w.querySelectorAll('.badge.local').length,
      h3: [...w.querySelectorAll('h3')].map(x => x.textContent), ov: w.scrollWidth - w.clientWidth,
      first: [...w.querySelectorAll('.store-item p')].slice(0, 2).map(x => x.textContent) };
  });
  ok('store lists installable + system apps', s.items >= 25, JSON.stringify({ items: s.items, builtin: s.builtin, first: s.first }));
  ok('store has both sections', s.h3.length >= 2, JSON.stringify(s.h3));
  ok('store no sideways overflow', s.ov <= 0, 'ov=' + s.ov);
  await close(p);
  await open(p, 'market'); await wait(800);
  const m = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    return { tpl: w.querySelectorAll('.tpl').length, free: [...w.querySelectorAll('.tpl')].filter(x => !x.querySelector('button[disabled]')).length, ov: w.scrollWidth - w.clientWidth };
  });
  ok('market has 8 templates, 6 usable free', m.tpl === 8 && m.free === 6, JSON.stringify(m));
  await close(p);
  await open(p, 'tv'); await wait(800);
  const tv = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop(); const e = w.querySelector('.tv-example');
    return { ex: !!e, text: e ? e.innerText.replace(/\s+/g, ' ').slice(0, 90) : null, ov: w.scrollWidth - w.clientWidth };
  });
  ok('tv empty state shows playlist example', tv.ex && /#EXTM3U/.test(tv.text || ''), JSON.stringify(tv));
  await close(p);
  await p.evaluate(() => localStorage.removeItem('identity'));
  await open(p, 'identity'); await wait(700);
  const av = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return { n: w.querySelectorAll('[data-av]').length }; });
  ok('identity offers avatar choices', av.n === 10, 'n=' + av.n);
  await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    w.querySelector('#id-name').value = 'Test User'; w.querySelector('#id-handle').value = 'testuser';
    w.querySelectorAll('[data-av]')[3].click(); w.querySelector('#id-save').click();
  });
  await wait(1000);
  const prof = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return { av: w.querySelector('.id-avatar') ? w.querySelector('.id-avatar').textContent.trim() : null }; });
  ok('chosen avatar shows on profile', prof.av === '🐙', JSON.stringify(prof));
  await close(p);
  await p.evaluate(() => { window.__omni.openAddress('https://example.com'); });
  await wait(1000);
  const r1 = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop(); const n = w.querySelector('.web-note');
    return { note: n ? n.innerText.replace(/\s+/g, ' ').slice(0, 70) : null,
      btn: !!(n && [...n.querySelectorAll('button')].find(x => /Browser/.test(x.textContent))),
      frames: w.querySelectorAll('iframe.web-frame').length };
  });
  ok('web note without native: no browser button, frame shown', !r1.btn && r1.frames === 1, JSON.stringify(r1));
  await p.evaluate(() => {
    window.__opened = null;
    window.OmniNative = { openBrowser: u => { window.__opened = u; return true; } };
    window.__omni.openAddress('https://example.org');
  });
  await wait(1000);
  const r2 = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop(); const n = w.querySelector('.web-note');
    const btn = n && [...n.querySelectorAll('button')].find(x => /Browser/.test(x.textContent));
    if (btn) btn.click();
    return { btn: !!btn, label: btn ? btn.textContent : null, frames: w.querySelectorAll('iframe.web-frame').length, opened: window.__opened, note: n ? n.innerText.replace(/\s+/g, ' ').slice(0, 70) : null };
  });
  ok('native bridge: button appears, no iframe, opens URL', r2.btn && r2.frames === 0 && String(r2.opened||'').startsWith('https://example.org'), JSON.stringify(r2));
  ok('EN no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 2)));
  await p.close();
}

{ // AR
  const { p, errs } = await page('ar');
  await open(p, 'store'); await wait(900);
  const s = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    return { items: w.querySelectorAll('.store-item').length, head: [...w.querySelectorAll('h3')].map(x => x.textContent),
      rtl: getComputedStyle(document.body).direction, ov: w.scrollWidth - w.clientWidth };
  });
  ok('AR store: localized headings, RTL, no overflow', s.rtl === 'rtl' && s.ov <= 0 && !/[A-Za-z]{4,}/.test(s.head.join(' ')), JSON.stringify(s));
  await close(p); await open(p, 'market'); await wait(700);
  const m = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return { tpl: w.querySelectorAll('.tpl').length, ov: w.scrollWidth - w.clientWidth }; });
  ok('AR market ok', m.tpl === 8 && m.ov <= 0, JSON.stringify(m));
  await close(p); await open(p, 'tv'); await wait(700);
  const tv = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return { ex: !!w.querySelector('.tv-example'), ov: w.scrollWidth - w.clientWidth }; });
  ok('AR tv example ok', tv.ex && tv.ov <= 0, JSON.stringify(tv));
  ok('AR no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 2)));
  await p.close();
}
console.log(out.join('\n'));
await b.close();
