import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
const SKIP = /delete|remove|clear|reset|tidy|uninstall|sign out|log out|erase|close|إغلاق|حذف|إزالة|مسح|تصفير/i;

for (const lang of ['en', 'ar']) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 140)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang) => {
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.homeScroll', '"pages"');
  }, lang);
  await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2200);
  const ids = await p.evaluate(() => Object.keys(window.__omni.APPS).filter(x => x !== 'home'));

  for (const id of ids) {
    await p.evaluate((id) => window.__omni.wm.openApp(id), id); await wait(500);
    const n = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.querySelectorAll('button').length : 0; });
    const before = errs.length;
    let clicked = 0, vanished = 0;
    for (let i = 0; i < Math.min(n, 8); i++) {
      const label = await p.evaluate((i) => {
        const w = [...document.querySelectorAll('.window')].pop(); if (!w) return null;
        const b = w.querySelectorAll('button')[i]; if (!b) return null;
        const t = (b.innerText || b.getAttribute('aria-label') || b.title || '').trim().slice(0, 24);
        if (/delete|remove|clear|reset|tidy|uninstall|sign out|log out|erase|close|إغلاق|حذف|إزالة|مسح|تصفير/i.test(t)) return { skip: true };
        b.click(); return { skip: false, t };
      }, i);
      if (!label || label.skip) continue;
      clicked++;
      await wait(320);
      const alive = await p.evaluate(() => !!document.querySelector('.window'));
      if (!alive) vanished++;
      if (vanished) break; // the app closed itself: reopen for the rest
    }
    ok(errs.length === before, lang + ' ' + id + ': clicked ' + clicked + ' buttons, no errors' + (errs.length > before ? ' -> ' + JSON.stringify(errs.slice(before, before + 2)) : ''));
    await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x=>x.click())); await wait(250);
  }

  // concrete old-feature checks
  await p.evaluate(() => window.__omni.wm.openApp('calc')); await wait(500);
  const calc = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const key = (t) => [...w.querySelectorAll('button')].find(b => (b.innerText || '').trim() === t);
    ['2', '+', '3', '='].forEach(t => { const k = key(t); if (k) k.click(); });
    const d = w.querySelector('.calc-display');
    return d ? d.textContent.trim() : '(no display)';
  });
  ok(/5/.test(calc), lang + ' calculator 2+3 = ' + calc);
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x=>x.click())); await wait(250);

  await p.evaluate(() => window.__omni.wm.openApp('notes')); await wait(500);
  const noteOk = await p.evaluate(async () => {
    const w = [...document.querySelectorAll('.window')].pop();
    const inp = w.querySelector('textarea, input[type=text], input:not([type])');
    const btn = [...w.querySelectorAll('button')].find(b => /save|new|add|حفظ|جديد|إضافة|يضيف|أضف/i.test(b.innerText || ''));
    if (!inp || !btn) return 'no input/save button';
    inp.value = 'audit note ' + Date.now(); inp.dispatchEvent(new Event('input', { bubbles: true }));
    btn.click();
    return 'typed';
  });
  await wait(600);
  const noteSaved = await p.evaluate(() => JSON.stringify(localStorage.getItem('omni.notes') || '').length);
  ok(noteOk === 'typed' && noteSaved > 20, lang + ' notes: typed and saved (' + noteOk + ', stored ' + noteSaved + ' chars)');
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x=>x.click())); await wait(250);

  await p.evaluate(() => window.__omni.wm.openApp('todo')); await wait(500);
  const todoSt = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const inp = w.querySelector('input'); const add = [...w.querySelectorAll('button')].find(b => /add|plus|\+|إضافة|يضيف|أضف/i.test(b.innerText || ''));
    if (!inp || !add) return 'no input/add';
    inp.value = 'audit todo'; inp.dispatchEvent(new Event('input', { bubbles: true })); add.click();
    return 'added';
  });
  await wait(500);
  const todoSaved = await p.evaluate(() => (localStorage.getItem('omni.todos') || '').includes('audit todo'));
  ok(todoSt === 'added' && todoSaved, lang + ' todo: added and stored (' + todoSt + ')');
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x=>x.click())); await wait(250);

  await p.evaluate(() => window.__omni.wm.openApp('timer')); await wait(500);
  const timer = await p.evaluate(async () => {
    const w = [...document.querySelectorAll('.window')].pop();
    const start = [...w.querySelectorAll('button')].find(b => /start|go|تشغيل|ابدأ|يبدأ/i.test(b.innerText || ''));
    if (!start) return 'no start';
    start.click();
    return 'started';
  });
  await wait(1200);
  ok(timer === 'started', lang + ' timer starts (' + timer + ')');
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x=>x.click())); await wait(250);

  ok(errs.length === 0, lang + ' whole click-through had no page errors: ' + JSON.stringify(errs.slice(0, 4)));
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
