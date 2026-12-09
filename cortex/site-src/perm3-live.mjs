import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };

for (const lang of ['en', 'ar']) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang) => {
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    const st = { files: false, nacc: false, home: false, calls: [] }; window.__st = st;
    window.OmniNative = { listApps: () => '[]', getIcon: () => '', listDir: () => '{"entries":[]}',
      hasAllFilesAccess: () => st.files, requestAllFilesAccess: () => { st.calls.push('files'); },
      listNotifications: () => '[]', hasNotificationAccess: () => st.nacc, requestNotificationAccess: () => { st.calls.push('nacc'); },
      isLauncher: () => st.home, openHomeSettings: () => { st.calls.push('home'); return true; } };
    let perm = 'default';
    Object.defineProperty(window, 'Notification', { value: { get permission() { return perm; }, requestPermission: async () => { st.calls.push('notif'); perm = 'granted'; return perm; } }, configurable: true });
  }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(2200);
  await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(900);
  const cdp = await p.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: (type === 'touchEnd' || type === 'touchCancel') ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] });

  // a real tap on Allow, with a focus event fired mid-press (the native return path)
  const pt = await p.evaluate(() => {
    const b = document.querySelector('[data-pg="notif"]');
    if (!b) return null;
    window.__ref = b;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  ok(!!pt, lang + ' Allow button is on screen');
  await touch('touchStart', pt.x, pt.y); await wait(120);
  const sameNode = await p.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); return document.contains(window.__ref); });
  ok(sameNode, lang + ' rows are not rebuilt while a finger is down');
  await touch('touchEnd', pt.x, pt.y); await wait(1100);
  const st = await p.evaluate(() => ({ calls: window.__st.calls, rows: [...document.querySelectorAll('.perm-row')].map(r => ({ n: r.querySelector('b').textContent, btns: r.querySelectorAll('button').length })) }));
  ok(st.calls.includes('notif'), lang + ' tap registered through the focus re-render: ' + JSON.stringify(st.calls));
  ok(st.rows[0].btns === 0, lang + ' row flips to ON after the tap: ' + JSON.stringify(st.rows[0]));

  // a focus event with no finger down still refreshes the rows (returning from Android settings)
  await p.evaluate(() => { window.__st.nacc = true; window.dispatchEvent(new Event('focus')); });
  await wait(700);
  const after = await p.evaluate(() => [...document.querySelectorAll('.perm-row')].map(r => r.querySelectorAll('button').length));
  ok(after[1] === 0, lang + ' focus refresh still updates the changed row (notification access): ' + JSON.stringify(after));
  await p.screenshot({ path: `/tmp/perm3-${lang}.png` });
  await p.close(); await ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
