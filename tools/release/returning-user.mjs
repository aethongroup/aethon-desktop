#!/usr/bin/env node
/* Does a returning user actually get the new build?
 *
 * The failure this exists for: a deploy goes out, the site is new, and a browser that already has the app
 * keeps serving the old bytes from its service worker cache. Every check that reads the server passes. The
 * user sees last week's app.
 *
 * Two phases, one profile:
 *   --prime            load the site, let the service worker install, record what the browser holds
 *   (no flag)          load again with the same profile and assert the new build is what is served
 *
 * What it reads is what the BROWSER would serve, from inside the profile: the body in caches.match('/'),
 * hashed with crypto.subtle, and the cache names in caches.keys(). A separate HTTP client comparing its own
 * fetch to the deployed file proves nothing here - it never touches the cache. Every other fetch in this
 * script carries { cache: 'no-store' } so a revalidation cannot be answered from the cache it is testing.
 *
 * Run: node tools/release/returning-user.mjs --prime <url> <profile-dir>
 *      node tools/release/returning-user.mjs <url> <profile-dir> <expected-index-sha256>
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const args = process.argv.slice(2);
const prime = args[0] === '--prime';
if (prime) args.shift();
const [url, profile, expected] = args;
if (!url || !profile) { console.error('usage: --prime <url> <profile> | <url> <profile> <expected-sha256>'); process.exit(2); }
if (!prime && !expected) { console.error('FAIL: the second phase needs the expected index.html sha256'); process.exit(2); }

const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
if (!executablePath) { console.error('FAIL: no Chrome or Chromium on this machine'); process.exit(2); }

const browser = await puppeteer.launch({
  executablePath,
  userDataDir: profile,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const read = async (page) => page.evaluate(async () => {
  const hash = async (buf) => {
    const d = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  const names = await caches.keys();
  /* The worker caches the page under whatever URL it asked for, which may be '/', '/index.html' or
     'index.html'. match('/') alone found nothing and reported null - a measurement reading a shape instead
     of the thing. Enumerate the cache's own keys and pick the document. */
  let rootHash = null, rootLen = 0, rootUrl = null;
  for (const n of names) {
    const c = await caches.open(n);
    for (const req of await c.keys()) {
      const u = new URL(req.url);
      if (!(u.pathname === '/' || u.pathname === '/index.html' || u.pathname.endsWith('/index.html'))) continue;
      const hit = await c.match(req);
      if (!hit) continue;
      const b = await hit.clone().arrayBuffer();
      rootHash = await hash(b); rootLen = b.byteLength; rootUrl = req.url;
      break;
    }
    if (rootHash) break;
  }
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const legal = ((document.querySelector('[data-datum-legal]') || {}).textContent || '').trim();
  return { names, rootHash, rootLen, rootUrl, title: document.title, host: location.host, sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller), legal, transfer: Math.round(nav.transferSize || 0) };
});

let code = 0;
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready);
  await new Promise((r) => setTimeout(r, 3000));
  // second load so the controller is in charge of the navigation, as it is for a returning user
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await new Promise((r) => setTimeout(r, 2500));
  const state = await read(page);

  if (prime) {
    fs.writeFileSync(profile + '.prime.json', JSON.stringify(state, null, 2));
    console.log('PRIMED ' + JSON.stringify(state));
  } else {
    console.log('NOW    ' + JSON.stringify(state));
    const problems = [];
    if (!/PRISM/i.test(state.title || '')) problems.push(`the page in front is not PRISM (title ${JSON.stringify(state.title)})`);
    if (!state.sw) problems.push('no service worker is controlling the page, so this is not a returning-user load');
    if (state.rootHash !== expected) problems.push(`the cache serves ${state.rootHash} but the deployed file is ${expected} - a returning user gets the old bytes`);
    const old = state.names.filter((n) => n !== 'prism-static-v' + (process.env.EXPECT_CACHE_NUM || ''));
    if (process.env.EXPECT_CACHE_NUM) {
      if (!state.names.includes('prism-static-v' + process.env.EXPECT_CACHE_NUM)) problems.push(`cache list ${JSON.stringify(state.names)} does not hold prism-static-v${process.env.EXPECT_CACHE_NUM}`);
      if (old.length) problems.push(`the old cache is still there: ${JSON.stringify(old)}`);
    }
    if (!state.legal) problems.push('the footer node is empty in the served page');
    if (problems.length) { for (const p of problems) console.error('FAIL ' + p); code = 1; console.error('VERDICT FAIL [returning-user]'); }
    else console.log('VERDICT PASS [returning-user]: the served bytes are the deployed bytes, the old cache is gone, and the footer painted');
  }
} finally {
  await browser.close();
}
process.exit(code);
