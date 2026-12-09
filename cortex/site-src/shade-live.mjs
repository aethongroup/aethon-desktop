import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
let fails = []; const ok = (c, m) => { if (!c) { fails.push(m); console.log('FAIL:', m); } else console.log('ok  ', m); };
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

const NATIFS = [
  { key: 'k1', package: 'com.whatsapp', app: 'WhatsApp', title: 'Sara', text: 'Are you coming tonight?', time: Date.now() - 120000, clearable: true, hasIntent: true },
  { key: 'k2', package: 'com.whatsapp', app: 'WhatsApp', title: 'Family group', text: 'خمس رسائل جديدة من العائلة، اضغط للفتح والرد على الكل', time: Date.now() - 300000, clearable: true },
  { key: 'k3', package: 'com.android.dialer', app: 'Phone', title: 'Missed call', text: '+20 100 000 0000', time: Date.now() - 900000, clearable: true, hasIntent: true },
  { key: 'k4', package: 'com.android.dialer', app: 'Phone', title: 'Voicemail', text: '1 new message', time: Date.now() - 3600000, clearable: true },
  { key: 'k5', package: 'com.spotify.music', app: 'Spotify', title: 'Playing', text: 'A very long notification body that keeps going so the card has to wrap it instead of pushing the layout sideways on a narrow phone screen', time: Date.now() - 60000, clearable: false, ongoing: true },
];

async function mk(lang, theme, w, h, opts = {}) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 140)));
  await p.setUserAgent(UA);
  await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument((lang, theme, cfg) => {
    localStorage.setItem('aethon_splash_i', '0');
    localStorage.setItem('omni.lang', lang);
    localStorage.setItem('omni.theme', JSON.stringify(theme));
    localStorage.setItem('omni.homeScroll', '"pages"');
    const st = { acc: cfg.acc, calls: [], notifs: cfg.notifs };
    window.__st = st;
    window.OmniNative = {
      listApps: () => '[]', listDir: () => '{"entries":[]}', getIcon: () => '',
      listNotifications: () => JSON.stringify(st.notifs),
      hasNotificationAccess: () => st.acc,
      requestNotificationAccess: () => { st.calls.push('reqAcc'); },
      dismissNotification: (k) => { st.calls.push('dismiss:' + k); st.notifs = st.notifs.filter(x => x.key !== k); },
      dismissAllNotifications: () => { st.calls.push('dismissAll'); st.notifs = []; },
      openNotification: (k) => { st.calls.push('open:' + k); },
      getVolume: () => JSON.stringify({ percent: 40 }),
      setVolume: (s, v) => { st.calls.push('vol:' + v); },
      getBrightness: () => 70,
      setBrightness: (v) => { st.calls.push('bri:' + v); },
      canWriteSettings: () => true,
      getBattery: () => JSON.stringify({ percent: 66, charging: true }),
      isWifiEnabled: () => true,
      openSettings: () => { st.calls.push('openSettings'); },
      appInfo: () => { st.calls.push('appInfo'); },
      openPanel: (k) => { st.calls.push('panel:' + k); },
    };
  }, lang, theme, { acc: !!opts.acc, notifs: opts.notifs || NATIFS });
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(2400);
  const cdp = await p.createCDPSession();
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: (type === 'touchEnd' || type === 'touchCancel') ? [] : [{ x: Math.round(x), y: Math.round(y), id: 1 }] });
  const swipe = async (x0, y0, x1, y1, steps = 8, hold = 30) => {
    await touch('touchStart', x0, y0); await wait(hold);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await wait(16); }
    await touch('touchEnd', x1, y1); await wait(600);
  };
  const state = () => p.evaluate(() => {
    const s = document.getElementById('shade');
    if (!s) return { exists: false };
    const r = s.getBoundingClientRect();
    const cards = [...s.querySelectorAll('.nt-card')];
    return {
      exists: true, open: s.classList.contains('open'), top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width),
      cards: cards.length, tiles: s.querySelectorAll('.qs-tile').length,
      scrollTop: Math.round(s.scrollTop), scrollH: Math.round(s.scrollHeight), clientH: Math.round(s.clientHeight),
      overX: s.scrollWidth > s.clientWidth + 2,
      first: cards[0] ? (cards[0].innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40) : '',
      dir: getComputedStyle(s).direction,
      titleClip: cards.some(c => { const b = c.querySelector('b'); return b && b.scrollWidth > b.clientWidth + 2; }),
      vh: window.innerHeight,
    };
  });
  return { ctx, p, cdp, touch, swipe, state, errs };
}

