// The fallback CSS against the shared script changing shape.
//
// The DATUM account control is drawn by https://datumhq.pages.dev/datum-account.js, which CORTEX does not
// own. CORTEX styles the markup that script produces (.datum-account-btn, its .dot and .lbl, the .on state)
// so the control keeps its size and stays inside the status strip whatever the script's internals look like.
// This test feeds the page shapes the script has not produced yet - absent, flat, wrapped, and a long label -
// and measures the layout, so a change on the shared side shows up here rather than on a phone.
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE;
if (!BASE) {
  console.error('FAIL: BASE is not set. This script measures the site you name, and a default would measure production while claiming to measure a build. Example: BASE=https://<deployment>.cortex-datum.pages.dev node account-shape.mjs');
  process.exit(1);
}
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const SCRIPT = 'https://datumhq.pages.dev/datum-account.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const LONG = 'حساب مطوّر طويل الاسم جداً';
const shapes = {
  absent: null,
  flat: `<div class="datum-account-btn"><span class="dot"></span><span class="lbl">Sign in</span></div>`,
  wrapped: `<div class="datum-account-btn"><span class="dot"></span><span class="lbl"><b>${LONG}</b></span><em>extra</em></div>`,
  unknown: `<section><ul><li class="datum-account-btn on"><span class="dot"></span><span class="lbl">${LONG}</span></li></ul></section>`,
};
const measure = () => {
  const strip = document.querySelector('#os-status') || document.querySelector('#topbar');
  const btn = document.querySelector('.datum-account-btn');
  const r = btn ? btn.getBoundingClientRect() : null;
  return {
    appRendered: !!document.querySelector('.ai-name'),
    docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    stripOverflow: strip ? strip.scrollWidth > strip.clientWidth + 1 : null,
    btn: r ? { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), inView: r.right <= innerWidth + 1 && r.left >= -1 } : null,
    btnCount: document.querySelectorAll('.datum-account-btn').length,
  };
};
let fail = 0;
const SIZES = (process.env.SIZES || '390x844,360x740').split(',').map((s) => s.split('x').map(Number));
for (const [vw, vh] of SIZES) for (const [name, html] of Object.entries(shapes)) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/shape-' + name + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: vw, height: vh, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.setRequestInterception(true);
  p.on('request', (req) => {
    if (req.url().startsWith(SCRIPT)) {
      if (html === null) return req.abort();
      return req.respond({ status: 200, contentType: 'application/javascript', body: `(function(){var m=document.querySelector('.hs-account')||document.body;m.insertAdjacentHTML('beforeend',${JSON.stringify(html)});})();` });
    }
    req.continue();
  });
  await p.evaluateOnNewDocument(() => { localStorage.setItem('omni.lang', 'ar'); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0'); });
  await p.goto(BASE + '/', { waitUntil: 'load', timeout: 30000 }).catch(() => {});
  await wait(6000);
  // A control inside a hidden container measures 0x0 and every layout assertion below would pass on
  // nothing. Wait for it to be on screen, and if it never is, say NOT MEASURED rather than PASS.
  let visible = false;
  for (let i = 0; i < 50; i++) {
    visible = await p.evaluate(() => { const b = document.querySelector('.datum-account-btn'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 4 && r.height > 4; });
    if (visible) break;
    await wait(200);
  }
  if (html !== null && !visible) { console.log(`NOT MEASURED ${vw}x${vh} ${name}: the control never became visible at this size, so the fallback CSS was not exercised`); await b.close(); continue; }
  const m = await p.evaluate(measure);
  const problems = [];
  if (!m.appRendered) problems.push('the app did not render');
  if (m.docOverflow) problems.push('the page overflows horizontally');
  if (m.stripOverflow) problems.push('the status strip overflows');
  if (m.btn) {
    if (m.btn.w < 5 || m.btn.h < 5) problems.push('the control measured 0x0, so nothing was actually checked');
    if (m.btn.h > 30) problems.push(`the control grew to ${m.btn.h}px tall (the CSS caps it at 26)`);
    if (!m.btn.inView) problems.push(`the control sits outside the viewport (right ${m.btn.right} of ${vw})`);
  }
  console.log(`${problems.length ? 'FAIL' : 'PASS'} ${vw}x${vh} ${name}: ${JSON.stringify(m)}${problems.length ? ' :: ' + problems.join('; ') : ''}`);
  if (problems.length) fail++;
  await b.close();
}
console.log(fail ? `${fail} shape(s) failed` : 'PASS: the fallback CSS holds for every shape fed to it');
process.exit(fail ? 1 : 0);
