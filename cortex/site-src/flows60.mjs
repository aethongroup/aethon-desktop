import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'ok  ' : 'FAIL'} ${n} ${x}`);
const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
p.on('dialog', d => d.accept('x').catch(() => {}));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => {
  localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1');
  if (!sessionStorage.getItem('e2e60.cleared')) {
    for (const k of ['omni.identity', 'omni.searchRecent', 'omni.uiMode', 'omni.theme']) localStorage.removeItem(k);
    sessionStorage.setItem('e2e60.cleared', '1');
  }
});
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
const openApp = a => p.evaluate(x => window.__omni.wm.openApp(x), a);
const closeAll = () => p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
const txt = () => p.evaluate(() => { const w = [...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\s+/g, ' ') : ''; });
const clickIn = async (sel, nth = -1, tries = 25) => {
  for (let i = 0; i < tries; i++) {
    const done = await p.evaluate((s, n) => {
      const w = [...document.querySelectorAll('.window')].pop();
      if (!w) return false;
      const els = [...w.querySelectorAll(s)];
      const el = n < 0 ? els[els.length - 1] : els[n];
      if (!el) return false; el.click(); return true;
    }, sel, nth);
    if (done) return true; await wait(200);
  }
  return false;
};
const typeIn = async (sel, val) => {
  for (let i = 0; i < 25; i++) {
    const done = await p.evaluate((s, v) => {
      const w = [...document.querySelectorAll('.window')].pop();
      if (!w) return false;
      const el = w.querySelector(s); if (!el) return false;
      el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return true;
    }, sel, val);
    if (done) return true; await wait(200);
  }
  return false;
};
const reload = async () => { await p.reload({ waitUntil: 'networkidle2' }); await wait(1500); };

try {
  // ---------- Settings ----------
  await openApp('settings'); await wait(900);
  await clickIn('[data-theme="frost"]'); await wait(700);
  let theme = await p.evaluate(() => document.body.dataset.theme);
  ok('settings: theme changes to frost', theme === 'frost', theme);
  await clickIn('[data-ui="phone"]'); await wait(700);
  await closeAll(); await reload();
  theme = await p.evaluate(() => document.body.dataset.theme);
  const uiMode = await p.evaluate(() => localStorage.getItem('omni.uiMode'));
  ok('settings: theme and phone mode survive a reload', theme === 'frost' && /phone/.test(uiMode || ''), JSON.stringify({ theme, uiMode }));

  await openApp('settings'); await wait(900);
  await clickIn('#st-lang'); await wait(800);
  const switched = await p.evaluate(() => {
    const m = document.getElementById('lang-modal');
    const b = m && m.querySelector('[data-lang="ar"]');
    if (!b) return false; b.click(); return true;
  });
  await wait(1800);
  const ar = await p.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, sample: document.body.innerText.replace(/\s+/g, ' ').slice(0, 80) }));
  ok('settings: switching to Arabic sets RTL and Arabic text', switched && ar.dir === 'rtl' && /[\u0600-\u06FF]/.test(ar.sample), JSON.stringify(ar));
  await p.evaluate(() => { const m = document.getElementById('lang-modal'); if (m) { m.hidden = false; } });
  await wait(600);
  const back = await p.evaluate(() => {
    const m = document.getElementById('lang-modal');
    const b = m && m.querySelector('[data-lang="en"]');
    if (!b) return false; b.click(); return true;
  });
  await wait(1800);
  const en = await p.evaluate(() => ({ dir: document.documentElement.dir, sample: document.body.innerText.replace(/\s+/g, ' ').slice(0, 60) }));
  ok('settings: switching back to English restores LTR', back && en.dir === 'ltr' && !/[\u0600-\u06FF]/.test(en.sample), JSON.stringify(en));
  await closeAll();

  // ---------- Search ----------
  await openApp('search'); await wait(800);
  let s = await txt();
  ok('search: empty state shows the Start here hint', /Start here/.test(s) && /two letters/i.test(s), s.slice(0, 110));
  await typeIn('#os-input', 'a'); await wait(800);
  s = await txt();
  ok('search: one character already returns matches', /cortex:\/\/app/.test(s), s.slice(0, 110));
  await typeIn('#os-input', 'cre'); await wait(900);
  s = await txt();
  ok('search: three characters return results', /Creator/i.test(s), s.slice(0, 140));
  await typeIn('#os-input', 'zzqqxx'); await wait(900);
  s = await txt();
  ok('search: nonsense query says nothing was found', /No local results|nothing found/i.test(s), s.slice(0, 140));
  await typeIn('#os-input', 'notes'); await wait(800);
  await clickIn('[data-i]', 0); await wait(800);
  await closeAll();
  await openApp('search'); await wait(900);
  s = await txt();
  const recent = await p.evaluate(() => JSON.parse(localStorage.getItem('omni.searchRecent') || '[]'));
  ok('search: recent searches are remembered and shown', recent.length >= 1 && s.includes(recent[0]), JSON.stringify(recent) + ' || ' + s.slice(0, 160));
  await closeAll();

  // ---------- Identity ----------
  await openApp('identity'); await wait(800);
  await typeIn('#id-name', 'Flow Test');
  await typeIn('#id-handle', 'flowtest');
  await clickIn('#id-save'); await wait(1200);
  let it = await txt();
  ok('identity: created and shown with its address', /cortex:\/\/user\/flowtest/.test(it), it.slice(0, 120));
  await clickIn('#id-copy'); await wait(500);
  it = await txt();
  ok('identity: copy button confirms', /Copied|تم النسخ/.test(it), it.slice(0, 100));
  await clickIn('#id-del'); await wait(800);
  it = await txt();
  ok('identity: delete returns to the create form', /Create your CORTEX identity/.test(it), it.slice(0, 100));
  await typeIn('#id-name', 'Flow Test 2');
  await typeIn('#id-handle', 'flowtest');
  await clickIn('#id-save'); await wait(1200);
  it = await txt();
  ok('identity: same handle can be created again', /cortex:\/\/user\/flowtest/.test(it), it.slice(0, 110));
  await closeAll();

  // ---------- Cloud with nothing configured ----------
  await openApp('cloud'); await wait(1000);
  const cloud = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const signin = w.querySelector('#cs-signin');
    const dev = w.querySelector('#cs-device-register');
    return { signinDisabled: signin ? signin.hasAttribute('disabled') : null,
      devDisabled: dev ? dev.hasAttribute('disabled') : null,
      text: w.innerText.replace(/\s+/g, ' ').slice(0, 200) };
  });
  ok('cloud: with no endpoint, sign-in and device actions are disabled, not silently failing',
    cloud.signinDisabled === true && cloud.devDisabled === true, JSON.stringify(cloud));
  await typeIn('#cs-url', 'not-a-url');
  await clickIn('#cs-config'); await wait(800);
  const cloud2 = await txt();
  ok('cloud: an invalid endpoint is refused with a message', /https|invalid|Invalid|not valid|must/i.test(cloud2), cloud2.slice(0, 140));
  await closeAll();
} catch (e) {
  out.push('FAIL crashed: ' + e.message);
}
ok('no page errors across all flows', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
console.log(out.join('\n'));
await b.close();
