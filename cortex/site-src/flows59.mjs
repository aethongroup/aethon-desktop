import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
const p = await b.newPage();
const errs = []; let crashed = null; p.on('error', e => { crashed = 'renderer crashed: ' + e.message; }); p.on('pageerror', e => errs.push(String(e)));
p.on('dialog', async d => { await d.accept('e2e-file.txt').catch(() => {}); });
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1');
  // clear only on the first load: this hook also runs on every reload
  if (!sessionStorage.getItem('e2e.cleared')) {
    for (const k of ['omni.identity', 'omni.worlds', 'omni.files', 'omni.notes', 'omni.todos', 'omni.sites', 'omni.bookmarks', 'omni.pins']) localStorage.removeItem(k);
    sessionStorage.setItem('e2e.cleared', '1');
  }
});
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
// After a reload, wait until the new document has booted (the frame the test needs) instead of a fixed sleep.
// Retry a call once if its execution context was swapped out by the navigation.
const booted = () => p.waitForFunction(() => window.__omni && window.__omni.wm && document.readyState === 'complete', { timeout: 30000 });
const reloadReady = async () => { await p.reload({ waitUntil: 'load', timeout: 45000 }); await booted(); await wait(600); };
const openApp = async a => { for (let i = 0; ; i++) { try { return await p.evaluate(x => window.__omni.wm.openApp(x), a); } catch (e) { if (i >= 2 || !/context was destroyed|detached/i.test(e.message)) throw e; await booted(); } } };
const closeAll = () => p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
const txt = () => p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g, ' ') : ''; });
// click a selector inside the top window, waiting for it to exist
const clickIn = async (sel, nth = -1, tries = 25) => {
  for (let i = 0; i < tries; i++) {
    const done = await p.evaluate((s, n) => {
      const w = [...document.querySelectorAll('.window')].pop();
      if (!w) return false;
      const els = [...w.querySelectorAll(s)];
      const el = n < 0 ? els[els.length - 1] : els[n];
      if (!el) return false;
      el.click(); return true;
    }, sel, nth);
    if (done) return true;
    await wait(200);
  }
  return false;
};
const typeIn = async (sel, val) => {
  for (let i = 0; i < 25; i++) {
    const done = await p.evaluate((s, v) => {
      const w = [...document.querySelectorAll('.window')].pop();
      if (!w) return false;
      const el = w.querySelector(s);
      if (!el) return false;
      el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return true;
    }, sel, val);
    if (done) return true;
    await wait(200);
  }
  return false;
};

