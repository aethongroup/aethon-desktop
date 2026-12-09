import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

// the shapes an older Android wrapper may hand over
const VARIANTS = [
  { packageName: 'com.whatsapp', appName: 'WhatsApp', notificationTitle: 'Sara', body: 'Hello', timeStamp: Date.now() - 60000 },
  { packageName: 'com.android.dialer', appName: 'Phone', title: 'Missed call', text: '+20 100 000', time: new Date(Date.now() - 600000).toISOString() },
  { packageName: 'com.example.app', title: 'No time field', text: 'Body only', clearable: true },
  { key: 'k9', packageName: 'com.example.app', title: 'Ongoing media', text: 'Play', ongoing: true },
];

async function mk(lang, w, h, notifs, acc = true) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 140)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, notifs, acc) => {
    localStorage.setItem('aethon_splash_i', '0'); localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.homeScroll', '"pages"');
    const st = { acc, calls: [], notifs };
    window.__st = st;
    window.OmniNative = {
      listApps: () => '[]', listDir: () => '{"entries":[]}', getIcon: () => '',
      listNotifications: () => JSON.stringify(st.notifs),
      hasNotificationAccess: () => st.acc,
      requestNotificationAccess: () => { st.calls.push('reqAcc'); },
      dismissNotification: (k) => { st.calls.push('dismiss:' + k); st.notifs = st.notifs.filter(x => String(x.key) !== String(k)); },
      dismissAllNotifications: () => { st.calls.push('dismissAll'); st.notifs = []; },
      openNotification: (k) => { st.calls.push('open:' + k); },
      getVolume: () => 55, setVolume: (s, v) => { st.calls.push('vol:' + v); },
      getBrightness: () => 70, setBrightness: (v) => { st.calls.push('bri:' + v); }, canWriteSettings: () => true,
      getBattery: () => JSON.stringify({ percent: 50 }), isWifiEnabled: () => false,
      openSettings: () => { st.calls.push('openSettings'); },
      appInfo: () => { st.calls.push('appInfo'); },
      openPanel: (k) => { st.calls.push('panel:' + k); },
    };
  }, lang, notifs, acc);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(2400);
  const cdp = await p.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: (type === 'touchEnd' || type === 'touchCancel') ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
  const swipe = async (x0, y0, x1, y1, steps = 8) => {
    await touch('touchStart', x0, y0); await wait(30);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await wait(16); }
    await touch('touchEnd', x1, y1); await wait(650);
  };
  const open = () => p.evaluate(() => document.getElementById('shade').classList.contains('open'));
  const txt = () => p.evaluate(() => document.getElementById('shade').innerText);
  return { ctx, p, touch, swipe, open, txt, errs };
}

