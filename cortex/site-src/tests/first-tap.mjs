// The first tap must land on the app.
//
// This test used to assert that the opening mark was up at 300 ms and 700 ms and that its layer was out of
// the hit path. The mark was then removed on the parent's direction (2026-12-08 11:48, commit 539b36f), and
// this test asserted its absence instead. On 2026-12-09 10:43 the parent put CORTEX's own opening back, with
// the platform splash to be shortened by the wrapper so the two read as one opening. So the layer is expected
// again, and the rule that must hold either way is the one this test checks: the opening is up, it is
// pointer-events:none for its whole life, the element under the finger is the app, and the app answers the tap.
//   node tests/first-tap.mjs        (BASE defaults to a local server on 8899)
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

async function trial(at) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/ft-' + at + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  });
  const t0 = Date.now();
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  let box = null;
  for (let i = 0; i < 80 && !box; i++) {
    try { box = await p.evaluate(() => { const el = [...document.querySelectorAll('button.app-icon')].find((e) => /Settings/i.test(e.textContent || '')); if (!el) return null; const r = el.getBoundingClientRect(); return r.width > 10 ? { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } : null; }); } catch {}
    if (!box) await wait(40);
  }
  while (Date.now() - t0 < at) await wait(10);
  const state = await p.evaluate((pt) => {
    const o = document.getElementById('cortexopen');
    const cs = o ? getComputedStyle(o) : null;
    const opening = document.querySelector('#cortexboot, [data-open], .cortex-open, img[src*="cortex-mark"]');
    const hit = document.elementFromPoint(pt.x, pt.y);
    return {
      overlay: !o ? 'absent' : (cs.visibility === 'hidden' || +cs.opacity === 0 ? 'transparent' : 'visible'),
      pe: cs ? cs.pointerEvents : 'n/a',
      hitIsOverlay: !!(o && hit && (hit === o || o.contains(hit))),
      hitTag: hit ? hit.tagName.toLowerCase() + '.' + ((hit.className || '').toString().split(' ')[0]) : 'none',
      hitInApp: !!(hit && hit.closest('#screen, .home.os, #root')),
      openingLayer: opening ? 'present' : 'none',
    };
  }, box);
  const before = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  await p.touchscreen.tap(box.x, box.y);
  let reacted = false;
  for (let i = 0; i < 30 && !reacted; i++) {
    await wait(100);
    reacted = await p.evaluate((b) => document.body.innerText.replace(/\s+/g, ' ').length > b.length + 20, before);
  }
  const after = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
  await b.close();
  return { at, ...state, reacted, after };
}

const early = await trial(300);
const mid = await trial(700);
if (server) server.kill();
const fails = [];
for (const r of [early, mid]) {
  console.log(`tap at ${r.at} ms: overlay ${r.overlay}, pointer-events ${r.pe}, element under finger ${r.hitTag}, overlay in hit path: ${r.hitIsOverlay}, app reacted: ${r.reacted}`);
  if (r.openingLayer === 'none') fails.push(`${r.at} ms: no opening layer in the document; CORTEX opens with its own screen`);
  if (r.overlay !== 'absent' && r.pe !== 'none') fails.push(`${r.at} ms: #cortexopen is up with pointer-events ${r.pe}; the opening must never take the tap`);
  if (r.hitIsOverlay) fails.push(`${r.at} ms: the element under the finger is an overlay, not the app`);
  if (!r.hitInApp) fails.push(`${r.at} ms: the element under the finger is not part of the app (${r.hitTag})`);
  if (!r.reacted) fails.push(`${r.at} ms: the tap did not reach the app`);
}
if (fails.length) { console.error('first-tap gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('first-tap gate: passed (the opening is up and out of the hit path, the finger landed on the app, the app reacted)');
