/* The install card, held to what it may claim.
   Run: node harness/install-card.mjs      (no network, no browser, no server)
   His rule, 2026-12-21: every program must be a real install, and the browser's install prompt is the
   substitute he refuses. This card offered only that prompt until today, and it hid itself from anyone who
   already had the APK - so the only people shown it were the ones it could not help. The four cases below
   hold the replacement: a real link, the version the link actually hands over, the disagreement between the
   page and the file said out loud, nothing linked when nothing is published, and the card still hidden
   inside the wrapper. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, '..', 'index.src.html'), 'utf8');
const start = src.indexOf('/* THE INSTALL CARD OFFERS THE PROGRAM');
const endMark = "return '<div class=\"card\"><h3>نزّل البرنامج على الموبايل</h3>'+b+'</div>';\n}";
const end = src.indexOf(endMark, start);
if (start < 0 || end < 0) { console.log('FAIL the install card block is not in index.src.html where this test looks for it'); process.exit(1); }
const block = src.slice(start, end + endMark.length);

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isApp = () => false;
const render = () => {};
const fetchStub = async () => ({ status: 200, json: async () => ({ state: 'build', version: '1.0.32' }) });
const factory = (build) => new Function('esc', 'isApp', 'render', 'BUILD', 'fetch', 'S', 'tab',
  block + '\nreturn { instCard, readApk, get APR(){return APR}, set APR(v){APR=v} };')(
  esc, isApp, render, build, fetchStub, null, 'more');

const bad = [];
const APK = 'https://datum-dl.pages.dev/dl/almahdy/android';

// 1. The live shape on 2026-12-21: the page is 1.0.43, the route's only file is 1.0.32.
let api = factory('almahdy-1.0.43');
api.APR = { ok: true, version: '1.0.32', url: APK };
let card = api.instCard();
if (!card.includes('href="' + APK + '"')) bad.push('no real APK link in the card: ' + card);
if (!/نزّل الإصدار 1\.0\.32 \(APK\)/.test(card)) bad.push('the link does not name the version it hands over: ' + card);
if (!/الصفحة دي إصدار 1\.0\.43/.test(card)) bad.push('the page does not say its own version differs from the file: ' + card);
if (/beforeinstallprompt|\.prompt\(\)/.test(card)) bad.push('the browser prompt is still offered');

// 2. Page and file agree: the mismatch sentence must not appear.
api = factory('almahdy-1.0.32');
api.APR = { ok: true, version: '1.0.32', url: APK };
card = api.instCard();
if (/الصفحة دي إصدار/.test(card)) bad.push('a mismatch was announced when the page and the file agree: ' + card);
if (!card.includes('href="' + APK + '"')) bad.push('the agreeing case lost its link: ' + card);

// 3. Nothing published: say so, and link nothing.
api = factory('almahdy-1.0.43');
api.APR = { ok: false, why: 'release_signed_by_unaccounted_key' };
card = api.instCard();
if (/<a /.test(card)) bad.push('a link was drawn with no file behind it: ' + card);
if (!/نسخة الأندرويد لسه مش جاهزة/.test(card)) bad.push('the empty case does not say the Android build is not ready: ' + card);

// 4. Inside the wrapper the card stays hidden, as it was.
const hidden = new Function('isApp', 'esc', 'render', 'BUILD', block + '\nreturn instCard();')(() => true, esc, render, 'almahdy-1.0.43');
if (hidden !== '') bad.push('the card is no longer hidden inside the wrapper');

for (const b of bad) console.log('FAIL ' + b);
if (bad.length) { console.log(`install-card: ${bad.length} case(s) failed`); process.exit(1); }
console.log('install-card: 4 cases behave - a real APK link naming the version it hands over, the page/file disagreement said out loud, no browser prompt, nothing linked when nothing is published, hidden inside the wrapper');
