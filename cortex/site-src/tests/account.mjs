// The DATUM account control in CORTEX's own chrome. Measures what a person would see and do:
// the control is on screen at phone size, a click opens the shared modal in place, a deliberately
// wrong password answers in place with no navigation, and the auth call is not redirected.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

async function trial(lang) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/acct-' + lang + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((l) => {
    localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  }, lang);
  const csp = [], auth = [], errs = [];
  p.on('console', (m) => { const t = m.text(); if (/Content Security Policy|Refused to/i.test(t)) csp.push(t.slice(0, 160)); if (m.type() === 'error') errs.push(t.slice(0, 120)); });
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  p.on('response', (r) => { if (r.url().includes('/api/auth')) auth.push({ url: r.url().slice(0, 80), status: r.status() }); });
  p.on('requestfailed', (r) => { if (r.url().includes('/api/auth')) auth.push({ url: r.url().slice(0, 80), status: 'failed ' + (r.failure() || {}).errorText }); });

  await p.evaluateOnNewDocument(() => { window.__authAtStart = typeof window.AethonAuth; });
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  let btn = null;
  for (let i = 0; i < 120 && !btn; i++) {
    await wait(100);
    try { btn = await p.evaluate(() => { const el = document.querySelector('.hs-account .datum-account-btn') || document.querySelector('.datum-account-btn') || document.getElementById('datumAccountBtn'); if (!el) return null; const r = el.getBoundingClientRect(); if (r.width < 20) return null; return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent || '').trim(), hit: (() => { const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return h ? (h.id || h.className || h.tagName).toString().slice(0, 30) : 'none'; })(), inTopbar: !!(el.closest('.hs-account') || el.closest('#topbar')), zone: el.closest('.hs-account') ? 'under the search field' : (el.closest('#topbar') ? 'top bar' : 'pinned') }; }); } catch {}
  }
  const fit = await p.evaluate(() => ({ docScroll: document.documentElement.scrollWidth, docClient: document.documentElement.clientWidth, stripScroll: (() => { const st = document.querySelector('.os-status'); return st ? st.scrollWidth : 0; })(), stripClient: (() => { const st = document.querySelector('.os-status'); return st ? st.clientWidth : 0; })(), authAtStart: window.__authAtStart }));
  // the splash must be gone before the control screenshot means anything
  for (let i = 0; i < 40; i++) { const o = await p.evaluate(() => { const el = document.getElementById('cortexopen'); if (!el) return 'gone'; const cs = getComputedStyle(el); return (cs.visibility === 'hidden' || +cs.opacity === 0) ? 'gone' : 'up'; }); if (o === 'gone') break; await wait(100); }
  await wait(250);
  const urlBefore = p.url();
  const shots = [];
  if (btn) { await p.screenshot({ path: `/downloads/account/control-${lang}.png` }); shots.push(`control-${lang}.png`); }
  let modal = null, afterClickUrl = null;
  if (btn) {
    await p.touchscreen.tap(btn.x + btn.w / 2, btn.y + btn.h / 2);
    for (let i = 0; i < 80 && !modal; i++) {
      await wait(100);
      modal = await p.evaluate(() => { const m = document.querySelector('.aam'); if (!m) return null; const cs = getComputedStyle(m); if (cs.display === 'none' || +cs.opacity === 0) return null; const r = m.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), email: !!m.querySelector('input[type=email]'), pw: !!m.querySelector('input[type=password]'), submit: !!m.querySelector('button.btn') }; });
    }
    afterClickUrl = p.url();
    if (modal) { await p.screenshot({ path: `/downloads/account/modal-${lang}.png` }); shots.push(`modal-${lang}.png`); }
  }
  let wrong = null, afterSubmitUrl = null;
  if (modal && modal.email && modal.pw) {
    const email = `verify-test-${Date.now()}@example.invalid`;
    await p.type('input[type=email]', email, { delay: 2 });
    await p.type('input[type=password]', 'not-the-password-123', { delay: 2 });
    await p.evaluate(() => { const b = [...document.querySelectorAll('.aam button.btn')].find((x) => !x.classList.contains('ghost')); if (b) b.click(); });
    for (let i = 0; i < 100 && !wrong; i++) {
      await wait(100);
      wrong = await p.evaluate(() => { const m = document.querySelector('.aam'); if (!m) return { gone: true }; const nodes = [...m.querySelectorAll('[role=alert], .note')]; const t = nodes.map((n) => (n.textContent || '').trim()).filter(Boolean).join(' | '); if (!t || /Working|بنشتغل/i.test(t)) return null; return { text: t.slice(0, 160), stillModal: !!m }; });
    }
    afterSubmitUrl = p.url();
    await p.screenshot({ path: `/downloads/account/wrong-${lang}.png` }); shots.push(`wrong-${lang}.png`);
  }
  await b.close();
  return { lang, btn, modal, fit, urlBefore, afterClickUrl, afterSubmitUrl, wrong, auth, csp, errs: errs.slice(0, 3), shots };
}