// ---- D: odd payload shapes must not break the list
{
  const t = await mk('en', 412, 860, VARIANTS);
  const p = t.p;
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(800);
  const s = await p.evaluate(() => {
    const sh = document.getElementById('shade');
    const cards = [...sh.querySelectorAll('.nt-card.nat-card')];
    return {
      cards: cards.length,
      names: [...sh.querySelectorAll('.nt-group.nat .g-name')].map(x => x.textContent),
      titles: cards.map(c => c.querySelector('b').textContent),
      agos: cards.map(c => c.querySelector('.nt-ago').textContent),
      keys: cards.map(c => c.dataset.key),
      nan: /NaN|undefined/.test(sh.innerText),
      overX: sh.scrollWidth > sh.clientWidth + 2,
    };
  });
  ok(s.cards === 3, 'variants: 3 clearable notifications render, ongoing media hidden: ' + s.cards);
  ok(!s.nan, 'variants: no NaN or undefined text in the shade: ' + JSON.stringify({ agos: s.agos, names: s.names }));
  ok(s.names.every(n => n && n !== 'undefined'), 'variants: group names resolved from packageName/appName: ' + JSON.stringify(s.names));
  ok(s.titles.includes('Sara') && s.titles.includes('Missed call'), 'variants: titles resolved from notificationTitle/title: ' + JSON.stringify(s.titles));
  ok(s.keys.every(k => k && k !== 'undefined'), 'variants: every card carries a key: ' + JSON.stringify(s.keys));
  ok(!s.overX, 'variants: no sideways overflow');
  // swipe away a card that arrived with no key at all
  const c = await p.evaluate(() => { const c = [...document.querySelectorAll('.nt-card.nat-card')].find(x => (x.querySelector('b') || {}).textContent === 'No time field'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(!!c, 'variants: the keyless card is on screen');
  if (c) await t.swipe(c.x, c.y, c.x + 170, c.y, 9);
  const calls = await p.evaluate(() => window.__st.calls.filter(x => x.startsWith('dismiss:')));
  ok(calls.length === 1, 'variants: swiping a keyless card still dismisses it on the phone: ' + JSON.stringify(calls));
  ok(t.errs.length === 0, 'variants: no page errors: ' + JSON.stringify(t.errs.slice(0, 3)));
  await p.close(); await t.ctx.close();
}

// ---- E: gestures on a real phone (status bar over the page), tiles, and a redraw while held
{
  const t = await mk('en', 412, 860, VARIANTS);
  const p = t.p;
  // a finger cannot reach y<34 under the system status bar: start at 60
  await t.swipe(206, 60, 206, 300, 10);
  ok(await t.open(), 'gesture: pull down from just below the status bar opens the shade');
  await p.evaluate(() => { const x = document.getElementById('sh-close'); if (x) x.click(); }); await wait(600);

  // a downward drag that starts on an icon must not open the shade (it is a long-press drag)
  const ic = await p.evaluate(() => { const e = document.querySelector('.pg-track .app-icon'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await t.touch('touchStart', ic.x, ic.y); await wait(120);
  for (let i = 1; i <= 8; i++) { await t.touch('touchMove', ic.x, ic.y + i * 20); await wait(16); }
  await t.touch('touchEnd', ic.x, ic.y + 160); await wait(500);
  ok(!(await t.open()), 'gesture: a drag that starts on an icon does not open the shade');

  // tile sweep: every quick tile does its job or fails silently, never with a page error
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(700);
  const tiles = await p.evaluate(() => [...document.querySelectorAll('.qs-tile')].map(b => b.dataset.q));
  for (const q of tiles) {
    const before = t.errs.length;
    await p.evaluate((q) => { const b = document.querySelector('.qs-tile[data-q="' + q + '"]'); if (b) b.click(); }, q);
    await wait(450);
    const opened = await p.evaluate(() => !!document.querySelector('.window'));
    if (opened) await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
    await wait(200);
    if (!(await t.open())) { await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(500); }
    ok(t.errs.length === before, 'tile ' + q + ': no page error');
  }
  const calls = await p.evaluate(() => window.__st.calls);
  ok(calls.includes('panel:internet'), 'tile panel:internet reaches the phone: ' + JSON.stringify(calls.filter(x => x.startsWith('panel:'))));
  ok(calls.includes('openSettings'), 'tile android opens phone settings');

  // a notification arriving while a card is held must not wipe the card under the finger
  await p.evaluate(() => { const sh = document.getElementById('shade'); sh.scrollTop = 0; });
  const c0 = await p.evaluate(() => { const c = document.querySelector('.nt-card.nat-card'); if (!c) return null; window.__ref = c; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (c0) {
    await t.touch('touchStart', c0.x, c0.y); await wait(80);
    await p.evaluate(() => { window.__st.notifs = window.__st.notifs.concat([{ key: 'live1', packageName: 'com.new', appName: 'New', title: 'Arrived now', text: 'while held' }]); window.dispatchEvent(new Event('omni-notifications')); });
    await wait(300);
    const held = await p.evaluate(() => document.contains(window.__ref));
    await t.touch('touchMove', c0.x, c0.y + 260); await wait(60);
    await t.touch('touchEnd', c0.x, c0.y + 260); await wait(600);
    const nowHas = /Arrived now/.test(await t.txt());
    ok(held, 'hold: the card under the finger survives a notification arriving');
    ok(nowHas, 'hold: the new notification appears once the finger lifts');
  }
  ok(t.errs.length === 0, 'gesture/tile run: no page errors: ' + JSON.stringify(t.errs.slice(0, 3)));
  await p.screenshot({ path: '/tmp/shade-variants.png' });
  await p.close(); await t.ctx.close();
}
console.log('FAILS', JSON.stringify(fails));
await b.close();