// ---------------- A: native access, 412px, EN dark
{
  const t = await mk('en', 'emerald', 412, 860, { acc: true });
  const p = t.p;
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(700);
  let s = await t.state();
  ok(s.open && s.top === 0, 'EN: shade opens from the bell and sits at the top (' + JSON.stringify({ open: s.open, top: s.top }) + ')');
  ok(s.cards >= 4, 'EN: native notifications render as cards: ' + s.cards);
  ok(!s.overX, 'EN: shade has no sideways overflow');
  ok(!s.titleClip, 'EN: card titles are not clipped');
  ok(s.tiles >= 5, 'EN: quick tiles present: ' + s.tiles);
  ok(/WhatsApp|Phone|Spotify/.test(await p.evaluate(() => document.getElementById('shade').innerText)), 'EN: groups show app names');
  // ongoing non-clearable Spotify card must be filtered out
  ok(!/Playing/.test(await p.evaluate(() => document.getElementById('shade').innerText)), 'EN: ongoing non-clearable notification is hidden');
  await p.screenshot({ path: '/tmp/shade-en-open.png' });

  // scroll to the very bottom of the list
  const before = await t.state();
  await p.evaluate(() => { const s = document.getElementById('shade'); s.scrollTop = s.scrollHeight; }); await wait(300);
  const after = await t.state();
  ok(after.scrollTop > 0 || after.scrollH <= after.clientH + 2, 'EN: shade scrolls to the end (' + before.scrollH + ' of ' + before.clientH + ')');

  // volume slider drag actually calls setVolume
  await p.evaluate(() => { const s = document.getElementById('shade'); s.scrollTop = 0; }); await wait(200);
  const vol = await p.evaluate(() => { const i = document.querySelector('.qs-slider[data-s="vol"] input'); if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  ok(!!vol, 'EN: volume slider present');
  await t.swipe(vol.x - vol.w / 2 + 6, vol.y, vol.x + vol.w / 4, vol.y, 6);
  const calls = await p.evaluate(() => window.__st.calls);
  ok(calls.some(c => c.startsWith('vol:')), 'EN: volume slider writes to the device: ' + JSON.stringify(calls.filter(c => c.startsWith('vol:'))));

  // a notification tap opens it and closes the shade
  await p.evaluate(() => { const c = document.querySelector('.nt-card[data-key]'); if (c) c.click(); }); await wait(700);
  const s2 = await t.state();
  ok((await p.evaluate(() => window.__st.calls)).some(c => c === 'open:k1'), 'EN: tapping a notification opens it in the phone');
  ok(!s2.open, 'EN: shade closes when a notification is opened');

  // swipe a card sideways to dismiss it
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(700);
  const c0 = await p.evaluate(() => { const c = document.querySelector('.nt-card[data-key="k2"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (c0) await t.swipe(c0.x, c0.y, c0.x + 160, c0.y, 8);
  const dismissed = await p.evaluate(() => window.__st.calls.filter(c => c.startsWith('dismiss:')));
  ok(dismissed.includes('dismiss:k2'), 'EN: sideways swipe dismisses the phone notification: ' + JSON.stringify(dismissed));

  // clear all
  await p.evaluate(() => { const b = document.getElementById('nt-clear'); if (b) b.click(); }); await wait(600);
  const s3 = await t.state();
  ok(s3.cards === 0, 'EN: Clear all empties the list: ' + s3.cards);
  ok(/No notifications/.test(await p.evaluate(() => document.getElementById('shade').innerText)), 'EN: empty state text shows');

  // quick tile: settings opens the app, shade closes
  await p.evaluate(() => { const b = document.querySelector('.qs-tile[data-q="settings"]'); if (b) b.click(); }); await wait(800);
  ok(await p.evaluate(() => !!document.querySelector('.window')), 'EN: Settings tile opens Settings');
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click())); await wait(300);

  // close paths: X, scrim, swipe up
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(600);
  await p.evaluate(() => document.getElementById('sh-close').click()); await wait(600);
  ok(!(await t.state()).open, 'EN: X closes the shade');
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(600);
  await p.evaluate(() => { const sc = document.getElementById('shade-scrim'); sc.click(); }); await wait(600);
  ok(!(await t.state()).open, 'EN: tapping outside closes the shade');
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(600);
  await t.swipe(200, 700, 200, 300, 10);
  ok(!(await t.state()).open, 'EN: swipe up closes the shade');

  // open with a top-edge swipe down
  await t.swipe(200, 6, 200, 240, 10);
  ok((await t.state()).open, 'EN: swipe down from the top edge opens the shade');
  await p.evaluate(() => document.getElementById('sh-close').click()); await wait(500);
  ok(t.errs.length === 0, 'EN: no page errors during the whole shade run: ' + JSON.stringify(t.errs.slice(0, 3)));
  await p.close(); await t.ctx.close();
}

// ---------------- B: no native access yet, AR (RTL), frost (light), 360px
{
  const t = await mk('ar', 'frost', 360, 640, { acc: false });
  const p = t.p;
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(700);
  const s = await t.state();
  ok(s.open, 'AR: shade opens');
  ok(s.dir === 'rtl', 'AR: shade renders RTL (' + s.dir + ')');
  ok(!s.overX, 'AR: no sideways overflow at 360px');
  const txt = await p.evaluate(() => document.getElementById('shade').innerText);
  ok(/إشعارات|الإشعارات/.test(txt), 'AR: notifications heading is translated');
  ok(await p.evaluate(() => !!document.getElementById('nt-grant')), 'AR: shows the allow-notification-access card when access is off');
  await p.evaluate(() => document.getElementById('nt-grant').click()); await wait(500);
  ok((await p.evaluate(() => window.__st.calls)).includes('reqAcc'), 'AR: the allow button asks the phone for access');
  const tilesFit = await p.evaluate(() => {
    const s = document.getElementById('shade');
    return [...s.querySelectorAll('.qs-tile')].every(t => { const r = t.getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1; });
  });
  ok(tilesFit, 'AR: every quick tile stays inside the screen');
  const shadeH = await p.evaluate(() => { const s = document.getElementById('shade'); return { h: s.getBoundingClientRect().height, vh: window.innerHeight, scrollable: s.scrollHeight > s.clientHeight }; });
  ok(shadeH.h <= shadeH.vh, 'AR: shade fits the screen height (' + JSON.stringify(shadeH) + ')');
  await p.screenshot({ path: '/tmp/shade-ar-light.png' });
  ok(t.errs.length === 0, 'AR: no page errors: ' + JSON.stringify(t.errs.slice(0, 3)));
  await p.close(); await t.ctx.close();
}

// ---------------- C: many notifications + local demo notifications, scrolling and long text
{
  const many = [];
  for (let i = 0; i < 14; i++) many.push({ key: 'm' + i, package: 'com.app' + (i % 3), app: 'App ' + (i % 3), title: 'Notification ' + i, text: 'Body line ' + i + ' with a reasonably long sentence to force wrapping on a narrow screen', time: Date.now() - i * 60000, clearable: true });
  const t = await mk('en', 'emerald', 360, 640, { acc: true, notifs: many });
  const p = t.p;
  await p.evaluate(() => document.getElementById('tb-notif').click()); await wait(800);
  const s = await t.state();
  ok(s.cards >= 14, '360px: all 14 phone notifications render (+2 local demo cards): ' + s.cards);
  ok(s.scrollH > s.clientH, '360px: the list is taller than the screen so it must scroll (' + s.scrollH + ' > ' + s.clientH + ')');
  await p.evaluate(() => { const s = document.getElementById('shade'); s.scrollTop = s.scrollHeight; }); await wait(400);
  const s2 = await t.state();
  ok(s2.scrollTop > 100, '360px: scrolls to the end, scrollTop ' + s2.scrollTop);
  const lastVisible = await p.evaluate(() => { const cs = [...document.querySelectorAll('.nt-card')]; const c = cs[cs.length - 1]; if (!c) return false; const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight + 2; });
  ok(lastVisible, '360px: the last card is fully visible after scrolling');
  ok(!s2.overX, '360px: no sideways overflow with long text');
  await p.screenshot({ path: '/tmp/shade-many.png' });
  ok(t.errs.length === 0, '360px: no page errors: ' + JSON.stringify(t.errs.slice(0, 3)));
  await p.close(); await t.ctx.close();
}

console.log('FAILS', JSON.stringify(fails));
await b.close();