try {
  // ---------- Files ----------
  await openApp('files'); await wait(800);
  await clickIn('#f-new-folder'); await wait(400);
  await typeIn('#f-ask', 'Reports');
  await clickIn('#f-ask-ok'); await wait(600);
  let t = await txt();
  ok('files: new folder appears', t.includes('Reports'), t.slice(0, 110));

  await clickIn('#f-new-note'); await wait(400);
  await typeIn('#f-ask', 'plan');
  await clickIn('#f-ask-ok'); await wait(600);
  t = await txt();
  ok('files: new note gets .txt and appears', /plan\.txt/.test(t), t.slice(0, 150));

  await clickIn('[data-rm="seed-readme"]'); await wait(400);
  await clickIn('[data-rm="seed-readme"]'); await wait(600);
  t = await txt();
  ok('files: two-click delete removes the sample file', !t.includes('Read me.txt'), t.slice(0, 150));

  await closeAll();
  await reloadReady();
  await openApp('files'); await wait(800);
  t = await txt();
  const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.files') || '[]').map(f => f.name));
  ok('files: folder and note survive a reload, deleted stays gone', t.includes('Reports') && /plan\.txt/.test(t) && !t.includes('Read me.txt'), JSON.stringify(stored));
  await closeAll();

  // ---------- Notes ----------
  await openApp('notes'); await wait(700);
  await typeIn('#note-new', 'Buy cables');
  await clickIn('#note-add'); await wait(700);
  t = await txt();
  ok('notes: add shows the new note', t.includes('Buy cables'), t.slice(0, 110));

  const pinned = await clickIn('[data-pin]'); await wait(600);
  t = await txt();
  ok('notes: pin button works', pinned && /Unpin/.test(t), t.slice(0, 130));

  await clickIn('[data-del]', 0); await wait(600);
  t = await txt();
  ok('notes: delete removes the newest note', !t.includes('Buy cables'), t.slice(0, 130));

  await closeAll();
  await reloadReady();
  await openApp('notes'); await wait(700);
  t = await txt();
  ok('notes: sample note survives reload, deleted stays gone', t.includes('Welcome to CORTEX') && !t.includes('Buy cables'), t.slice(0, 90));
  await closeAll();

  // ---------- Tasks ----------
  await openApp('todo'); await wait(700);
  await typeIn('#td-new', 'Call the bank');
  await clickIn('#td-add'); await wait(700);
  t = await txt();
  ok('tasks: add shows the task', t.includes('Call the bank'), t.slice(0, 110));

  await clickIn('input[data-t]', 0); await wait(600);
  await clickIn('[data-f="done"]'); await wait(600);
  t = await txt();
  ok('tasks: completing keeps it under Done', t.includes('Call the bank'), t.slice(0, 130));

  await clickIn('[data-f="open"]'); await wait(500);
  t = await txt();
  ok('tasks: Open filter hides the finished task', !t.includes('Call the bank'), t.slice(0, 130));

  await closeAll();
  await reloadReady();
  const doneState = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.todos') || '[]').filter(x => x.done).length);
  ok('tasks: completion survives reload', doneState >= 1, 'done=' + doneState);
  await closeAll();

  // ---------- Browser ----------
  await openApp('browser'); await wait(900);
  await typeIn('#b-addr', 'cortex://world/aethon/genesis-plaza');
  await clickIn('#b-go'); await wait(900);
  await clickIn('#b-bm'); await wait(500);
  await clickIn('#b-list'); await wait(700);
  t = await txt();
  ok('browser: bookmark is listed', /plaza/i.test(t), t.slice(0, 150));
  await clickIn('#b-list'); await wait(400);

  await clickIn('#b-tnew'); await wait(800);
  const tabs = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.querySelectorAll('.b-tab').length : 0; });
  ok('browser: new tab opens', tabs >= 2, 'tabs=' + tabs);

  await clickIn('#b-back'); await wait(800);
  t = await txt();
  ok('browser: back returns to the previous document', /plaza|start page/i.test(t), t.slice(0, 90));

  await clickIn('#b-home'); await wait(800);
  t = await txt();
  ok('browser: home button reaches the start page', /start page of the cortex/i.test(t), t.slice(0, 90));
  await closeAll();

  // ---------- Creator + Visual Studio ----------
  await openApp('creator'); await wait(900);
  await clickIn('[data-tp]'); await wait(800);
  await typeIn('#cw-name', 'Studio Test');
  await clickIn('#cw-create'); await wait(1200);
  const created = await txt();
  ok('creator: named space is created with its address', /Studio Test|cortex:\/\/world/.test(created), created.slice(0, 140));
  await clickIn('#cw-edit'); await wait(1000);
  const hasCanvas = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return !!(w && w.querySelector('#vs-canvas')); });
  ok('creator: Visual Studio opens for the new space', hasCanvas);

  const box = await p.evaluate(() => { const c = [...document.querySelectorAll('.window')].pop().querySelector('#vs-canvas'); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.mouse.click(box.x, box.y); await wait(500);
  await p.mouse.click(box.x + 90, box.y + 60); await wait(500);
  const placed = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w.querySelector('#vs-count').textContent.trim(); });
  ok('creator: two objects placed', /^2/.test(placed), placed);

  await clickIn('#vs-save'); await wait(900);
  await closeAll();
  await reloadReady();
  await openApp('creator'); await wait(1000);
  await clickIn('[data-edit]', 0); await wait(1000);
  const placed2 = await p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); const c = w && w.querySelector('#vs-count'); return c ? c.textContent.trim() : '(none)'; });
  ok('creator: layout persists after reload', /^2/.test(placed2), placed2);
  await closeAll();
} catch (e) {
  out.push('FAIL crashed: ' + (crashed || e.message));
}
ok('no page errors across all flows', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
console.log(out.join('\n'));
await b.close();
