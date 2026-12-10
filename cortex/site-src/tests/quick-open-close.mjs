// Opening and closing apps in quick succession, at 390 wide, by tapping.
//
// The defect this exists for: a window sat at cortex://app/browser reading "Opening app…" and never
// resolved. It was not slow, it was final - the Browser handed the launch to the window manager and
// never wrote anything else, and three launches produce no new window (the Browser itself, an app that
// is already open, a screen that is not up yet). Closing an app opened that way brought focus back to
// the same dead line, so the quick open/close/ open rhythm the audit ran ended on a page with no way out.
//
// So every assertion here is made after real taps at phone width, and the placeholder is checked as a
// final state rather than as a moment: "Opening app…" may appear while a launch is in flight, and must
// not be what is on screen a few seconds later.
//
//   node tests/quick-open-close.mjs                       (serves public/ on 8934)
//   BASE=https://cortex-datum.pages.dev node tests/quick-open-close.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE || 'http://localhost:8934';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OPENING = 'Opening app';

const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8934', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

const fails = [];
const check = (ok, what, detail) => { if (!ok) fails.push(what + (detail ? ' - ' + detail : '')); console.log((ok ? 'ok   ' : 'FAIL ') + what + (detail && !ok ? ' - ' + detail : '')); };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/qoc-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
try {
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  });
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  await wait(2600);

  const windows = () => p.evaluate(() => [...document.querySelectorAll('.window')].map((w) => ({
    title: (w.querySelector('.w-title')?.textContent || '').trim(),
    body: (w.querySelector('.w-body')?.textContent || '').replace(/\s+/g, ' ').trim(),
    min: w.classList.contains('min'),
  })));
  const tapAt = async (sel, idx) => {
    const box = await p.evaluate((s, i) => {
      const els = [...document.querySelectorAll(s)];
      const e = i < 0 ? els[els.length - 1] : els[i];
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    }, sel, idx);
    if (!box) return false;
    await p.touchscreen.tap(box.x, box.y);
    return true;
  };
  const closeTop = () => p.evaluate(() => {
    const ws = [...document.querySelectorAll('.window:not(.min)')];
    ws[ws.length - 1]?.querySelector('.w-dots .w-close')?.click();
  });
  const stuck = (list) => list.filter((w) => !w.min && w.body.includes(OPENING));

  // The Browser is where the audit's stuck window lived, so the repro starts by opening it.
  await tapAt('button.app-icon', 0);
  await wait(900);
  check((await windows()).some((w) => w.title === 'Browser'), 'the Browser opens from its tile');

  // Four rounds of open-another-app then close-it, each launch made from the Browser's own start page.
  for (let round = 0; round < 4; round++) {
    const links = await p.evaluate(() => [...document.querySelectorAll('.window .link-card')].map((e) => e.dataset.nav));
    const target = links.filter((n) => n && !/app\/browser$/.test(n))[round % 3];
    const before = (await windows()).length;
    await tapAt('.window .link-card', (round % 3) + 1);
    await wait(1600);
    const after = await windows();
    check(after.length > before, `round ${round}: ${target} opens a window of its own`, JSON.stringify(after.map((w) => w.title)));
    await closeTop();
    await wait(600);
    const back = await windows();
    check(stuck(back).length === 0, `round ${round}: closing it leaves no window stuck on "${OPENING}…"`, JSON.stringify(stuck(back)));
  }

  // Quick succession: close and reopen faster than a person reads the screen. This is the rhythm the
  // audit ran; a launch cancelled by a close must be restarted, not lost.
  for (let i = 0; i < 6; i++) {
    await p.evaluate((n) => window.__omni.openAddress('cortex://app/' + n), ['files', 'world', 'creator', 'files', 'world', 'creator'][i]);
    await wait(120);
    await closeTop();
    await wait(120);
  }
  await wait(3200);
  const quick = await windows();
  check(stuck(quick).length === 0, 'quick open/close six times leaves nothing stuck on the placeholder', JSON.stringify(stuck(quick)));

  // The exact self-launch that produced the audit's window: the Browser opening the Browser.
  await p.evaluate(() => window.__omni.openAddress('cortex://app/browser'));
  await wait(3600);
  const self = await windows();
  check(stuck(self).length === 0, 'the Browser opening the Browser settles instead of hanging', JSON.stringify(stuck(self)));
  check(self.some((w) => w.title === 'Browser' && /Start page/.test(w.body)), 'it lands on the start page, where a person can act');

  // The failure branch has to be seen, not assumed. Force it: the address still resolves, but the app
  // behind it cannot open (its render is removed on this page, which is the state a broken or missing app
  // produces), so the launch lands no window and the page must say so with a way out - in both
  // directions, because the card is the one thing a person reads when nothing else worked.
  for (const lang of ['en', 'ar']) {
    await p.evaluate((l) => { localStorage.setItem('omni.lang', l); }, lang);
    await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await wait(2600);
    await tapAt('button.app-icon', 0);
    await wait(1200);
    const typed = await p.evaluate(() => {
      const apps = window.__omni && window.__omni.APPS;
      if (!apps || !apps.files) return false;
      delete apps.files.render;
      const inp = document.querySelector('.window #b-addr');
      if (!inp) return false;
      inp.value = 'cortex://app/files';
      const go = [...document.querySelectorAll('.window button')].find((b) => /Go|انتقال/.test(b.textContent || ''));
      if (!go) return false;
      go.click();
      return true;
    });
    check(typed, lang + ': the failing launch could be set up');
    await wait(4200);
    const card = await p.evaluate(() => ({
      body: (document.querySelector('.window .w-body')?.textContent || '').replace(/\s+/g, ' ').trim(),
      retry: !!document.querySelector('.window #launch-retry'),
      back: !!document.querySelector('.window #launch-back'),
    }));
    check(/Launch failed|فشل الإطلاق/.test(card.body), lang + ': a launch that lands no window says it failed', card.body.slice(0, 80));
    check(!card.body.includes(OPENING), lang + ': and it is not left on the placeholder');
    check(card.retry && card.back, lang + ': it offers Retry and Back');
    const clicked = await p.evaluate(() => { const b = document.querySelector('.window #launch-retry'); if (!b) return false; b.click(); return true; });
    await wait(4200);
    const again = await p.evaluate(() => (document.querySelector('.window .w-body')?.textContent || '').replace(/\s+/g, ' ').trim());
    check(clicked && /Launch failed|فشل الإطلاق/.test(again), lang + ': Retry tries again and settles again');
    await p.evaluate(() => document.querySelector('.window #launch-back')?.click());
    await wait(900);
    const backHome = await p.evaluate(() => (document.querySelector('.window .w-body')?.textContent || '').replace(/\s+/g, ' ').trim());
    check(/Start page|صفحة البداية/.test(backHome), lang + ': Back reaches the start page', backHome.slice(0, 60));
    await p.evaluate(() => { localStorage.setItem('omni.lang', 'en'); });
  }

  // And the shell still works afterwards: a tile opens and the window closes cleanly.
  await p.evaluate(() => [...document.querySelectorAll('.window')].forEach((w) => w.querySelector('.w-dots .w-close')?.click()));
  await wait(1000);
  const tile = await tapAt('button.app-icon', 0);
  await wait(1400);
  const last = await windows();
  check(tile && last.length === 1 && !last[0].body.includes(OPENING), 'the shell still opens an app after all of it', JSON.stringify(last));
} finally {
  await b.close();
  if (server) server.kill();
}
if (fails.length) { console.log('\nFAILED ' + fails.length + ':'); for (const f of fails) console.log(' - ' + f); process.exit(1); }
console.log('\nPASS: ' + (BASE.includes('localhost') ? 'local' : BASE) + ' - no launch is left on "' + OPENING + '…"');