const out = [];
for (const lang of ['en', 'ar']) out.push(await trial(lang));
if (server) server.kill();
const fails = [];
for (const r of out) {
  console.log(`\n[${r.lang}] control: ${r.btn ? `${r.btn.w}x${r.btn.h} at ${r.btn.x},${r.btn.y} text "${r.btn.text}" inTopbar=${r.btn.inTopbar} hit=${r.btn.hit}` : 'NOT FOUND'}`);
  console.log(`[${r.lang}] modal: ${r.modal ? `${r.modal.w}x${r.modal.h} email=${r.modal.email} pw=${r.modal.pw} submit=${r.modal.submit}` : 'did not open'} | url unchanged on open: ${r.urlBefore === r.afterClickUrl}`);
  console.log(`[${r.lang}] wrong password: ${r.wrong ? JSON.stringify(r.wrong).slice(0, 160) : 'no answer'} | url unchanged on submit: ${r.afterClickUrl === r.afterSubmitUrl}`);
  console.log(`[${r.lang}] auth calls: ${JSON.stringify(r.auth)}`);
  console.log(`[${r.lang}] fit: document ${r.fit.docScroll}/${r.fit.docClient}, status strip ${r.fit.stripScroll}/${r.fit.stripClient}, AethonAuth at start: ${r.fit.authAtStart}`);
  if (r.csp.length) console.log(`[${r.lang}] CSP: ${JSON.stringify(r.csp)}`);
  if (!r.btn) fails.push(`${r.lang}: no account control on screen`);
  else {
    if (r.btn.w < 40 || r.btn.h < 18) fails.push(`${r.lang}: control is ${r.btn.w}x${r.btn.h}, too small to be a control`);
    if (!r.btn.inTopbar) fails.push(`${r.lang}: control is not in CORTEX's top bar`);
    if (!/datum-account-btn|lbl|dot/.test(r.btn.hit)) fails.push(`${r.lang}: something else is on top of the control (${r.btn.hit})`);
  }
  if (!r.modal) fails.push(`${r.lang}: the modal did not open in place`);
  if (r.urlBefore !== r.afterClickUrl) fails.push(`${r.lang}: clicking the control navigated (${r.afterClickUrl})`);
  if (r.modal && !r.wrong) fails.push(`${r.lang}: a wrong password produced no answer in place`);
  if (r.afterClickUrl !== r.afterSubmitUrl) fails.push(`${r.lang}: submitting navigated (${r.afterSubmitUrl})`);
  if (!r.auth.length) fails.push(`${r.lang}: no auth call was made`);
  if (r.fit.docScroll > r.fit.docClient) fails.push(`${r.lang}: the page scrolls sideways (${r.fit.docScroll} > ${r.fit.docClient}) — the control pushed the bar`);
  if (r.fit.stripScroll > r.fit.stripClient + 1) fails.push(`${r.lang}: the status strip overflows (${r.fit.stripScroll} > ${r.fit.stripClient})`);
  if (r.fit.authAtStart !== 'undefined') fails.push(`${r.lang}: a local AethonAuth exists at start (${r.fit.authAtStart}), which silently defeats the shared modal`);
  for (const a of r.auth) if (typeof a.status === 'number' && a.status >= 300 && a.status < 400) fails.push(`${r.lang}: auth call answered ${a.status} (a redirect turns POST into GET) ${a.url}`);
  if (!r.auth.some((a) => a.status === 401)) fails.push(`${r.lang}: the wrong password was not answered with a 401 (got ${JSON.stringify(r.auth.map((a) => a.status))})`);
  const hard = r.csp.filter((c) => !/fonts\.googleapis|fonts\.gstatic/.test(c));
  if (hard.length) fails.push(`${r.lang}: CSP blocked something that breaks the flow: ${hard[0]}`);
}
if (fails.length) { console.error('\naccount gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('\naccount gate: passed');
